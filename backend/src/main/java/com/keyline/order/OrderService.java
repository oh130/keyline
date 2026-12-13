package com.keyline.order;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.common.audit.AuditService;
import com.keyline.common.numbering.NumberingService;
import com.keyline.masterdata.Product;
import com.keyline.masterdata.ProductRepository;
import com.keyline.production.MaterialPlanner;
import com.keyline.production.MaterialPlanner.CheckResult;
import com.keyline.production.ProductionDtos.CreateWorkOrderRequest;
import com.keyline.production.ProductionDtos.ProductRef;
import com.keyline.production.ProductionDtos.UnitDto;
import com.keyline.production.ProductionDtos.WorkOrderSummary;
import com.keyline.production.Unit;
import com.keyline.production.UnitRepository;
import com.keyline.production.UnitStatus;
import com.keyline.production.WorkOrder;
import com.keyline.production.WorkOrderRepository;
import com.keyline.production.WorkOrderService;
import com.keyline.production.WorkOrderStatus;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Service
@Transactional(readOnly = true)
public class OrderService {

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyMMdd");

	private final SalesOrderRepository orders;
	private final ProductRepository products;
	private final WorkOrderRepository workOrders;
	private final UnitRepository units;
	private final WorkOrderService workOrderService;
	private final MaterialPlanner planner;
	private final AuditService audit;
	private final TimeProvider time;
	private final NumberingService numbering;

	public OrderService(SalesOrderRepository orders, ProductRepository products, WorkOrderRepository workOrders,
			UnitRepository units, WorkOrderService workOrderService, MaterialPlanner planner, AuditService audit,
			TimeProvider time, NumberingService numbering) {
		this.orders = orders;
		this.products = products;
		this.workOrders = workOrders;
		this.units = units;
		this.workOrderService = workOrderService;
		this.planner = planner;
		this.audit = audit;
		this.time = time;
		this.numbering = numbering;
	}

	// ----- DTO -----

	public record OrderSummary(Long id, String orderNo, String customerName, ProductRef product, int quantity,
			LocalDate dueDate, OrderStatus status, String note, String createdBy, LocalDateTime createdAt,
			LocalDateTime shippedAt, String trackingNo, int plannedQty, int doneQty) {
	}

	public record OrderDetail(OrderSummary order, List<WorkOrderSummary> workOrders, List<UnitDto> units,
			int unplannedQty, CheckResult unplannedMaterials) {
	}

	public record CreateOrderRequest(
			@NotBlank @Size(max = 50) String customerName,
			@NotNull Long productId,
			@NotNull @Min(1) @Max(500) Integer quantity,
			LocalDate dueDate,
			@Size(max = 300) String note,
			/** true면 주문 수량 전체로 승인 대기 작업 지시를 같이 만든다 */
			boolean createWorkOrder,
			Long assigneeId) {
	}

	public record ShipRequest(@Size(max = 50) String trackingNo) {
	}

	// ----- 조회 -----

	public List<OrderSummary> list() {
		List<SalesOrder> all = orders.findAllWithProduct();
		Map<Long, List<WorkOrder>> wosByOrder = workOrders.findAllWithRefs().stream()
				.filter(w -> w.getSalesOrder() != null)
				.collect(Collectors.groupingBy(w -> w.getSalesOrder().getId()));
		Map<Long, Long> doneByWo = units.findAllWithRefs().stream()
				.filter(u -> u.getStatus() == UnitStatus.PACKED || u.getStatus() == UnitStatus.SHIPPED)
				.collect(Collectors.groupingBy(u -> u.getWorkOrder().getId(), Collectors.counting()));
		return all.stream().map(o -> {
			List<WorkOrder> wos = wosByOrder.getOrDefault(o.getId(), List.of());
			return toSummary(o, wos, doneByWo);
		}).toList();
	}

	public OrderDetail detail(Long id) {
		SalesOrder o = orders.findWithProduct(id).orElseThrow(() -> ApiException.notFound("주문"));
		List<WorkOrder> wos = workOrders.findBySalesOrderId(id);
		List<Unit> orderUnits = wos.isEmpty() ? List.of()
				: units.findByWorkOrderIds(wos.stream().map(WorkOrder::getId).toList()).stream()
						.sorted(Comparator.comparing(Unit::getId)).toList();
		Map<Long, Long> doneByWo = orderUnits.stream()
				.filter(u -> u.getStatus() == UnitStatus.PACKED || u.getStatus() == UnitStatus.SHIPPED)
				.collect(Collectors.groupingBy(u -> u.getWorkOrder().getId(), Collectors.counting()));
		OrderSummary summary = toSummary(o, wos, doneByWo);
		int unplanned = o.getStatus() == OrderStatus.CANCELLED || o.getStatus() == OrderStatus.SHIPPED ? 0
				: Math.max(0, o.getQuantity() - summary.plannedQty());
		CheckResult check = unplanned > 0 ? planner.check(o.getProduct().getId(), unplanned, null) : null;
		return new OrderDetail(summary, workOrderService.summarize(wos), workOrderService.toUnitDtos(orderUnits),
				unplanned, check);
	}

