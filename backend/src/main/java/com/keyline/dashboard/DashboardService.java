package com.keyline.dashboard;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.TimeProvider;
import com.keyline.inventory.Lot;
import com.keyline.inventory.StockQueryService;
import com.keyline.inventory.StockQueryService.StockRow;
import com.keyline.inventory.StockQueryService.StockState;
import com.keyline.order.OrderStatus;
import com.keyline.order.SalesOrder;
import com.keyline.order.SalesOrderRepository;
import com.keyline.production.DefectType;
import com.keyline.production.Inspection;
import com.keyline.production.InspectionRepository;
import com.keyline.production.Unit;
import com.keyline.production.UnitMaterial;
import com.keyline.production.UnitMaterialRepository;
import com.keyline.production.UnitRepository;
import com.keyline.production.UnitStatus;
import com.keyline.production.WorkOrder;
import com.keyline.production.WorkOrderRepository;
import com.keyline.production.WorkOrderStatus;

/**
 * 대시보드·품질 화면용 집계.
 * 공방 규모(수백~수천 건)에서는 DB 집계 쿼리를 여러 개 두는 것보다 한 번 읽어 메모리에서 묶는 쪽이
 * 코드가 단순하고 충분히 빠르다. 데이터가 커지면 이 부분부터 집계 쿼리로 바꾸면 된다.
 */
@Service
@Transactional(readOnly = true)
public class DashboardService {

	private final SalesOrderRepository orders;
	private final WorkOrderRepository workOrders;
	private final UnitRepository units;
	private final InspectionRepository inspections;
	private final UnitMaterialRepository unitMaterials;
	private final StockQueryService stockQuery;
	private final TimeProvider time;

	public DashboardService(SalesOrderRepository orders, WorkOrderRepository workOrders, UnitRepository units,
			InspectionRepository inspections, UnitMaterialRepository unitMaterials, StockQueryService stockQuery,
			TimeProvider time) {
		this.orders = orders;
		this.workOrders = workOrders;
		this.units = units;
		this.inspections = inspections;
		this.unitMaterials = unitMaterials;
		this.stockQuery = stockQuery;
		this.time = time;
	}

	// ================= 대시보드 =================

	public record Kpis(int openOrders, int readyToShip, int activeWorkOrders, int draftWorkOrders,
			int awaitingInspection, int awaitingPack, int failedUnits, int lowStockParts, int shortParts,
			double firstPassYield, int shippedUnits30d, int overdueOrders) {
	}

	public record DailyPoint(LocalDate date, int assembled, int passed, int failed, int packed, int shipped) {
	}

	public record DueOrder(Long id, String orderNo, String customerName, String productName, int quantity,
			LocalDate dueDate, OrderStatus status, long daysLeft) {
	}

	public record Dashboard(Kpis kpis, List<DailyPoint> daily, Map<OrderStatus, Long> orderPipeline,
			Map<WorkOrderStatus, Long> workOrderPipeline, List<StockRow> stockAlerts, List<DueOrder> dueSoon,
			List<ParetoItem> pareto) {
	}

