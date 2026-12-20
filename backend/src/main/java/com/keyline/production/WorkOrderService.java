package com.keyline.production;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.auth.AppUser;
import com.keyline.auth.AppUserRepository;
import com.keyline.auth.CurrentUser;
import com.keyline.auth.Role;
import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.common.audit.AuditService;
import com.keyline.common.numbering.NumberingService;
import com.keyline.equipment.EquipmentService;
import com.keyline.inventory.InventoryService;
import com.keyline.inventory.InventoryService.Allocation;
import com.keyline.masterdata.BomItem;
import com.keyline.masterdata.BomItemRepository;
import com.keyline.masterdata.Product;
import com.keyline.masterdata.ProductRepository;
import com.keyline.masterdata.RoutingStep;
import com.keyline.masterdata.RoutingStepRepository;
import com.keyline.order.OrderStatus;
import com.keyline.order.SalesOrder;
import com.keyline.order.SalesOrderRepository;
import com.keyline.production.MaterialPlanner.CheckResult;
import com.keyline.production.ProductionDtos.CreateWorkOrderRequest;
import com.keyline.production.ProductionDtos.RouteStepDto;
import com.keyline.production.ProductionDtos.StepState;
import com.keyline.production.ProductionDtos.UnitDto;
import com.keyline.production.ProductionDtos.WorkOrderDetail;
import com.keyline.production.ProductionDtos.WorkOrderSummary;

@Service
@Transactional(readOnly = true)
public class WorkOrderService {

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyMMdd");

	private final WorkOrderRepository workOrders;
	private final UnitRepository units;
	private final UnitMaterialRepository unitMaterials;
	private final InspectionRepository inspections;
	private final ProductRepository products;
	private final BomItemRepository bomItems;
	private final SalesOrderRepository orders;
	private final AppUserRepository users;
	private final MaterialPlanner planner;
	private final InventoryService inventory;
	private final CurrentUser currentUser;
	private final AuditService audit;
	private final TimeProvider time;
	private final NumberingService numbering;
	private final RoutingStepRepository routingSteps;
	private final OperationRecordRepository operations;
	private final EquipmentService equipment;

	public WorkOrderService(WorkOrderRepository workOrders, UnitRepository units,
			UnitMaterialRepository unitMaterials, InspectionRepository inspections, ProductRepository products,
			BomItemRepository bomItems, SalesOrderRepository orders, AppUserRepository users, MaterialPlanner planner,
			InventoryService inventory, CurrentUser currentUser, AuditService audit, TimeProvider time,
			NumberingService numbering, RoutingStepRepository routingSteps, OperationRecordRepository operations,
			EquipmentService equipment) {
		this.routingSteps = routingSteps;
		this.operations = operations;
		this.equipment = equipment;
		this.workOrders = workOrders;
		this.units = units;
		this.unitMaterials = unitMaterials;
		this.inspections = inspections;
		this.products = products;
		this.bomItems = bomItems;
		this.orders = orders;
		this.users = users;
		this.planner = planner;
		this.inventory = inventory;
		this.currentUser = currentUser;
		this.audit = audit;
		this.time = time;
		this.numbering = numbering;
	}

	// ---------------- 조회 ----------------

	/** 작업자는 자기에게 배정된 작업 지시만 본다. */
	public List<WorkOrderSummary> list() {
		AppUser me = currentUser.get();
		List<WorkOrder> all = workOrders.findAllWithRefs().stream()
				.filter(w -> me.getRole() != Role.WORKER
						|| w.getAssignee() != null && w.getAssignee().getId().equals(me.getId()))
				.toList();
		return summarize(all);
	}

	public List<WorkOrderSummary> summarize(List<WorkOrder> list) {
		if (list.isEmpty()) {
			return List.of();
		}
		Map<Long, List<Unit>> unitsByWo = units.findByWorkOrderIds(list.stream().map(WorkOrder::getId).toList())
				.stream().collect(Collectors.groupingBy(u -> u.getWorkOrder().getId()));
		return list.stream().map(w -> WorkOrderSummary.of(w, unitsByWo.getOrDefault(w.getId(), List.of()))).toList();
	}

