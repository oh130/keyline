package com.keyline.production;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.inventory.LotRepository;
import com.keyline.inventory.LotStatus;
import com.keyline.masterdata.BomItem;
import com.keyline.masterdata.BomItemRepository;
import com.keyline.masterdata.Part;

/**
 * 자재 소요 계산.
 *
 * 개념 정리
 * - 가용(available): 투입 가능 상태(AVAILABLE) 로트의 잔량 합계. 격리(ON_HOLD) 로트는 제외
 * - 예약(reserved): 승인된(RELEASED/IN_PROGRESS) 작업 지시가 앞으로 조립할 남은 수량 × BOM 수량
 * - 여유(free) = 가용 - 예약
 *
 * 작업 지시를 승인할 때 "이 작업 지시의 필요량 ≤ 여유"인지 확인한다.
 * 이렇게 하면 이미 승인된 다른 작업 지시가 쓸 부품을 새 작업 지시가 가로채서,
 * 나중에 조립 직전에 부족을 발견하는 상황을 승인 시점에 미리 막을 수 있다.
 */
@Service
@Transactional(readOnly = true)
public class MaterialPlanner {

	private final LotRepository lots;
	private final BomItemRepository bomItems;
	private final WorkOrderRepository workOrders;
	private final UnitRepository units;

	public MaterialPlanner(LotRepository lots, BomItemRepository bomItems, WorkOrderRepository workOrders,
			UnitRepository units) {
		this.lots = lots;
		this.bomItems = bomItems;
		this.workOrders = workOrders;
		this.units = units;
	}

	public record MaterialLine(Long partId, String partCode, String partName, String unit, int perUnit,
			int required, int available, int reservedByOthers, int free, int shortage) {
	}

	public record CheckResult(boolean ok, int quantity, List<MaterialLine> lines) {
	}

	/** 부품별 수량 스냅샷 */
	public record StockLevels(Map<Long, Integer> available, Map<Long, Integer> onHold, Map<Long, Integer> lotCount) {
	}

	public StockLevels stockLevels() {
		Map<Long, Integer> available = new HashMap<>();
		Map<Long, Integer> onHold = new HashMap<>();
		Map<Long, Integer> lotCount = new HashMap<>();
		for (Object[] row : lots.sumRemainingByPartAndStatus()) {
			Long partId = (Long) row[0];
			LotStatus status = (LotStatus) row[1];
			int sum = ((Number) row[2]).intValue();
			int count = ((Number) row[3]).intValue();
			(status == LotStatus.AVAILABLE ? available : onHold).merge(partId, sum, Integer::sum);
			lotCount.merge(partId, count, Integer::sum);
		}
		return new StockLevels(available, onHold, lotCount);
	}

	/** 승인된 작업 지시들이 앞으로 쓸 부품 수량. excludeWorkOrderId는 계산에서 뺀다(자기 자신 제외용). */
	public Map<Long, Integer> reservedByPart(Long excludeWorkOrderId) {
		List<WorkOrder> open = workOrders.findByStatusIn(WorkOrderStatus.OPEN_STATUSES).stream()
				.filter(w -> !Objects.equals(w.getId(), excludeWorkOrderId))
				.toList();
		if (open.isEmpty()) {
			return Map.of();
		}
		Map<Long, Long> builtByWo = units.findByWorkOrderIds(open.stream().map(WorkOrder::getId).toList()).stream()
				.filter(u -> u.getStatus() != UnitStatus.SCRAPPED)
				.collect(Collectors.groupingBy(u -> u.getWorkOrder().getId(), Collectors.counting()));
		Map<Long, List<BomItem>> bomByProduct = bomByProduct();

		Map<Long, Integer> reserved = new HashMap<>();
		for (WorkOrder wo : open) {
			int remaining = Math.max(0, wo.getQuantity() - builtByWo.getOrDefault(wo.getId(), 0L).intValue());
			for (BomItem b : bomByProduct.getOrDefault(wo.getProduct().getId(), List.of())) {
				reserved.merge(b.getPart().getId(), remaining * b.getQuantity(), Integer::sum);
			}
		}
		return reserved;
	}

	/** 제품 quantity대를 새로 만들 때 자재가 충분한지 본다. */
	public CheckResult check(Long productId, int quantity, Long excludeWorkOrderId) {
		List<BomItem> bom = bomItems.findByProductId(productId);
		StockLevels levels = stockLevels();
		Map<Long, Integer> reserved = reservedByPart(excludeWorkOrderId);
		List<MaterialLine> lines = bom.stream().map(b -> {
			Part p = b.getPart();
			int required = b.getQuantity() * quantity;
			int available = levels.available().getOrDefault(p.getId(), 0);
			int reservedByOthers = reserved.getOrDefault(p.getId(), 0);
			int free = available - reservedByOthers;
			int shortage = Math.max(0, required - Math.max(free, 0));
			return new MaterialLine(p.getId(), p.getCode(), p.getName(), p.getUnit(), b.getQuantity(), required,
					available, reservedByOthers, free, shortage);
		}).toList();
		boolean ok = !lines.isEmpty() && lines.stream().allMatch(l -> l.shortage() == 0);
		return new CheckResult(ok, quantity, lines);
	}

	public int remainingToBuild(WorkOrder wo, List<Unit> unitsOfWo) {
		long built = unitsOfWo.stream().filter(u -> u.getStatus() != UnitStatus.SCRAPPED).count();
		return (int) Math.max(0, wo.getQuantity() - built);
	}

	private Map<Long, List<BomItem>> bomByProduct() {
		return bomItems.findAllWithParts().stream().collect(Collectors.groupingBy(b -> b.getProduct().getId()));
	}
}