	public Dashboard dashboard() {
		LocalDateTime now = time.now();
		LocalDate today = now.toLocalDate();
		List<SalesOrder> allOrders = orders.findAllWithProduct();
		List<WorkOrder> allWos = workOrders.findAllWithRefs();
		List<Unit> allUnits = units.findAllWithRefs();
		List<Inspection> allInspections = inspections.findAllOrdered();
		List<StockRow> stock = stockQuery.stock();

		Map<OrderStatus, Long> orderPipeline = new EnumMap<>(OrderStatus.class);
		for (OrderStatus s : OrderStatus.values()) {
			orderPipeline.put(s, 0L);
		}
		allOrders.forEach(o -> orderPipeline.merge(o.getStatus(), 1L, Long::sum));
		Map<WorkOrderStatus, Long> woPipeline = new EnumMap<>(WorkOrderStatus.class);
		for (WorkOrderStatus s : WorkOrderStatus.values()) {
			woPipeline.put(s, 0L);
		}
		allWos.forEach(w -> woPipeline.merge(w.getStatus(), 1L, Long::sum));
		Map<UnitStatus, Long> unitCounts = allUnits.stream()
				.collect(Collectors.groupingBy(Unit::getStatus, Collectors.counting()));

		LocalDateTime from30 = today.minusDays(29).atStartOfDay();
		int shipped30 = (int) allUnits.stream()
				.filter(u -> u.getShippedAt() != null && !u.getShippedAt().isBefore(from30)).count();

		List<DueOrder> dueSoon = allOrders.stream()
				.filter(o -> o.getDueDate() != null)
				.filter(o -> o.getStatus() != OrderStatus.SHIPPED && o.getStatus() != OrderStatus.CANCELLED)
				.map(o -> new DueOrder(o.getId(), o.getOrderNo(), o.getCustomerName(), o.getProduct().getName(),
						o.getQuantity(), o.getDueDate(), o.getStatus(),
						java.time.temporal.ChronoUnit.DAYS.between(today, o.getDueDate())))
				.filter(d -> d.daysLeft() <= 7)
				.sorted(Comparator.comparing(DueOrder::dueDate))
				.toList();

		Kpis kpis = new Kpis(
				(int) (orderPipeline.get(OrderStatus.RECEIVED) + orderPipeline.get(OrderStatus.IN_PRODUCTION)
						+ orderPipeline.get(OrderStatus.READY)),
				orderPipeline.get(OrderStatus.READY).intValue(),
				(int) (woPipeline.get(WorkOrderStatus.RELEASED) + woPipeline.get(WorkOrderStatus.IN_PROGRESS)),
				woPipeline.get(WorkOrderStatus.DRAFT).intValue(),
				unitCounts.getOrDefault(UnitStatus.ASSEMBLED, 0L).intValue(),
				unitCounts.getOrDefault(UnitStatus.PASSED, 0L).intValue(),
				unitCounts.getOrDefault(UnitStatus.FAILED, 0L).intValue(),
				(int) stock.stream().filter(s -> s.active() && s.state() == StockState.LOW).count(),
				(int) stock.stream().filter(s -> s.active() && s.state() == StockState.SHORT).count(),
				firstPassYield(allInspections, from30),
				shipped30,
				(int) dueSoon.stream().filter(d -> d.daysLeft() < 0).count());

		List<StockRow> alerts = stock.stream()
				.filter(s -> s.active() && s.state() != StockState.OK)
				.sorted(Comparator.comparing((StockRow s) -> s.state() == StockState.SHORT ? 0 : 1)
						.thenComparing(StockRow::free))
				.toList();

		return new Dashboard(kpis, daily(allUnits, allInspections, today, 14), orderPipeline, woPipeline, alerts,
				dueSoon, pareto(allInspections, from30));
	}

	private static List<DailyPoint> daily(List<Unit> allUnits, List<Inspection> allInspections, LocalDate today,
			int days) {
		Map<LocalDate, int[]> m = new LinkedHashMap<>();
		for (int i = days - 1; i >= 0; i--) {
			m.put(today.minusDays(i), new int[5]);
		}
		for (Unit u : allUnits) {
			bump(m, u.getAssembledAt(), 0);
			bump(m, u.getPackedAt(), 3);
			bump(m, u.getShippedAt(), 4);
		}
		for (Inspection i : allInspections) {
			bump(m, i.getInspectedAt(), i.isPassed() ? 1 : 2);
		}
		return m.entrySet().stream()
				.map(e -> new DailyPoint(e.getKey(), e.getValue()[0], e.getValue()[1], e.getValue()[2],
						e.getValue()[3], e.getValue()[4]))
				.toList();
	}

	private static void bump(Map<LocalDate, int[]> m, LocalDateTime at, int idx) {
		if (at != null) {
			int[] row = m.get(at.toLocalDate());
			if (row != null) {
				row[idx]++;
			}
		}
	}

	/** 직행률(First Pass Yield): 첫 검사에서 바로 합격한 유닛 비율 */
	private static double firstPassYield(List<Inspection> all, LocalDateTime from) {
		Map<Long, Inspection> first = new HashMap<>();
		for (Inspection i : all) {
			first.putIfAbsent(i.getUnit().getId(), i);
		}
		List<Inspection> recent = first.values().stream().filter(i -> !i.getInspectedAt().isBefore(from)).toList();
		if (recent.isEmpty()) {
			return 0;
		}
		long passed = recent.stream().filter(Inspection::isPassed).count();
		return Math.round(passed * 1000.0 / recent.size()) / 10.0;
	}

	// ================= 품질 =================

	public record ParetoItem(DefectType defectType, long count, double cumulativePercent) {
	}

	/**
	 * failRate: 이 로트를 쓴 유닛의 불합격률(%).
	 * controlUnits / controlFailRate: 같은 제품이면서 이 로트를 쓰지 않은 유닛 수와 그 불합격률(%). 비교 기준.
	 * lift: failRate ÷ controlFailRate. "같은 제품을 다른 로트로 만들었을 때보다 몇 배 더 불량이 나는가".
	 */
	public record LotQuality(Long lotId, String lotNo, String partCode, String partName, String supplier,
			int unitsUsing, int unitsFailed, double failRate, int controlUnits, double controlFailRate, double lift,
			DefectType topDefect, boolean onHold) {
	}

	public record ProductQuality(String productCode, String productName, int inspectedUnits, int firstPassUnits,
			double firstPassYield) {
	}

