package com.keyline.production;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.core.context.SecurityContextHolder;

import com.keyline.auth.AppUser;
import com.keyline.auth.Role;
import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.dashboard.OeeService;
import com.keyline.equipment.DowntimeReason;
import com.keyline.equipment.EquipmentService;
import com.keyline.equipment.EquipmentService.StopRequest;
import com.keyline.inventory.InventoryService;
import com.keyline.inventory.Lot;
import com.keyline.inventory.LotRepository;
import com.keyline.inventory.StockMovementRepository;
import com.keyline.masterdata.MasterDataDtos.RoutingStepRequest;
import com.keyline.masterdata.MasterDataService;
import com.keyline.masterdata.Part;
import com.keyline.masterdata.Product;
import com.keyline.masterdata.StepType;
import com.keyline.order.OrderService;
import com.keyline.order.OrderService.CreateOrderRequest;
import com.keyline.order.OrderService.OrderSummary;
import com.keyline.order.OrderStatus;
import com.keyline.production.MaterialPlanner.CheckResult;
import com.keyline.production.ProductionDtos.CreateWorkOrderRequest;
import com.keyline.production.ProductionDtos.InspectionRequest;
import com.keyline.production.ProductionDtos.UnitDto;
import com.keyline.production.ProductionDtos.WorkOrderSummary;
import com.keyline.support.Fixtures;
import com.keyline.trace.TraceService;

/**
 * 재고 정확성·추적성·흐름 관리 세 가지 핵심 규칙을 실제 서비스(실 DB 트랜잭션)로 검증한다.
 */
@SpringBootTest(properties = {"keyline.seed.enabled=false",
		"spring.datasource.url=jdbc:h2:mem:flow;DB_CLOSE_DELAY=-1"})
class ProductionFlowTest {

	@Autowired
	Fixtures fx;
	@Autowired
	InventoryService inventory;
	@Autowired
	WorkOrderService workOrders;
	@Autowired
	UnitService units;
	@Autowired
	OrderService orders;
	@Autowired
	TraceService trace;
	@Autowired
	LotRepository lots;
	@Autowired
	StockMovementRepository movements;
	@Autowired
	UnitMaterialRepository unitMaterials;
	@Autowired
	EquipmentService equipment;
	@Autowired
	MasterDataService masterData;
	@Autowired
	OeeService oee;
	@Autowired
	TimeProvider time;

	AppUser manager;
	AppUser worker;

	@BeforeEach
	void setUp() {
		manager = fx.user(Role.MANAGER);
		worker = fx.user(Role.WORKER);
		fx.loginAs(manager);
	}

	@AfterEach
	void tearDown() {
		SecurityContextHolder.clearContext();
	}

	private WorkOrderSummary createWo(Product product, int qty) {
		fx.loginAs(manager);
		return workOrders.create(new CreateWorkOrderRequest(product.getId(), null, qty, worker.getId(), null, null));
	}

	// ===================== 1. 정확한 재고 =====================

