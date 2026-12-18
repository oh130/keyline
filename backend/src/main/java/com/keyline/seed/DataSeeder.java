package com.keyline.seed;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.keyline.auth.AppUser;
import com.keyline.auth.AppUserRepository;
import com.keyline.auth.Role;
import com.keyline.common.TimeProvider;
import com.keyline.inventory.InventoryService;
import com.keyline.inventory.Lot;
import com.keyline.masterdata.BomItem;
import com.keyline.masterdata.BomItemRepository;
import com.keyline.masterdata.Part;
import com.keyline.masterdata.PartCategory;
import com.keyline.masterdata.PartRepository;
import com.keyline.masterdata.Product;
import com.keyline.masterdata.ProductRepository;
import com.keyline.order.OrderService;
import com.keyline.order.OrderService.CreateOrderRequest;
import com.keyline.order.OrderService.OrderSummary;
import com.keyline.production.DefectType;
import com.keyline.production.ProductionDtos.InspectionRequest;
import com.keyline.production.ProductionDtos.UnitDto;
import com.keyline.production.ProductionDtos.WorkOrderSummary;
import com.keyline.production.UnitMaterialRepository;
import com.keyline.production.UnitRepository;
import com.keyline.production.UnitService;
import com.keyline.production.WorkOrderRepository;
import com.keyline.production.WorkOrderService;

/**
 * DB가 비어 있으면 샘플 데이터를 만든다 (조교가 접속하자마자 테스트할 수 있도록).
 *
 * 데이터를 INSERT로 직접 넣지 않고, 실제 서비스 메서드(입고 → 주문 → 작업 지시 승인 → 조립 → 검사 → 포장 → 출하)를
 * 시각을 과거로 옮겨 가며 호출해 "지난 2주간의 운영"을 재현한다.
 * 그래서 재고 이력·추적 기록·감사 로그가 서비스 규칙과 항상 일치한다.
 *
 * 시연용 시나리오
 * - 12일 전에 들어온 적축 스위치 로트(에이스부품)가 불량 로트다. 이 로트가 들어간 제품은 채터링 불량이 자주 난다.
 *   → 품질 화면 "의심 로트" 1위, 추적 화면에서 이 로트로 이미 출하된 고객까지 찾을 수 있다.
 * - 개인 고객 주문(KL-TKL)의 작업 지시는 갈축 스위치가 모자라 승인되지 않는다. → 입고 후 승인 시연
 * - 대학 동아리 주문은 포장까지 끝나 출하 대기 상태다. → 출하 시연
 * - 메이커 카페 주문은 생산 중이다. 검사 대기, 포장 대기, 불합격 유닛이 섞여 있다. → 작업대 시연
 */