	public record InspectionRow(Long id, String serialNo, String productName, String woNo, boolean passed,
			DefectType defectType, String note, String inspector, LocalDateTime inspectedAt) {
	}

	public record Quality(int days, int inspections, int failures, double firstPassYield, double unitFailRate,
			List<ParetoItem> pareto, List<LotQuality> suspectLots, List<ProductQuality> byProduct,
			List<InspectionRow> recent) {
	}

	public Quality quality(int days) {
		LocalDateTime from = time.now().toLocalDate().minusDays(days - 1L).atStartOfDay();
		List<Inspection> all = inspections.findAllOrdered();
		List<Inspection> recent = inspections.findSince(from);
		int failures = (int) recent.stream().filter(i -> !i.isPassed()).count();
		return new Quality(days, recent.size(), failures, firstPassYield(all, from), unitFailRate(all),
				pareto(all, from), suspectLots(all), byProduct(all, from),
				recent.stream().limit(50).map(i -> new InspectionRow(i.getId(), i.getUnit().getSerialNo(),
						i.getUnit().getProduct().getName(), i.getUnit().getWorkOrder().getWoNo(), i.isPassed(),
						i.getDefectType(), i.getNote(), i.getInspector(), i.getInspectedAt())).toList());
	}

	/** 불량 유형별 건수(내림차순) + 누적 비율: 상위 몇 개 유형이 불량 대부분을 차지하는지 보는 파레토 분석 */
	private static List<ParetoItem> pareto(List<Inspection> all, LocalDateTime from) {
		Map<DefectType, Long> counts = all.stream()
				.filter(i -> !i.isPassed() && i.getDefectType() != null && !i.getInspectedAt().isBefore(from))
				.collect(Collectors.groupingBy(Inspection::getDefectType, Collectors.counting()));
		long total = counts.values().stream().mapToLong(Long::longValue).sum();
		List<ParetoItem> result = new ArrayList<>();
		long running = 0;
		for (Map.Entry<DefectType, Long> e : counts.entrySet().stream()
				.sorted(Map.Entry.<DefectType, Long>comparingByValue().reversed()).toList()) {
			running += e.getValue();
			result.add(new ParetoItem(e.getKey(), e.getValue(), Math.round(running * 1000.0 / total) / 10.0));
		}
		return result;
	}

	/** 검사받은 유닛 중 한 번이라도 불합격한 유닛 비율(%) */
	private static double unitFailRate(List<Inspection> all) {
		Map<Long, Boolean> failedByUnit = new HashMap<>();
		for (Inspection i : all) {
			failedByUnit.merge(i.getUnit().getId(), !i.isPassed(), Boolean::logicalOr);
		}
		if (failedByUnit.isEmpty()) {
			return 0;
		}
		long failed = failedByUnit.values().stream().filter(Boolean::booleanValue).count();
		return Math.round(failed * 1000.0 / failedByUnit.size()) / 10.0;
	}