	// ----- 변경 -----

	@Transactional
	public OrderSummary create(CreateOrderRequest r) {
		Product product = products.findById(r.productId()).orElseThrow(() -> ApiException.notFound("제품"));
		if (!product.isActive()) {
			throw ApiException.badRequest("PRODUCT_INACTIVE", "판매 중지된 제품입니다.");
		}
		LocalDateTime now = time.now();
		SalesOrder order = orders.save(new SalesOrder(nextOrderNo(now), r.customerName().trim(), product,
				r.quantity(), r.dueDate(), r.note() == null || r.note().isBlank() ? null : r.note().trim(),
				AuditService.currentUsername(), now));
		audit.record("ORDER_CREATE", "ORDER", order.getOrderNo(),
				order.getCustomerName() + " / " + product.getCode() + " × " + r.quantity());
		if (r.createWorkOrder()) {
			workOrderService.create(new CreateWorkOrderRequest(null, order.getId(), r.quantity(), r.assigneeId(),
					r.dueDate(), null));
		}
		return toSummary(order, workOrders.findBySalesOrderId(order.getId()), Map.of());
	}

	/** 생산이 시작되기 전(조립된 유닛이 없을 때)만 취소 가능. 딸린 작업 지시도 함께 취소한다. */
	@Transactional
	public OrderSummary cancel(Long id) {
		SalesOrder o = orders.findWithProduct(id).orElseThrow(() -> ApiException.notFound("주문"));
		if (o.getStatus() == OrderStatus.SHIPPED || o.getStatus() == OrderStatus.CANCELLED) {
			throw ApiException.conflict("INVALID_STATUS", "출하됐거나 이미 취소된 주문입니다.");
		}
		List<WorkOrder> wos = workOrders.findBySalesOrderId(id);
		boolean started = !wos.isEmpty()
				&& !units.findByWorkOrderIds(wos.stream().map(WorkOrder::getId).toList()).isEmpty();
		if (started) {
			throw ApiException.conflict("PRODUCTION_STARTED", "이미 조립이 시작된 주문은 취소할 수 없습니다.");
		}
		wos.stream().filter(w -> w.getStatus() != WorkOrderStatus.CANCELLED).forEach(WorkOrder::cancel);
		o.changeStatus(OrderStatus.CANCELLED);
		audit.record("ORDER_CANCEL", "ORDER", o.getOrderNo(), null);
		return toSummary(o, wos, Map.of());
	}

	/** 출하: 포장 완료된 유닛 중 먼저 포장된 것부터 주문 수량만큼 출하 처리 */
	@Transactional
	public OrderSummary ship(Long id, String trackingNo) {
		SalesOrder o = orders.findWithProduct(id).orElseThrow(() -> ApiException.notFound("주문"));
		if (o.getStatus() != OrderStatus.READY) {
			throw ApiException.conflict("NOT_READY", "출하 대기(READY) 상태인 주문만 출하할 수 있습니다.");
		}
		List<WorkOrder> wos = workOrders.findBySalesOrderId(id);
		List<Unit> packed = units.findByWorkOrderIds(wos.stream().map(WorkOrder::getId).toList()).stream()
				.filter(u -> u.getStatus() == UnitStatus.PACKED)
				.sorted(Comparator.comparing(Unit::getPackedAt).thenComparing(Unit::getId))
				.limit(o.getQuantity())
				.toList();
		if (packed.size() < o.getQuantity()) {
			throw ApiException.conflict("NOT_ENOUGH_PACKED", "포장 완료 수량이 부족합니다.");
		}
		LocalDateTime now = time.now();
		packed.forEach(u -> u.markShipped(now));
		String tn = trackingNo == null || trackingNo.isBlank() ? null : trackingNo.trim();
		o.ship(now, tn);
		audit.record("ORDER_SHIP", "ORDER", o.getOrderNo(),
				packed.size() + "대" + (tn == null ? "" : " / 송장 " + tn));
		Map<Long, Long> done = packed.stream()
				.collect(Collectors.groupingBy(u -> u.getWorkOrder().getId(), Collectors.counting()));
		return toSummary(o, wos, done);
	}

	private OrderSummary toSummary(SalesOrder o, List<WorkOrder> wos, Map<Long, Long> doneByWo) {
		int planned = wos.stream().filter(w -> w.getStatus() != WorkOrderStatus.CANCELLED)
				.mapToInt(WorkOrder::getQuantity).sum();
		int done = wos.stream().mapToInt(w -> doneByWo.getOrDefault(w.getId(), 0L).intValue()).sum();
		return new OrderSummary(o.getId(), o.getOrderNo(), o.getCustomerName(), ProductRef.of(o.getProduct()),
				o.getQuantity(), o.getDueDate(), o.getStatus(), o.getNote(), o.getCreatedBy(), o.getCreatedAt(),
				o.getShippedAt(), o.getTrackingNo(), planned, Math.min(done, o.getQuantity()));
	}

	private String nextOrderNo(LocalDateTime now) {
		String day = now.toLocalDate().format(DAY);
		return "SO-" + day + "-" + String.format("%03d", numbering.next("SO-" + day));
	}
}
