package com.keyline.trace;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.ApiException;
import com.keyline.inventory.InventoryController.LotDto;
import com.keyline.inventory.Lot;
import com.keyline.inventory.LotRepository;
import com.keyline.inventory.LotStatus;
import com.keyline.masterdata.PartCategory;
import com.keyline.order.SalesOrder;
import com.keyline.production.DefectType;
import com.keyline.production.Inspection;
import com.keyline.production.InspectionRepository;
import com.keyline.production.OperationRecordRepository;
import com.keyline.production.ProductionDtos.InspectionDto;
import com.keyline.production.ProductionDtos.OperationDto;
import com.keyline.production.ProductionDtos.UnitDto;
import com.keyline.production.Unit;
import com.keyline.production.UnitMaterial;
import com.keyline.production.UnitMaterialRepository;
import com.keyline.production.UnitRepository;
import com.keyline.production.UnitStatus;
import com.keyline.production.WorkOrder;
import com.keyline.production.WorkOrderService;

/**
 * 양방향 추적.
 * - 정방향: 시리얼 → 사용된 부품 로트 (고객 클레임이 들어왔을 때 "이 제품에 뭐가 들어갔나")
 * - 역방향: 로트 → 영향받은 완제품 (불량 부품 로트가 발견됐을 때 "어느 제품을 회수해야 하나")
 * 둘 다 조립 시점에 기록한 UnitMaterial 한 테이블로 답한다.
 */
@Service
@Transactional(readOnly = true)
public class TraceService {

	private final UnitRepository units;
	private final LotRepository lots;
	private final UnitMaterialRepository unitMaterials;
	private final InspectionRepository inspections;
	private final WorkOrderService workOrderService;
	private final OperationRecordRepository operations;

	public TraceService(UnitRepository units, LotRepository lots, UnitMaterialRepository unitMaterials,
			InspectionRepository inspections, WorkOrderService workOrderService,
			OperationRecordRepository operations) {
		this.operations = operations;
		this.units = units;
		this.lots = lots;
		this.unitMaterials = unitMaterials;
		this.inspections = inspections;
		this.workOrderService = workOrderService;
	}

	public record MaterialTrace(Long partId, String partCode, String partName, PartCategory category, Long lotId,
			String lotNo, String supplier, LocalDateTime receivedAt, int quantity, LotStatus lotStatus,
			String holdReason) {
	}

	public record OrderRef(Long id, String orderNo, String customerName, LocalDateTime shippedAt,
			String trackingNo) {
		static OrderRef of(SalesOrder o) {
			return o == null ? null
					: new OrderRef(o.getId(), o.getOrderNo(), o.getCustomerName(), o.getShippedAt(), o.getTrackingNo());
		}
	}

	public record UnitTrace(UnitDto unit, OrderRef order, List<MaterialTrace> materials,
			List<InspectionDto> inspections, List<OperationDto> operations) {
	}

	public record AffectedUnit(Long unitId, String serialNo, UnitStatus status, String productCode,
			String productName, Long workOrderId, String woNo, OrderRef order, int quantity,
			LocalDateTime assembledAt, LocalDateTime shippedAt, DefectType lastDefect) {
	}

	public record LotTrace(LotDto lot, int consumedQty, List<AffectedUnit> units, Map<UnitStatus, Long> statusCounts,
			List<String> shippedCustomers, Map<DefectType, Long> defects) {
	}

	public record SearchHit(String type, String key, String label) {
	}