@Component
public class DataSeeder implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

	private final boolean enabled;
	private final AppUserRepository users;
	private final PasswordEncoder passwordEncoder;
	private final PartRepository parts;
	private final ProductRepository products;
	private final BomItemRepository bomItems;
	private final InventoryService inventory;
	private final OrderService orderService;
	private final WorkOrderService workOrderService;
	private final WorkOrderRepository workOrders;
	private final UnitService unitService;
	private final UnitRepository units;
	private final UnitMaterialRepository unitMaterials;
	private final TimeProvider time;

	private final Random random = new Random(20261218L);
	private final Map<String, AppUser> userMap = new HashMap<>();
	private final Map<String, Part> partMap = new HashMap<>();
	private final Map<String, Product> productMap = new HashMap<>();
	private String badLotNo;

	public DataSeeder(@Value("${keyline.seed.enabled:true}") boolean enabled, AppUserRepository users,
			PasswordEncoder passwordEncoder, PartRepository parts, ProductRepository products,
			BomItemRepository bomItems, InventoryService inventory, OrderService orderService,
			WorkOrderService workOrderService, WorkOrderRepository workOrders, UnitService unitService,
			UnitRepository units, UnitMaterialRepository unitMaterials, TimeProvider time) {
		this.enabled = enabled;
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		this.parts = parts;
		this.products = products;
		this.bomItems = bomItems;
		this.inventory = inventory;
		this.orderService = orderService;
		this.workOrderService = workOrderService;
		this.workOrders = workOrders;
		this.unitService = unitService;
		this.units = units;
		this.unitMaterials = unitMaterials;
		this.time = time;
	}

	@Override
	public void run(ApplicationArguments args) {
		if (!enabled || users.count() > 0) {
			return;
		}
		long started = System.currentTimeMillis();
		try {
			seed();
		} finally {
			time.reset();
			SecurityContextHolder.clearContext();
		}
		log.info("샘플 데이터 생성 완료 ({} ms)", System.currentTimeMillis() - started);
	}

	private void seed() {
		at(-21, 9, 0);
		user("admin", "admin1234", "관리자", Role.ADMIN);
		user("manager", "manager1234", "생산 담당", Role.MANAGER);
		user("worker1", "worker1234", "작업자 1", Role.WORKER);
		user("worker2", "worker1234", "작업자 2", Role.WORKER);

		masterData();

		// ---- 초기 입고 (20일 전) ----
		as("manager");
		at(-20, 10, 0);
		// 주문 1(65키 × 6 = 408개)을 쓰고 32개만 남도록 잡았다. 그래야 주문 2 매크로패드의 대부분이
		// 뒤에 들어온 불량 로트를 쓰고 출하되어, 역추적 화면에서 "리콜 검토 대상 고객"이 나온다.
		receive("SW-RED", 440, "스위치마트");
		receive("SW-BRN", 450, "스위치마트");
		receive("KC-PBT65", 10, null);
		receive("KC-PBT87", 8, null);
		receive("PCB-65", 10, null);
		receive("PCB-TKL", 6, null);
		receive("PCB-MP9", 30, null);
		receive("PL-65", 10, null);
		receive("PL-TKL", 6, null);
		receive("CS-65", 10, null);
		receive("CS-TKL", 6, null);
		receive("CS-MP9", 30, null);
		receive("ST-2U", 120, null);
		receive("ST-625", 25, null);
		receive("CB-USBC", 40, null);
		receive("MCU-RP2040", 30, null);
		receive("HW-SCREW", 50, null);
		receive("PK-BOX", 40, null);

		// ---- 주문 1: 키보드 동호회, KL-65 × 6 → 출하 완료 ----
		Long wo1 = orderWithWo(-14, "키보드 동호회 '타건회'", "KL65", 6, 4, "worker1");
		build(wo1, 6, -13, -12);
		ship(wo1, -11, "CJ 6201-1134-0098");

		// ---- 불량 로트 입고 (12일 전, 다른 공급처) ----
		as("manager");
		at(-12, 9, 30);
		badLotNo = receive("SW-RED", 1000, "에이스부품").getLotNo();

		// ---- 주문 2: 온라인 스토어, 매크로패드 × 10 → 출하 완료 (일부가 불량 로트) ----
		Long wo2 = orderWithWo(-12, "온라인 스토어 '키덕'", "MP9", 10, 6, "worker1");
		build(wo2, 10, -11, -10);
		ship(wo2, -9, "한진 4471-0032-118");

		// ---- 취소된 주문 ----
		as("manager");
		at(-9, 15, 0);
		OrderSummary canceled = orderService.create(new CreateOrderRequest("문의 고객 (취소)", productMap.get("MP9").getId(),
				5, LocalDate.now().minusDays(2), "고객 변심으로 취소", true, null));
		orderService.cancel(canceled.id());

		// ---- 주문 3: 디자인 스튜디오, KL-TKL × 4 → 출하 완료 ----
		Long wo3 = orderWithWo(-10, "디자인 스튜디오 '모노'", "KLTKL", 4, 8, "worker2");
		build(wo3, 4, -9, -8);
		ship(wo3, -7, "CJ 6201-1134-2210");

		// ---- 추가 입고 (8일 전) ----
		as("manager");
		at(-8, 9, 0);
		receive("KC-PBT65", 12, null);
		receive("PCB-65", 12, null);
		receive("PL-65", 12, null);
		receive("CS-65", 12, null);
		receive("ST-2U", 60, null);
		receive("CB-USBC", 20, null);
		receive("PK-BOX", 20, null);

		// ---- 주문 4: 메이커 카페, KL-65 × 8 → 생산 중 (일부만 진행) ----
		Long wo4 = orderWithWo(-7, "메이커 카페 '납땜살롱'", "KL65", 8, 2, "worker1");
		build(wo4, 3, -6, -5);

		// ---- 주문 5: 대학 동아리, 매크로패드 × 12 → 포장 완료, 출하 대기 ----
		Long wo5 = orderWithWo(-5, "서강대 키보드 동아리", "MP9", 12, 5, "worker2");
		build(wo5, 12, -4, -3);

		// ---- 정상 로트 추가 입고 (3일 전) ----
		as("manager");
		at(-3, 11, 0);
		receive("SW-RED", 600, "스위치마트");
		receive("HW-SCREW", 30, null);

		// ---- 주문 4 이어서: 어제·오늘 조립분 중 일부는 아직 검사/포장 전 ----
		partialBuild(wo4, -2);

		// ---- 주문 6: 개인 고객, KL-TKL × 2 → 작업 지시가 승인 대기 (갈축 스위치 부족) ----
		as("manager");
		at(-2, 16, 0);
		orderService.create(new CreateOrderRequest("개인 고객 정OO", productMap.get("KLTKL").getId(), 2,
				LocalDate.now().plusDays(6), "각인 키캡 요청", true, userMap.get("worker2").getId()));

		// ---- 주문 7: 스타트업, KL-65 × 3 → 접수만 됨 ----
		at(-1, 11, 20);
		orderService.create(new CreateOrderRequest("스타트업 '버그제로'", productMap.get("KL65").getId(), 3,
				LocalDate.now().plusDays(10), "사무실 비품", false, null));
	}

	// ======================== 기준정보 ========================

	private void masterData() {
		part("SW-RED", "기계식 스위치 (적축)", PartCategory.SWITCH, "EA", 300, 450, "스위치마트");
		part("SW-BRN", "기계식 스위치 (갈축)", PartCategory.SWITCH, "EA", 200, 450, "스위치마트");
		part("KC-PBT65", "PBT 키캡 세트 (65%)", PartCategory.KEYCAP, "SET", 5, 32000, "캡스튜디오");
		part("KC-PBT87", "PBT 키캡 세트 (TKL)", PartCategory.KEYCAP, "SET", 5, 38000, "캡스튜디오");
		part("PCB-65", "65% 핫스왑 PCB", PartCategory.PCB, "EA", 5, 28000, "보드랩");
		part("PCB-TKL", "TKL 핫스왑 PCB", PartCategory.PCB, "EA", 5, 34000, "보드랩");
		part("PCB-MP9", "매크로패드 9키 PCB", PartCategory.PCB, "EA", 8, 9000, "보드랩");
		part("PL-65", "65% 알루미늄 보강판", PartCategory.PLATE, "EA", 5, 15000, "메탈웍스");
		part("PL-TKL", "TKL 알루미늄 보강판", PartCategory.PLATE, "EA", 5, 18000, "메탈웍스");
		part("CS-65", "65% 알루미늄 케이스", PartCategory.CASE, "EA", 4, 45000, "메탈웍스");
		part("CS-TKL", "TKL 알루미늄 케이스", PartCategory.CASE, "EA", 4, 52000, "메탈웍스");
		part("CS-MP9", "매크로패드 아크릴 케이스", PartCategory.CASE, "EA", 8, 6000, "메탈웍스");
		part("ST-2U", "스태빌라이저 2U", PartCategory.STABILIZER, "EA", 40, 1200, "스위치마트");
		part("ST-625", "스태빌라이저 6.25U", PartCategory.STABILIZER, "EA", 15, 2500, "스위치마트");
		part("CB-USBC", "USB-C 케이블", PartCategory.CABLE, "EA", 10, 3500, "케이블플러스");
		part("MCU-RP2040", "RP2040 컨트롤러 보드", PartCategory.ELECTRONIC, "EA", 10, 4500, "보드랩");
		part("HW-SCREW", "케이스 나사 세트", PartCategory.HARDWARE, "SET", 20, 800, "메탈웍스");
		part("PK-BOX", "포장 박스", PartCategory.PACKAGING, "EA", 15, 1500, "패키지원");

		product("KL65", "KL-65 키보드 (적축)", "65% 배열 알루미늄 키보드, 핫스왑, 적축", 189000, Map.of(
				"SW-RED", 68, "KC-PBT65", 1, "PCB-65", 1, "PL-65", 1, "CS-65", 1, "ST-2U", 4, "ST-625", 1,
				"CB-USBC", 1, "HW-SCREW", 1, "PK-BOX", 1));
		product("KLTKL", "KL-TKL 키보드 (갈축)", "텐키리스 배열 알루미늄 키보드, 핫스왑, 갈축", 239000, Map.of(
				"SW-BRN", 87, "KC-PBT87", 1, "PCB-TKL", 1, "PL-TKL", 1, "CS-TKL", 1, "ST-2U", 4, "ST-625", 1,
				"CB-USBC", 1, "HW-SCREW", 1, "PK-BOX", 1));
		product("MP9", "매크로패드 9키 키트", "단축키용 9키 매크로패드, 아크릴 케이스", 49000, Map.of(
				"SW-RED", 9, "PCB-MP9", 1, "CS-MP9", 1, "MCU-RP2040", 1, "CB-USBC", 1, "HW-SCREW", 1,
				"PK-BOX", 1));
	}

	private void user(String username, String password, String name, Role role) {
		userMap.put(username, users.save(new AppUser(username, passwordEncoder.encode(password), name, role,
				time.now())));
	}

	private void part(String code, String name, PartCategory category, String unit, int safety, int cost,
			String supplier) {
		partMap.put(code, parts.save(new Part(code, name, category, unit, safety, cost, supplier)));
	}

	private void product(String code, String name, String description, int price, Map<String, Integer> bom) {
		Product p = products.save(new Product(code, name, description, price));
		productMap.put(code, p);
		bom.forEach((partCode, qty) -> bomItems.save(new BomItem(p, partMap.get(partCode), qty)));
	}

	// ======================== 생산 시나리오 도우미 ========================

	private Lot receive(String partCode, int qty, String supplier) {
		return inventory.receive(partMap.get(partCode).getId(), qty, supplier, null, null);
	}

	/** 주문 생성 + 작업 지시 생성·배정·승인 */
	private Long orderWithWo(int day, String customer, String productCode, int qty, int dueInDays, String worker) {
		as("manager");
		at(day, 10, 15);
		OrderSummary order = orderService.create(new CreateOrderRequest(customer, productMap.get(productCode).getId(),
				qty, LocalDate.now().plusDays(day + dueInDays), null, true, userMap.get(worker).getId()));
		WorkOrderSummary wo = orderService.detail(order.id()).workOrders().get(0);
		at(day, 11, 0);
		workOrderService.release(wo.id());
		return wo.id();
	}

	/** 폐기되지 않은 유닛이 count대가 될 때까지 조립하고 검사·포장까지 끝낸다. 폐기가 나오면 그만큼 더 만든다. */
	private void build(Long woId, int count, int assembleDay, int finishDay) {
		String worker = workerOf(woId);
		int minute = 0;
		while (true) {
			as("manager");
			var detail = workOrderService.detail(woId);
			int built = detail.workOrder().quantity() - detail.remainingToBuild();
			if (built >= count || detail.remainingToBuild() == 0) {
				break;
			}
			as(worker);
			at(assembleDay, 9, 0);
			time.setNow(time.now().plusMinutes(minute));
			minute += 25;
			UnitDto unit = workOrderService.assemble(woId);
			inspectAndPack(unit.serialNo(), finishDay, minute, true);
		}
	}

	/** 주문 4 진행분: 일부는 검사 대기, 포장 대기, 불합격 상태로 남겨 작업대 시연에 쓴다. */
	private void partialBuild(Long woId, int day) {
		String worker = workerOf(woId);
		// 포장까지 끝나는 유닛 하나
		as(worker);
		at(day, 9, 10);
		UnitDto u1 = workOrderService.assemble(woId);
		inspectAndPack(u1.serialNo(), day, 30, true);
		// 검사 합격, 포장 대기
		as(worker);
		at(day, 10, 0);
		UnitDto u2 = workOrderService.assemble(woId);
		as("worker2");
		at(day, 14, 0);
		unitService.inspect(u2.serialNo(), new InspectionRequest(true, null, null));
		// 불합격, 처리 대기
		as(worker);
		at(-1, 9, 30);
		UnitDto u3 = workOrderService.assemble(woId);
		as("worker2");
		at(-1, 13, 40);
		unitService.inspect(u3.serialNo(), new InspectionRequest(false, DefectType.SWITCH_CHATTER,
				"W, E 키 연타 입력. 스위치 교체 필요"));
		// 검사 대기 1대 (남은 1대는 아직 조립 전: 자재 예약으로 잡혀 있음)
		as(worker);
		at(-1, 15, 0);
		workOrderService.assemble(woId);
	}

	/**
	 * 검사 결과는 난수로 정하되, 불량 로트 스위치가 들어간 유닛은 채터링 불량 확률을 높인다.
	 * 불합격이면 재작업 후 재검사(합격)하거나 폐기한다.
	 */
	private void inspectAndPack(String serial, int day, int minuteOffset, boolean pack) {
		boolean usesBadLot = usesBadLot(serial);
		as("worker2");
		at(day, 13, 0);
		time.setNow(time.now().plusMinutes(minuteOffset / 2));
		boolean fail;
		DefectType defect = null;
		if (usesBadLot && random.nextDouble() < 0.45) {
			fail = true;
			defect = DefectType.SWITCH_CHATTER;
		} else if (random.nextDouble() < 0.08) {
			fail = true;
			DefectType[] others = {DefectType.SOLDER_DEFECT, DefectType.STAB_RATTLE, DefectType.LED_FAIL,
					DefectType.USB_FAIL, DefectType.COSMETIC, DefectType.KEY_DEAD};
			defect = others[random.nextInt(others.length)];
		} else {
			fail = false;
		}
		if (!fail) {
			unitService.inspect(serial, new InspectionRequest(true, null, null));
		} else {
			unitService.inspect(serial, new InspectionRequest(false, defect, noteFor(defect)));
			time.setNow(time.now().plusMinutes(20));
			boolean scrap = defect == DefectType.SWITCH_CHATTER ? random.nextDouble() < 0.35
					: random.nextDouble() < 0.15;
			if (scrap) {
				as("manager");
				unitService.scrap(serial, "수리 비용이 커서 폐기");
				return;
			}
			unitService.rework(serial, defect == DefectType.SWITCH_CHATTER ? "불량 스위치 교체" : "재작업");
			time.setNow(time.now().plusMinutes(30));
			unitService.inspect(serial, new InspectionRequest(true, null, "재작업 후 합격"));
		}
		if (pack) {
			as("worker2");
			at(day, 16, 0);
			time.setNow(time.now().plusMinutes(minuteOffset / 3));
			unitService.pack(serial);
		}
	}

	private void ship(Long woId, int day, String trackingNo) {
		as("manager");
		at(day, 10, 30);
		Long orderId = workOrders.findWithRefs(woId).orElseThrow().getSalesOrder().getId();
		orderService.ship(orderId, trackingNo);
	}

	private boolean usesBadLot(String serial) {
		Long unitId = units.findBySerialNo(serial).orElseThrow().getId();
		return unitMaterials.findByUnitId(unitId).stream().anyMatch(m -> m.getLot().getLotNo().equals(badLotNo));
	}

	private String workerOf(Long woId) {
		return workOrders.findWithRefs(woId).orElseThrow().getAssignee().getUsername();
	}

	private static String noteFor(DefectType d) {
		return switch (d) {
			case SWITCH_CHATTER -> "한 번 눌렀는데 두 번 입력됨";
			case SOLDER_DEFECT -> "MCU 핀 납땜 브릿지";
			case STAB_RATTLE -> "스페이스바 덜걱거림";
			case LED_FAIL -> "LED 일부 미점등";
			case USB_FAIL -> "PC에서 장치 인식 안 됨";
			case COSMETIC -> "케이스 모서리 찍힘";
			case KEY_DEAD -> "Enter 키 무반응";
			case OTHER -> null;
		};
	}

	private void as(String username) {
		AppUser u = userMap.get(username);
		SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
				u.getUsername(), null, List.of(new SimpleGrantedAuthority("ROLE_" + u.getRole().name()))));
	}

	private void at(int dayOffset, int hour, int minute) {
		time.setNow(LocalDateTime.of(LocalDate.now().plusDays(dayOffset), java.time.LocalTime.of(hour, minute)));
	}
}
