package com.keyline.seed;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.dashboard.DashboardService;
import com.keyline.dashboard.OeeService;
import com.keyline.equipment.EquipmentStatus;
import com.keyline.inventory.Lot;
import com.keyline.masterdata.RoutingStep;
import com.keyline.masterdata.RoutingStepRepository;
import com.keyline.masterdata.StepType;
import com.keyline.production.OperationRecord;
import com.keyline.production.OperationRecordRepository;
import com.keyline.production.UnitStatus;
import com.keyline.trace.TraceService;
import com.keyline.inventory.LotRepository;
import com.keyline.inventory.StockMovementRepository;
import com.keyline.masterdata.BomItem;
import com.keyline.masterdata.BomItemRepository;
import com.keyline.order.OrderStatus;
import com.keyline.order.SalesOrderRepository;
import com.keyline.production.Unit;
import com.keyline.production.UnitMaterial;
import com.keyline.production.UnitMaterialRepository;
import com.keyline.production.UnitRepository;

/**
 * 샘플 데이터는 실제 서비스 로직으로 만들어지므로, 그 결과가 시스템 규칙(불변식)을 지키는지 검증한다.
 * 조교가 처음 접속했을 때 보는 데이터가 깨져 있으면 안 되기 때문이다.
 */
@SpringBootTest(properties = {"keyline.seed.enabled=true",
		"spring.datasource.url=jdbc:h2:mem:seed;DB_CLOSE_DELAY=-1"})
@Transactional
class SeedDataIntegrityTest {

	@Autowired
	LotRepository lots;
	@Autowired
	StockMovementRepository movements;
	@Autowired
	UnitRepository units;
	@Autowired
	UnitMaterialRepository unitMaterials;
	@Autowired
	BomItemRepository bomItems;
	@Autowired
	SalesOrderRepository orders;
	@Autowired
	DashboardService dashboard;
	@Autowired
	TraceService trace;
	@Autowired
	RoutingStepRepository routingSteps;
	@Autowired
	OperationRecordRepository operations;
	@Autowired
	OeeService oee;

	@Test
	void 모든_로트의_잔량은_이동이력_합계와_같고_음수가_아니다() {
		List<Lot> all = lots.findAllWithPart();
		assertThat(all).isNotEmpty();
		for (Lot lot : all) {
			assertThat(lot.getRemainingQty()).as(lot.getLotNo()).isGreaterThanOrEqualTo(0);
			assertThat(movements.sumQuantityByLotId(lot.getId())).as(lot.getLotNo())
					.isEqualTo(lot.getRemainingQty());
		}
	}

	@Test
	void 모든_유닛에는_BOM과_같은_수량의_부품이_로트로_기록되어_있다() {
		Map<Long, Map<Long, Integer>> bomByProduct = bomItems.findAllWithParts().stream()
				.collect(Collectors.groupingBy(b -> b.getProduct().getId(),
						Collectors.toMap(b -> b.getPart().getId(), BomItem::getQuantity)));
		List<Unit> all = units.findAllWithRefs();
		assertThat(all).isNotEmpty();
		for (Unit u : all) {
			Map<Long, Integer> used = unitMaterials.findByUnitId(u.getId()).stream()
					.collect(Collectors.groupingBy(m -> m.getPart().getId(),
							Collectors.summingInt(UnitMaterial::getQuantity)));
			assertThat(used).as(u.getSerialNo()).isEqualTo(bomByProduct.get(u.getProduct().getId()));
		}
	}

	@Test
	void 시연_시나리오용_주문_상태가_모두_준비되어_있다() {
		Map<OrderStatus, Long> counts = orders.findAll().stream()
				.collect(Collectors.groupingBy(o -> o.getStatus(), Collectors.counting()));
		assertThat(counts).containsKeys(OrderStatus.RECEIVED, OrderStatus.IN_PRODUCTION, OrderStatus.READY,
				OrderStatus.SHIPPED, OrderStatus.CANCELLED);
	}

	@Test
	void 의심_로트_1위는_심어둔_불량_스위치_로트이고_같은_유닛에_딸려간_전용부품_로트는_오탐하지_않는다() {
		List<DashboardService.LotQuality> suspects = dashboard.quality(30).suspectLots();
		assertThat(suspects).isNotEmpty();
		assertThat(suspects.get(0).supplier()).isEqualTo("에이스부품");
		assertThat(suspects.get(0).partCode()).isEqualTo("SW-RED");
		// 매크로패드 전용 PCB 로트는 모든 매크로패드에 들어가 비교군이 없으므로 판단 보류(목록 제외)
		assertThat(suspects).noneMatch(l -> l.partCode().equals("PCB-MP9"));
	}

	@Test
	void 불량_로트가_들어간_제품_일부는_이미_출하되어_리콜_대상_고객이_있다() {
		Lot bad = lots.findAllWithPart().stream().filter(l -> "에이스부품".equals(l.getSupplier())).findFirst().orElseThrow();
		assertThat(trace.traceLot(bad.getLotNo()).shippedCustomers()).isNotEmpty();
	}

	@Test
	void 모든_유닛의_공정_실적은_라우팅_순서를_따른다() {
		Map<Long, List<RoutingStep>> routing = routingSteps.findAllWithRefs().stream()
				.collect(Collectors.groupingBy(r -> r.getProduct().getId()));
		for (Unit u : units.findAllWithRefs()) {
			List<RoutingStep> steps = routing.get(u.getProduct().getId());
			List<OperationRecord> records = operations.findByUnitId(u.getId());
			// 첫 실적은 조립, 순번은 앞으로만 간다 (재검사로 같은 순번이 반복될 수는 있다)
			assertThat(records.get(0).getStepType()).as(u.getSerialNo()).isEqualTo(StepType.ASSEMBLY);
			for (int i = 1; i < records.size(); i++) {
				assertThat(records.get(i).getSeq()).as(u.getSerialNo())
						.isGreaterThanOrEqualTo(records.get(i - 1).getSeq());
			}
			// 라우팅의 모든 공정이 실적에 빠짐없이 들어 있다 (지금 공정 직전까지)
			List<Integer> doneSeqs = records.stream().filter(OperationRecord::isOk).map(OperationRecord::getSeq)
					.distinct().toList();
			boolean finished = u.getStatus() == UnitStatus.PACKED || u.getStatus() == UnitStatus.SHIPPED;
			List<Integer> expected = steps.stream().map(RoutingStep::getSeq)
					.filter(s -> finished || s < u.getCurrentSeq()).toList();
			assertThat(doneSeqs).as(u.getSerialNo()).isEqualTo(expected);
		}
	}

	@Test
	void 설비_OEE가_계산되고_외관_검사대는_정지_상태다() {
		OeeService.OeeReport report = oee.report(14);
		assertThat(report.equipment()).hasSize(6);
		assertThat(report.averageOee()).isNotNull();
		assertThat(report.equipment()).filteredOn(e -> e.code().equals("QC-01")).singleElement()
				.satisfies(e -> assertThat(e.status()).isEqualTo(EquipmentStatus.DOWN));
		// 비율은 0~100 사이, 시간 분해의 합은 계획 시간과 같다
		for (OeeService.EquipmentOee e : report.equipment()) {
			if (e.oee() != null) {
				assertThat(e.oee()).as(e.code()).isBetween(0.0, 100.0);
				OeeService.TimeBreakdown t = e.time();
				assertThat(t.downMinutes() + t.speedLossMinutes() + t.qualityLossMinutes()
						+ t.fullyProductiveMinutes()).as(e.code()).isBetween(t.plannedMinutes() - 3, t.plannedMinutes());
			}
		}
	}
}