	public UnitTrace traceUnit(String serialNo) {
		Unit unit = units.findBySerialNo(serialNo.trim().toUpperCase())
				.orElseThrow(() -> ApiException.notFound("시리얼 " + serialNo));
		List<Inspection> history = inspections.findByUnitId(unit.getId());
		List<MaterialTrace> materials = unitMaterials.findByUnitId(unit.getId()).stream().map(m -> {
			Lot l = m.getLot();
			return new MaterialTrace(m.getPart().getId(), m.getPart().getCode(), m.getPart().getName(),
					m.getPart().getCategory(), l.getId(), l.getLotNo(), l.getSupplier(), l.getReceivedAt(),
					m.getQuantity(), l.getStatus(), l.getHoldReason());
		}).toList();
		return new UnitTrace(workOrderService.toUnitDto(unit), OrderRef.of(unit.getWorkOrder().getSalesOrder()),
				materials, history.stream().map(InspectionDto::of).toList(),
				operations.findByUnitId(unit.getId()).stream().map(OperationDto::of).toList());
	}

	public LotTrace traceLot(String lotNo) {
		Lot lot = lots.findByLotNo(lotNo.trim().toUpperCase())
				.orElseThrow(() -> ApiException.notFound("로트 " + lotNo));
		List<UnitMaterial> usages = unitMaterials.findByLotId(lot.getId());
		Map<Long, Inspection> last = workOrderService.lastInspections();

		// 한 유닛이 같은 로트를 여러 줄로 쓸 수 있으니 유닛 단위로 묶는다
		Map<Long, List<UnitMaterial>> byUnit = usages.stream()
				.collect(Collectors.groupingBy(m -> m.getUnit().getId(), LinkedHashMap::new, Collectors.toList()));
		List<AffectedUnit> affected = new ArrayList<>();
		for (List<UnitMaterial> group : byUnit.values()) {
			Unit u = group.get(0).getUnit();
			WorkOrder w = u.getWorkOrder();
			Inspection li = last.get(u.getId());
			affected.add(new AffectedUnit(u.getId(), u.getSerialNo(), u.getStatus(), u.getProduct().getCode(),
					u.getProduct().getName(), w.getId(), w.getWoNo(), OrderRef.of(w.getSalesOrder()),
					group.stream().mapToInt(UnitMaterial::getQuantity).sum(), u.getAssembledAt(), u.getShippedAt(),
					li != null && !li.isPassed() ? li.getDefectType() : null));
		}
		Map<UnitStatus, Long> statusCounts = new EnumMap<>(UnitStatus.class);
		affected.forEach(a -> statusCounts.merge(a.status(), 1L, Long::sum));

		List<String> shippedCustomers = affected.stream()
				.filter(a -> a.status() == UnitStatus.SHIPPED && a.order() != null)
				.map(a -> a.order().customerName()).distinct().sorted().toList();

		// 이 로트가 들어간 유닛들의 검사 이력 중 불합격 사유 집계 (재검사 전 불합격 포함)
		Map<DefectType, Long> defects = new EnumMap<>(DefectType.class);
		for (Long unitId : byUnit.keySet()) {
			for (Inspection i : inspections.findByUnitId(unitId)) {
				if (!i.isPassed() && i.getDefectType() != null) {
					defects.merge(i.getDefectType(), 1L, Long::sum);
				}
			}
		}
		int consumed = usages.stream().mapToInt(UnitMaterial::getQuantity).sum();
		return new LotTrace(LotDto.of(lot), consumed, affected, statusCounts, shippedCustomers, defects);
	}

	/** 검색창 자동완성: 시리얼과 로트 번호를 함께 찾는다. */
	public List<SearchHit> search(String q) {
		String key = q == null ? "" : q.trim().toUpperCase(Locale.ROOT);
		if (key.length() < 2) {
			return List.of();
		}
		List<SearchHit> hits = new ArrayList<>();
		units.findAllWithRefs().stream()
				.filter(u -> u.getSerialNo().contains(key))
				.limit(8)
				.forEach(u -> hits.add(new SearchHit("UNIT", u.getSerialNo(), u.getProduct().getName())));
		lots.findAllWithPart().stream()
				.filter(l -> l.getLotNo().contains(key) || l.getPart().getCode().contains(key))
				.limit(8)
				.forEach(l -> hits.add(new SearchHit("LOT", l.getLotNo(), l.getPart().getName())));
		return hits;
	}
}