	@Test
	void 자재가_부족하면_작업지시_승인이_거절되고_부족_목록을_돌려준다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 10));
		inventory.receive(sw.getId(), 15, null, null, null);
		WorkOrderSummary wo = createWo(p, 2); // 20개 필요, 15개 있음

		assertThatThrownBy(() -> workOrders.release(wo.id()))
				.isInstanceOfSatisfying(ApiException.class, e -> {
					assertThat(e.getCode()).isEqualTo("MATERIAL_SHORTAGE");
					CheckResult check = (CheckResult) e.getDetails();
					assertThat(check.lines()).singleElement()
							.satisfies(l -> assertThat(l.shortage()).isEqualTo(5));
				});

		inventory.receive(sw.getId(), 5, null, null, null);
		assertThat(workOrders.release(wo.id()).status()).isEqualTo(WorkOrderStatus.RELEASED);
	}

	@Test
	void 승인된_작업지시가_예약한_자재는_다른_작업지시가_가져갈_수_없다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 10));
		inventory.receive(sw.getId(), 30, null, null, null);
		WorkOrderSummary first = createWo(p, 2); // 20개 예약
		workOrders.release(first.id());
		WorkOrderSummary second = createWo(p, 2); // 여유 10개뿐

		assertThatThrownBy(() -> workOrders.release(second.id()))
				.isInstanceOfSatisfying(ApiException.class,
						e -> assertThat(e.getCode()).isEqualTo("MATERIAL_SHORTAGE"));
	}

	@Test
	void 조립하면_BOM대로_먼저_입고된_로트부터_차감하고_이력을_남긴다() {
		Part sw = fx.part("SW");
		Part pcb = fx.part("PCB");
		Product p = fx.product(Map.of(sw, 6, pcb, 1));
		Lot oldLot = inventory.receive(sw.getId(), 4, null, "OLD-" + sw.getCode(), null);
		Lot newLot = inventory.receive(sw.getId(), 10, null, "NEW-" + sw.getCode(), null);
		inventory.receive(pcb.getId(), 3, null, null, null);
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());

		fx.loginAs(worker);
		UnitDto unit = workOrders.assemble(wo.id());

		// 오래된 로트 4개를 다 쓰고 새 로트에서 2개
		assertThat(lots.findById(oldLot.getId()).orElseThrow().getRemainingQty()).isZero();
		assertThat(lots.findById(newLot.getId()).orElseThrow().getRemainingQty()).isEqualTo(8);
		// 로트 잔량 = 이동 이력 합계
		assertThat(movements.sumQuantityByLotId(oldLot.getId())).isZero();
		assertThat(movements.sumQuantityByLotId(newLot.getId())).isEqualTo(8);
		// 추적 기록: 스위치 로트 2개 + PCB 로트 1개
		Long unitId = trace.traceUnit(unit.serialNo()).unit().id();
		assertThat(unitMaterials.findByUnitId(unitId))
				.extracting(m -> m.getLot().getLotNo(), UnitMaterial::getQuantity)
				.contains(org.assertj.core.groups.Tuple.tuple(oldLot.getLotNo(), 4),
						org.assertj.core.groups.Tuple.tuple(newLot.getLotNo(), 2));
	}

	@Test
	void 격리된_로트는_투입되지_않는다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 5));
		Lot held = inventory.receive(sw.getId(), 100, null, null, null);
		Lot ok = inventory.receive(sw.getId(), 10, null, "OK-" + sw.getCode(), null);
		inventory.hold(held.getId(), "채터링 의심");
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());

		fx.loginAs(worker);
		workOrders.assemble(wo.id());

		assertThat(lots.findById(held.getId()).orElseThrow().getRemainingQty()).isEqualTo(100);
		assertThat(lots.findById(ok.getId()).orElseThrow().getRemainingQty()).isEqualTo(5);
	}

	@Test
	void 조립중_한_부품이라도_모자라면_전체가_롤백된다() {
		Part sw = fx.part("SW");
		Part pcb = fx.part("PCB");
		Product p = fx.product(Map.of(sw, 5, pcb, 1));
		Lot swLot = inventory.receive(sw.getId(), 50, null, null, null);
		Lot pcbLot = inventory.receive(pcb.getId(), 1, null, null, null);
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());
		// 승인 후 누군가 PCB를 실사 조정으로 빼버린 상황
		inventory.adjust(pcbLot.getId(), -1, "파손");

		fx.loginAs(worker);
		assertThatThrownBy(() -> workOrders.assemble(wo.id()))
				.isInstanceOfSatisfying(ApiException.class,
						e -> assertThat(e.getCode()).isEqualTo("INSUFFICIENT_STOCK"));
		// 스위치도 차감되지 않았고 유닛도 생기지 않았다
		assertThat(lots.findById(swLot.getId()).orElseThrow().getRemainingQty()).isEqualTo(50);
		fx.loginAs(manager);
		assertThat(workOrders.detail(wo.id()).units()).isEmpty();
	}

	@Test
	void 조정으로_재고를_음수로_만들_수_없다() {
		Part sw = fx.part("SW");
		Lot lot = inventory.receive(sw.getId(), 3, null, null, null);
		assertThatThrownBy(() -> inventory.adjust(lot.getId(), -4, "실사"))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("NEGATIVE_STOCK"));
	}

	// ===================== 2. 추적성 =====================

	@Test
	void 로트에서_영향받은_완제품과_출하된_고객을_역추적한다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 2));
		Lot lot = inventory.receive(sw.getId(), 10, null, null, null);
		OrderSummary order = orders.create(new CreateOrderRequest("고객A", p.getId(), 2, null, null, true,
				worker.getId()));
		Long woId = orders.detail(order.id()).workOrders().get(0).id();
		workOrders.release(woId);

		fx.loginAs(worker);
		List<String> serials = List.of(workOrders.assemble(woId).serialNo(), workOrders.assemble(woId).serialNo());
		for (String s : serials) {
			units.inspect(s, new InspectionRequest(true, null, null));
			units.pack(s);
		}
		fx.loginAs(manager);
		orders.ship(order.id(), "TRK-1");

		TraceService.LotTrace lt = trace.traceLot(lot.getLotNo());
		assertThat(lt.units()).extracting(TraceService.AffectedUnit::serialNo)
				.containsExactlyInAnyOrderElementsOf(serials);
		assertThat(lt.shippedCustomers()).containsExactly("고객A");
		assertThat(lt.consumedQty()).isEqualTo(4);

		TraceService.UnitTrace ut = trace.traceUnit(serials.get(0));
		assertThat(ut.materials()).singleElement().satisfies(m -> assertThat(m.lotNo()).isEqualTo(lot.getLotNo()));
		assertThat(ut.order().customerName()).isEqualTo("고객A");
	}

	// ===================== 3. 흐름 관리 =====================

	@Test
	void 주문부터_출하까지_상태가_순서대로_바뀐다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 10, null, null, null);
		OrderSummary order = orders.create(new CreateOrderRequest("고객B", p.getId(), 2, null, null, true,
				worker.getId()));
		assertThat(order.status()).isEqualTo(OrderStatus.RECEIVED);
		Long woId = orders.detail(order.id()).workOrders().get(0).id();

		workOrders.release(woId);
		assertThat(orders.detail(order.id()).order().status()).isEqualTo(OrderStatus.IN_PRODUCTION);

		fx.loginAs(worker);
		String a = workOrders.assemble(woId).serialNo();
		String b = workOrders.assemble(woId).serialNo();
		assertThatThrownBy(() -> workOrders.assemble(woId))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("QUANTITY_REACHED"));

		units.inspect(a, new InspectionRequest(true, null, null));
		units.pack(a);
		fx.loginAs(manager);
		assertThat(orders.detail(order.id()).order().status()).isEqualTo(OrderStatus.IN_PRODUCTION);

		fx.loginAs(worker);
		units.inspect(b, new InspectionRequest(true, null, null));
		units.pack(b);
		fx.loginAs(manager);
		assertThat(workOrders.detail(woId).workOrder().status()).isEqualTo(WorkOrderStatus.COMPLETED);
		assertThat(orders.detail(order.id()).order().status()).isEqualTo(OrderStatus.READY);

		assertThat(orders.ship(order.id(), null).status()).isEqualTo(OrderStatus.SHIPPED);
		assertThat(units.get(a).status()).isEqualTo(UnitStatus.SHIPPED);
	}

	@Test
	void 불합격은_불량유형이_필수이고_폐기하면_한대를_더_만들어야_한다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 10, null, null, null);
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());

		fx.loginAs(worker);
		String s = workOrders.assemble(wo.id()).serialNo();
		assertThatThrownBy(() -> units.inspect(s, new InspectionRequest(false, null, "이상함")))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("DEFECT_REQUIRED"));
		units.inspect(s, new InspectionRequest(false, DefectType.SWITCH_CHATTER, null));
		// 불합격 유닛은 포장할 수 없다
		assertThatThrownBy(() -> units.pack(s)).isInstanceOf(ApiException.class);

		fx.loginAs(manager);
		units.scrap(s, "폐기");
		assertThat(workOrders.detail(wo.id()).remainingToBuild()).isEqualTo(1);

		fx.loginAs(worker);
		String s2 = workOrders.assemble(wo.id()).serialNo();
		assertThat(s2).isNotEqualTo(s);
	}

	@Test
	void 재작업하면_다시_검사_대기로_돌아간다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 10, null, null, null);
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());
		fx.loginAs(worker);
		String s = workOrders.assemble(wo.id()).serialNo();
		units.inspect(s, new InspectionRequest(false, DefectType.SOLDER_DEFECT, null));

		UnitDto reworked = units.rework(s, "재납땜");
		assertThat(reworked.status()).isEqualTo(UnitStatus.IN_PROCESS);
		assertThat(reworked.reworkCount()).isEqualTo(1);
		// 불합격 난 그 검사 공정부터 다시
		assertThat(reworked.currentStep().name()).isEqualTo("검사");
		UnitDto passed = units.inspect(s, new InspectionRequest(true, null, null));
		assertThat(passed.status()).isEqualTo(UnitStatus.IN_PROCESS);
		assertThat(passed.currentStep().name()).isEqualTo("포장");
	}

	// ===================== 4. 라우팅·설비 =====================

	@Test
	void 라우팅_순서를_건너뛰어_처리할_수_없다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 10, null, null, null);
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());
		fx.loginAs(worker);
		String s = workOrders.assemble(wo.id()).serialNo();

		// 검사 차례인데 포장을 누르면 거절
		assertThatThrownBy(() -> units.pack(s))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("WRONG_STEP"));
		units.inspect(s, new InspectionRequest(true, null, null));
		assertThat(units.pack(s).status()).isEqualTo(UnitStatus.PACKED);
		// 공정 실적이 조립 → 검사 → 포장 순서로 남는다
		assertThat(trace.traceUnit(s).operations()).extracting(ProductionDtos.OperationDto::stepName)
				.containsExactly("조립", "검사", "포장");
	}

	@Test
	void 설비가_정지되면_그_설비의_공정은_진행할_수_없고_재가동하면_다시_된다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 10, null, null, null);
		WorkOrderSummary wo = createWo(p, 2);
		workOrders.release(wo.id());
		var steps = fx.routing(p);
		Long assemblyEq = steps.get(0).getEquipment().getId();
		Long testerEq = steps.get(1).getEquipment().getId();

		fx.loginAs(worker);
		String s = workOrders.assemble(wo.id()).serialNo();
		equipment.stop(testerEq, new StopRequest(DowntimeReason.BREAKDOWN, "지그 파손"));
		assertThatThrownBy(() -> units.inspect(s, new InspectionRequest(true, null, null)))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("EQUIPMENT_DOWN"));
		// 다른 설비(조립대)는 영향 없음
		workOrders.assemble(wo.id());

		equipment.resume(testerEq);
		assertThat(units.inspect(s, new InspectionRequest(true, null, null)).currentStep().name()).isEqualTo("포장");

		equipment.stop(assemblyEq, new StopRequest(DowntimeReason.SETUP, null));
		assertThatThrownBy(() -> equipment.stop(assemblyEq, new StopRequest(DowntimeReason.OTHER, null)))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("ALREADY_DOWN"));
	}

	@Test
	void 라우팅은_조립으로_시작해_포장으로_끝나야_하고_진행중인_유닛이_있으면_바꿀_수_없다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		Long eq = fx.equipment("EQ").getId();

		assertThatThrownBy(() -> masterData.replaceRouting(p.getId(), List.of(
				new RoutingStepRequest("검사", StepType.INSPECTION, eq, 60),
				new RoutingStepRequest("포장", StepType.PACKING, eq, 60))))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("ROUTING_FIRST"));

		inventory.receive(sw.getId(), 10, null, null, null);
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());
		fx.loginAs(worker);
		workOrders.assemble(wo.id());
		fx.loginAs(manager);
		assertThatThrownBy(() -> masterData.replaceRouting(p.getId(), List.of(
				new RoutingStepRequest("조립", StepType.ASSEMBLY, eq, 60),
				new RoutingStepRequest("포장", StepType.PACKING, eq, 60))))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("ROUTING_LOCKED"));
	}

	@Test
	void OEE는_가동률_성능_품질의_곱이다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 10, null, null, null);
		WorkOrderSummary wo = createWo(p, 3);
		workOrders.release(wo.id());
		Long assemblyEq = fx.routing(p).get(0).getEquipment().getId(); // 조립 표준 시간 600초
		LocalDate yesterday = LocalDate.now().minusDays(1);
		try {
			fx.loginAs(worker);
			// 어제: 조립 3대(표준 10분씩 = 30분), 중간에 10분 정지
			//   계획 시간 = 첫 작업 시작(10:10 − 10분 = 10:00) ~ 마지막 작업 끝(10:45) = 45분
			time.setNow(yesterday.atTime(10, 10));
			String bad = workOrders.assemble(wo.id()).serialNo();
			time.setNow(yesterday.atTime(10, 22));
			workOrders.assemble(wo.id());
			equipment.stop(assemblyEq, new StopRequest(DowntimeReason.BREAKDOWN, null));
			time.setNow(yesterday.atTime(10, 32));
			equipment.resume(assemblyEq);
			time.setNow(yesterday.atTime(10, 45));
			workOrders.assemble(wo.id());
			// 1대는 검사 불합격 → 조립 설비의 품질 손실
			units.inspect(bad, new InspectionRequest(false, DefectType.SOLDER_DEFECT, null));
		} finally {
			time.reset();
		}

		OeeService.EquipmentOee e = oee.report(2).equipment().stream()
				.filter(x -> x.equipmentId().equals(assemblyEq)).findFirst().orElseThrow();
		// 시계를 옮기는 사이에 흐른 밀리초 때문에 분 단위 내림이 1 작아지거나 소수 첫째 자리가 흔들릴 수 있다
		org.assertj.core.data.Offset<Double> d = org.assertj.core.data.Offset.offset(0.11);
		assertThat(e.time().plannedMinutes()).isBetween(44L, 45L);
		assertThat(e.time().downMinutes()).isBetween(9L, 10L);
		assertThat(e.availability()).isCloseTo(77.8, d);  // (45 − 10) ÷ 45
		assertThat(e.performance()).isCloseTo(85.7, d);   // 30 ÷ 35
		assertThat(e.quality()).isCloseTo(66.7, d);       // 2 ÷ 3
		assertThat(e.oee()).isCloseTo(44.4, d);           // 0.778 × 0.857 × 0.667
	}

	@Test
	void 작업자는_자기에게_배정된_작업지시만_조립할_수_있다() {
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 10, null, null, null);
		WorkOrderSummary wo = createWo(p, 1);
		workOrders.release(wo.id());

		fx.loginAs(fx.user(Role.WORKER));
		assertThatThrownBy(() -> workOrders.assemble(wo.id()))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("FORBIDDEN"));
	}
}