	/**
	 * 의심 로트: "불량이 특정 부품 로트에서 몰려 나오는가"를 가려내 격리(hold)할 로트를 고르는 근거.
	 *
	 * 비교 기준을 '전체 평균'이 아니라 '같은 제품인데 이 로트를 안 쓴 유닛'으로 잡는다.
	 * 처음엔 전체 평균과 비교했는데 두 가지 문제가 있었다.
	 *  1) 불량 로트가 많이 쓰일수록 전체 평균 자체가 올라가서, 정작 불량 로트의 배수가 작아진다.
	 *  2) 매크로패드 전용 PCB처럼 그 제품에만 들어가는 부품 로트는, 같은 유닛에 불량 스위치가 같이 들어갔다는
	 *     이유만으로 똑같이 높게 나온다.
	 * 같은 제품 안에서 "이 로트를 쓴 것 vs 안 쓴 것"을 비교하면 1)이 사라지고, 2)처럼 그 제품의 모든 유닛이
	 * 같은 로트를 써서 비교 대상이 없는 경우는 판단을 보류(목록에서 제외)할 수 있다.
	 *
	 * 표본이 작을 때(예: 비교군 불량 0건) 0으로 나누거나 배수가 무한대로 튀지 않도록, 두 비율 모두
	 * (불량 + 0.5) / (대수 + 1)로 살짝 보정해서 나눈다. 이 로트를 쓴 유닛 5대·비교군 3대 이상일 때만, 1.5배 이상만 보여준다.
	 * (처음엔 3대로 했더니, 불량 스위치와 같은 유닛 3대에 딸려 들어간 65키 전용 부품 로트까지 잡혀서 5대로 올렸다.)
	 */
	private List<LotQuality> suspectLots(List<Inspection> all) {
		Map<Long, List<Inspection>> byUnit = all.stream().collect(Collectors.groupingBy(i -> i.getUnit().getId()));
		Set<Long> inspectedUnitIds = byUnit.keySet();
		if (inspectedUnitIds.isEmpty()) {
			return List.of();
		}
		// 유닛별 제품, 유닛별 불합격 여부(한 번이라도 불합격)
		Map<Long, Long> productOfUnit = new HashMap<>();
		Map<Long, Boolean> failedUnit = new HashMap<>();
		for (Inspection i : all) {
			productOfUnit.putIfAbsent(i.getUnit().getId(), i.getUnit().getProduct().getId());
			failedUnit.merge(i.getUnit().getId(), !i.isPassed(), Boolean::logicalOr);
		}
		List<UnitMaterial> materials = unitMaterials.findByUnitIds(inspectedUnitIds);
		Map<Long, Lot> lotById = new HashMap<>();
		Map<Long, Set<Long>> unitsByLot = new HashMap<>();
		for (UnitMaterial m : materials) {
			lotById.putIfAbsent(m.getLot().getId(), m.getLot());
			unitsByLot.computeIfAbsent(m.getLot().getId(), k -> new HashSet<>()).add(m.getUnit().getId());
		}
		List<LotQuality> result = new ArrayList<>();
		for (Map.Entry<Long, Set<Long>> e : unitsByLot.entrySet()) {
			Map<DefectType, Long> defects = new EnumMap<>(DefectType.class);
			int failedUnits = 0;
			for (Long unitId : e.getValue()) {
				List<Inspection> fails = byUnit.getOrDefault(unitId, List.of()).stream()
						.filter(i -> !i.isPassed()).toList();
				if (!fails.isEmpty()) {
					failedUnits++;
					fails.forEach(i -> defects.merge(i.getDefectType(), 1L, Long::sum));
				}
			}
			int using = e.getValue().size();
			if (failedUnits == 0 || using < 5) {
				continue;
			}
			// 비교군: 이 로트가 들어간 제품들의 유닛 중, 이 로트를 쓰지 않은 유닛
			Set<Long> productsOfLot = e.getValue().stream().map(productOfUnit::get).collect(Collectors.toSet());
			int controlUnits = 0;
			int controlFailed = 0;
			for (Map.Entry<Long, Long> u : productOfUnit.entrySet()) {
				if (productsOfLot.contains(u.getValue()) && !e.getValue().contains(u.getKey())) {
					controlUnits++;
					if (failedUnit.getOrDefault(u.getKey(), false)) {
						controlFailed++;
					}
				}
			}
			if (controlUnits < 3) {
				continue; // 비교할 대상이 없으면 이 로트 탓인지 알 수 없다
			}
			double smoothedLot = (failedUnits + 0.5) / (using + 1.0);
			double smoothedControl = (controlFailed + 0.5) / (controlUnits + 1.0);
			double lift = Math.round(smoothedLot / smoothedControl * 100.0) / 100.0;
			if (lift < 1.5) {
				continue;
			}
			Lot lot = lotById.get(e.getKey());
			double failRate = Math.round(failedUnits * 1000.0 / using) / 10.0;
			double controlFailRate = Math.round(controlFailed * 1000.0 / controlUnits) / 10.0;
			DefectType top = defects.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey)
					.orElse(null);
			result.add(new LotQuality(lot.getId(), lot.getLotNo(), lot.getPart().getCode(), lot.getPart().getName(),
					lot.getSupplier(), using, failedUnits, failRate, controlUnits, controlFailRate, lift, top,
					lot.getStatus() == com.keyline.inventory.LotStatus.ON_HOLD));
		}
		result.sort(Comparator.comparingDouble(LotQuality::lift).reversed()
				.thenComparing(Comparator.comparingInt(LotQuality::unitsFailed).reversed()));
		return result.stream().limit(10).toList();
	}

	private static List<ProductQuality> byProduct(List<Inspection> all, LocalDateTime from) {
		Map<Long, Inspection> first = new LinkedHashMap<>();
		for (Inspection i : all) {
			first.putIfAbsent(i.getUnit().getId(), i);
		}
		Map<String, List<Inspection>> byProduct = first.values().stream()
				.filter(i -> !i.getInspectedAt().isBefore(from))
				.collect(Collectors.groupingBy(i -> i.getUnit().getProduct().getCode()));
		Map<String, String> names = first.values().stream()
				.collect(Collectors.toMap(i -> i.getUnit().getProduct().getCode(),
						i -> i.getUnit().getProduct().getName(), (a, b) -> a));
		return byProduct.entrySet().stream().map(e -> {
			int n = e.getValue().size();
			int fp = (int) e.getValue().stream().filter(Inspection::isPassed).count();
			return new ProductQuality(e.getKey(), names.get(e.getKey()), n, fp, Math.round(fp * 1000.0 / n) / 10.0);
		}).sorted(Comparator.comparing(ProductQuality::productCode)).toList();
	}
}
