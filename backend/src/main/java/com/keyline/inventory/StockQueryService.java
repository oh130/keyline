package com.keyline.inventory;

import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.masterdata.PartCategory;
import com.keyline.masterdata.PartRepository;
import com.keyline.production.MaterialPlanner;
import com.keyline.production.MaterialPlanner.StockLevels;

/** 부품별 재고 현황(보유/가용/격리/예약/여유)을 계산한다. 재고 화면과 대시보드가 같이 쓴다. */
@Service
@Transactional(readOnly = true)
public class StockQueryService {

	private final PartRepository parts;
	private final MaterialPlanner planner;

	public StockQueryService(PartRepository parts, MaterialPlanner planner) {
		this.parts = parts;
		this.planner = planner;
	}

	public enum StockState {
		/** 여유 재고가 안전재고 이상 */
		OK,
		/** 여유 재고가 안전재고 미만: 발주 필요 */
		LOW,
		/** 승인된 작업 지시를 다 만들기에도 모자람 */
		SHORT
	}

	public record StockRow(Long partId, String code, String name, PartCategory category, String unit,
			int safetyStock, int unitCost, int onHand, int available, int onHold, int reserved, int free,
			int lotCount, StockState state, boolean active) {
	}

	public List<StockRow> stock() {
		StockLevels levels = planner.stockLevels();
		Map<Long, Integer> reserved = planner.reservedByPart(null);
		return parts.findAllByOrderByCodeAsc().stream().map(p -> {
			int available = levels.available().getOrDefault(p.getId(), 0);
			int onHold = levels.onHold().getOrDefault(p.getId(), 0);
			int res = reserved.getOrDefault(p.getId(), 0);
			int free = available - res;
			StockState state = free < 0 ? StockState.SHORT
					: free < p.getSafetyStock() ? StockState.LOW : StockState.OK;
			return new StockRow(p.getId(), p.getCode(), p.getName(), p.getCategory(), p.getUnit(),
					p.getSafetyStock(), p.getUnitCost(), available + onHold, available, onHold, res, free,
					levels.lotCount().getOrDefault(p.getId(), 0), state, p.isActive());
		}).toList();
	}
}