	public WorkOrderDetail detail(Long id) {
		WorkOrder wo = workOrders.findWithRefs(id).orElseThrow(() -> ApiException.notFound("작업 지시"));
		AppUser me = currentUser.get();
		if (me.getRole() == Role.WORKER && !isAssignee(wo, me)) {
			throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "배정된 작업 지시만 볼 수 있습니다.");
		}
		List<Unit> list = units.findByWorkOrderId(id);
		int remaining = planner.remainingToBuild(wo, list);
		// 승인 전이면 "지금 승인하면 충분한가", 승인 후면 "남은 수량을 만들 자재가 있는가"를 보여준다
		CheckResult materials = planner.check(wo.getProduct().getId(),
				wo.getStatus() == WorkOrderStatus.DRAFT ? wo.getQuantity() : remaining, wo.getId());
		Routing routing = routing(wo.getProduct().getId());
		RouteStepDto firstStep = routing.isEmpty() ? null : RouteStepDto.of(routing.first(), StepState.TODO);
		return new WorkOrderDetail(WorkOrderSummary.of(wo, list), materials, remaining, firstStep, toUnitDtos(list));
	}

	public List<UnitDto> toUnitDtos(List<Unit> list) {
		if (list.isEmpty()) {
			return List.of();
		}
		Map<Long, Inspection> last = lastInspections();
		Map<Long, Routing> routings = allRoutings();
		return list.stream().map(u -> UnitDto.of(u, last.get(u.getId()),
				routings.getOrDefault(u.getProduct().getId(), new Routing(List.of())))).toList();
	}

	public UnitDto toUnitDto(Unit u) {
		List<Inspection> history = inspections.findByUnitId(u.getId());
		return UnitDto.of(u, history.isEmpty() ? null : history.get(history.size() - 1),
				routing(u.getProduct().getId()));
	}

	public Routing routing(Long productId) {
		return new Routing(routingSteps.findByProductId(productId));
	}

	/** 제품별 라우팅 전체 (유닛 목록을 한 번에 변환할 때 제품마다 조회하지 않으려고) */
	public Map<Long, Routing> allRoutings() {
		return routingSteps.findAllWithRefs().stream()
				.collect(Collectors.groupingBy(r -> r.getProduct().getId(),
						Collectors.collectingAndThen(Collectors.toList(), Routing::new)));
	}

	/** 유닛별 마지막 검사 기록 */
	public Map<Long, Inspection> lastInspections() {
		return inspections.findAllOrdered().stream()
				.collect(Collectors.toMap(i -> i.getUnit().getId(), Function.identity(), (a, b) -> b));
	}

	// ---------------- 생성 / 승인 / 취소 / 배정 ----------------

	@Transactional
	public WorkOrderSummary create(CreateWorkOrderRequest r) {
		SalesOrder order = null;
		Product product;
		if (r.salesOrderId() != null) {
			order = orders.findWithProduct(r.salesOrderId()).orElseThrow(() -> ApiException.notFound("주문"));
			if (order.getStatus() == OrderStatus.SHIPPED || order.getStatus() == OrderStatus.CANCELLED) {
				throw ApiException.badRequest("ORDER_CLOSED", "출하됐거나 취소된 주문에는 작업 지시를 만들 수 없습니다.");
			}
			product = order.getProduct();
			int planned = plannedQuantity(order.getId());
			if (planned + r.quantity() > order.getQuantity()) {
				throw ApiException.badRequest("OVER_PLANNED", "주문 수량(" + order.getQuantity() + ")을 넘습니다. 이미 계획된 수량: "
						+ planned + ", 추가 가능: " + (order.getQuantity() - planned));
			}
		} else {
			if (r.productId() == null) {
				throw ApiException.badRequest("PRODUCT_REQUIRED", "제품을 선택하세요.");
			}
			product = products.findById(r.productId()).orElseThrow(() -> ApiException.notFound("제품"));
		}
		if (!product.isActive()) {
			throw ApiException.badRequest("PRODUCT_INACTIVE", "판매 중지된 제품입니다.");
		}
		if (bomItems.findByProductId(product.getId()).isEmpty()) {
			throw ApiException.badRequest("BOM_EMPTY", "BOM이 등록되지 않은 제품은 생산할 수 없습니다.");
		}
		routing(product.getId()).ensureUsable();
		AppUser assignee = r.assigneeId() == null ? null : findWorker(r.assigneeId());
		LocalDateTime now = time.now();
		WorkOrder wo = workOrders.save(new WorkOrder(nextWoNo(now), order, product, r.quantity(), assignee,
				r.dueDate() != null ? r.dueDate() : order != null ? order.getDueDate() : null,
				blankToNull(r.note()), AuditService.currentUsername(), now));
		audit.record("WO_CREATE", "WORK_ORDER", wo.getWoNo(), product.getCode() + " × " + r.quantity());
		return WorkOrderSummary.of(wo, List.of());
	}

	/**
	 * 승인: 자재가 충분할 때만 RELEASED로 바꾼다.
	 * 부족하면 409와 함께 부족 부품 목록(details)을 돌려줘서, 화면이 무엇을 입고해야 하는지 바로 보여줄 수 있게 한다.
	 */
	@Transactional
	public WorkOrderSummary release(Long id) {
		WorkOrder wo = workOrders.findWithRefs(id).orElseThrow(() -> ApiException.notFound("작업 지시"));
		if (wo.getStatus() != WorkOrderStatus.DRAFT) {
			throw ApiException.conflict("INVALID_STATUS", "승인 대기(DRAFT) 상태만 승인할 수 있습니다.");
		}
		CheckResult check = planner.check(wo.getProduct().getId(), wo.getQuantity(), wo.getId());
		if (!check.ok()) {
			throw new ApiException(HttpStatus.CONFLICT, "MATERIAL_SHORTAGE",
					"자재가 부족해 승인할 수 없습니다. 부족 부품을 먼저 입고하세요.", check);
		}
		wo.release(time.now());
		SalesOrder order = wo.getSalesOrder();
		if (order != null && order.getStatus() == OrderStatus.RECEIVED) {
			order.changeStatus(OrderStatus.IN_PRODUCTION);
		}
		audit.record("WO_RELEASE", "WORK_ORDER", wo.getWoNo(), null);
		return WorkOrderSummary.of(wo, List.of());
	}

	@Transactional
	public WorkOrderSummary cancel(Long id) {
		WorkOrder wo = workOrders.findWithRefs(id).orElseThrow(() -> ApiException.notFound("작업 지시"));
		List<Unit> list = units.findByWorkOrderId(id);
		if (wo.getStatus() == WorkOrderStatus.COMPLETED || wo.getStatus() == WorkOrderStatus.CANCELLED) {
			throw ApiException.conflict("INVALID_STATUS", "완료되었거나 이미 취소된 작업 지시입니다.");
		}
		if (!list.isEmpty()) {
			throw ApiException.conflict("HAS_UNITS", "이미 조립된 유닛이 있어 취소할 수 없습니다. (부품이 투입됨)");
		}
		wo.cancel();
		audit.record("WO_CANCEL", "WORK_ORDER", wo.getWoNo(), null);
		return WorkOrderSummary.of(wo, list);
	}

	@Transactional
	public WorkOrderSummary assign(Long id, Long assigneeId) {
		WorkOrder wo = workOrders.findWithRefs(id).orElseThrow(() -> ApiException.notFound("작업 지시"));
		if (wo.getStatus() == WorkOrderStatus.COMPLETED || wo.getStatus() == WorkOrderStatus.CANCELLED) {
			throw ApiException.conflict("INVALID_STATUS", "끝난 작업 지시는 담당자를 바꿀 수 없습니다.");
		}
		AppUser assignee = assigneeId == null ? null : findWorker(assigneeId);
		wo.assign(assignee);
		audit.record("WO_ASSIGN", "WORK_ORDER", wo.getWoNo(), assignee == null ? "배정 해제" : assignee.getName());
		return WorkOrderSummary.of(wo, units.findByWorkOrderId(id));
	}

	// ---------------- 조립 ----------------

	/**
	 * 조립 완료 1대 처리 (라우팅의 첫 공정).
	 * 1. 작업 지시 행에 쓰기 락 → 동시에 눌러도 목표 수량을 넘겨 만들지 않음
	 * 2. 조립 설비가 멈춰 있으면 거절
	 * 3. 시리얼 발급, 유닛은 라우팅의 두 번째 공정 대기 상태로 생성
	 * 4. BOM대로 부품을 FIFO 차감하고, 어느 로트를 썼는지 UnitMaterial로 기록 (추적성)
	 * 5. 조립 공정 실적 기록
	 * 하나라도 실패하면 전체 롤백된다.
	 */
	@Transactional
	public UnitDto assemble(Long workOrderId) {
		WorkOrder wo = workOrders.findForUpdate(workOrderId).orElseThrow(() -> ApiException.notFound("작업 지시"));
		AppUser me = currentUser.get();
		if (me.getRole() == Role.WORKER && !isAssignee(wo, me)) {
			throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "본인에게 배정된 작업 지시만 조립할 수 있습니다.");
		}
		if (!WorkOrderStatus.OPEN_STATUSES.contains(wo.getStatus())) {
			throw ApiException.conflict("INVALID_STATUS", "승인된 작업 지시만 조립할 수 있습니다.");
		}
		List<Unit> existing = units.findByWorkOrderId(workOrderId);
		if (planner.remainingToBuild(wo, existing) <= 0) {
			throw ApiException.conflict("QUANTITY_REACHED", "목표 수량만큼 이미 조립했습니다.");
		}
		Routing routing = routing(wo.getProduct().getId());
		routing.ensureUsable();
		RoutingStep assembly = routing.first();
		equipment.ensureRunning(assembly.getEquipment());

		LocalDateTime now = time.now();
		Unit unit = units.save(new Unit(nextSerial(wo.getProduct(), now), wo, me.getUsername(), now,
				routing.after(assembly.getSeq()).getSeq()));
		for (BomItem line : bomItems.findByProductId(wo.getProduct().getId())) {
			List<Allocation> allocations = inventory.consumeFifo(line.getPart(), line.getQuantity(), "UNIT",
					unit.getSerialNo());
			for (Allocation a : allocations) {
				unitMaterials.save(new UnitMaterial(unit, a.lot(), a.quantity()));
			}
		}
		operations.save(new OperationRecord(unit, assembly.getSeq(), assembly.getName(), assembly.getType(),
				assembly.getEquipment(), assembly.getStandardSeconds(), true, me.getUsername(), now));
		wo.start();
		audit.record("UNIT_ASSEMBLE", "UNIT", unit.getSerialNo(), wo.getWoNo());
		return UnitDto.of(unit, null, routing);
	}

	// ---------------- 상태 동기화 (포장/출하 후 호출) ----------------

	/** 포장 수량이 목표에 도달하면 작업 지시 완료, 주문의 모든 작업이 끝나면 주문을 출하 대기로. */
	@Transactional
	public void syncAfterPack(WorkOrder wo) {
		List<Unit> list = units.findByWorkOrderId(wo.getId());
		long done = list.stream()
				.filter(u -> u.getStatus() == UnitStatus.PACKED || u.getStatus() == UnitStatus.SHIPPED).count();
		if (done >= wo.getQuantity() && wo.getStatus() != WorkOrderStatus.COMPLETED) {
			wo.complete(time.now());
			audit.record("WO_COMPLETE", "WORK_ORDER", wo.getWoNo(), null);
		}
		SalesOrder order = wo.getSalesOrder();
		if (order != null && order.getStatus() == OrderStatus.IN_PRODUCTION
				&& packedForOrder(order.getId()) >= order.getQuantity()) {
			order.changeStatus(OrderStatus.READY);
			audit.record("ORDER_READY", "ORDER", order.getOrderNo(), null);
		}
	}

	/** 주문에 딸린 작업 지시에서 포장 완료(출하 전) 상태인 유닛 수 */
	public long packedForOrder(Long orderId) {
		List<Long> woIds = workOrders.findBySalesOrderId(orderId).stream().map(WorkOrder::getId).toList();
		if (woIds.isEmpty()) {
			return 0;
		}
		return units.findByWorkOrderIds(woIds).stream().filter(u -> u.getStatus() == UnitStatus.PACKED).count();
	}

	/** 주문에 대해 이미 계획된(취소되지 않은) 작업 지시 수량 */
	public int plannedQuantity(Long orderId) {
		return workOrders.findBySalesOrderId(orderId).stream()
				.filter(w -> w.getStatus() != WorkOrderStatus.CANCELLED)
				.mapToInt(WorkOrder::getQuantity).sum();
	}

	// ---------------- 내부 ----------------

	private AppUser findWorker(Long userId) {
		AppUser u = users.findById(userId).orElseThrow(() -> ApiException.notFound("작업자"));
		if (u.getRole() != Role.WORKER || !u.isActive()) {
			throw ApiException.badRequest("NOT_WORKER", "활성 상태인 작업자에게만 배정할 수 있습니다.");
		}
		return u;
	}

	private static boolean isAssignee(WorkOrder wo, AppUser me) {
		return wo.getAssignee() != null && Objects.equals(wo.getAssignee().getId(), me.getId());
	}

	private String nextWoNo(LocalDateTime now) {
		String day = now.toLocalDate().format(DAY);
		return "WO-" + day + "-" + String.format("%03d", numbering.next("WO-" + day));
	}

	/** 시리얼: 제품코드-날짜-일련번호 (예: KL65-261218-0003) */
	private String nextSerial(Product product, LocalDateTime now) {
		String prefix = product.getCode() + "-" + now.toLocalDate().format(DAY);
		return prefix + "-" + String.format("%04d", numbering.next("SN-" + prefix));
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.trim();
	}
}
