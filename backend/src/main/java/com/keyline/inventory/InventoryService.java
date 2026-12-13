package com.keyline.inventory;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.common.audit.AuditService;
import com.keyline.common.numbering.NumberingService;
import com.keyline.masterdata.Part;
import com.keyline.masterdata.PartRepository;

/**
 * 재고 수량을 바꾸는 모든 경로(입고, 투입, 조정)는 이 서비스를 거친다.
 * 로트 잔량 변경과 이동 이력 기록을 항상 한 트랜잭션에서 같이 해서, 둘이 어긋날 수 없게 한다.
 */
@Service
public class InventoryService {

	private static final DateTimeFormatter LOT_DATE = DateTimeFormatter.ofPattern("yyMMdd");

	private final LotRepository lots;
	private final StockMovementRepository movements;
	private final PartRepository parts;
	private final AuditService audit;
	private final TimeProvider time;
	private final NumberingService numbering;

	public InventoryService(LotRepository lots, StockMovementRepository movements, PartRepository parts,
			AuditService audit, TimeProvider time, NumberingService numbering) {
		this.lots = lots;
		this.movements = movements;
		this.parts = parts;
		this.audit = audit;
		this.time = time;
		this.numbering = numbering;
	}

	/** 투입 결과: 어느 로트에서 몇 개를 썼는지. 완제품 추적(UnitMaterial)에 그대로 저장된다. */
	public record Allocation(Lot lot, int quantity) {
	}

	/** 입고: 새 로트를 만들고 +수량 이력을 남긴다. */
	@Transactional
	public Lot receive(Long partId, int quantity, String supplier, String lotNo, String note) {
		if (quantity <= 0) {
			throw ApiException.badRequest("INVALID_QUANTITY", "입고 수량은 1 이상이어야 합니다.");
		}
		Part part = parts.findById(partId).orElseThrow(() -> ApiException.notFound("부품"));
		if (!part.isActive()) {
			throw ApiException.badRequest("PART_INACTIVE", "사용 중지된 부품은 입고할 수 없습니다.");
		}
		LocalDateTime now = time.now();
		String no = lotNo == null || lotNo.isBlank() ? nextLotNo(part, now) : lotNo.trim().toUpperCase();
		if (lots.findByLotNo(no).isPresent()) {
			throw ApiException.conflict("DUPLICATE_LOT", "이미 있는 로트 번호입니다: " + no);
		}
		String sup = supplier == null || supplier.isBlank() ? part.getDefaultSupplier() : supplier.trim();
		Lot lot = lots.save(new Lot(no, part, sup, now, quantity));
		movements.save(new StockMovement(lot, MovementType.RECEIPT, quantity, "RECEIPT", no, note,
				AuditService.currentUsername(), now));
		audit.record("STOCK_RECEIVE", "LOT", no, part.getCode() + " +" + quantity);
		return lot;
	}

	/** 실사 조정: 로트 잔량을 늘리거나 줄인다. 사유는 필수. */
	@Transactional
	public Lot adjust(Long lotId, int delta, String reason) {
		if (delta == 0) {
			throw ApiException.badRequest("INVALID_QUANTITY", "조정 수량은 0이 될 수 없습니다.");
		}
		if (reason == null || reason.isBlank()) {
			throw ApiException.badRequest("REASON_REQUIRED", "조정 사유를 입력하세요.");
		}
		Lot lot = lots.findById(lotId).orElseThrow(() -> ApiException.notFound("로트"));
		if (lot.getRemainingQty() + delta < 0) {
			throw ApiException.badRequest("NEGATIVE_STOCK",
					"잔량(" + lot.getRemainingQty() + ")보다 많이 줄일 수 없습니다.");
		}
		lot.changeQuantity(delta);
		movements.save(new StockMovement(lot, MovementType.ADJUST, delta, "ADJUSTMENT", lot.getLotNo(),
				reason.trim(), AuditService.currentUsername(), time.now()));
		audit.record("STOCK_ADJUST", "LOT", lot.getLotNo(), (delta > 0 ? "+" : "") + delta + " / " + reason.trim());
		return lot;
	}

	@Transactional
	public Lot hold(Long lotId, String reason) {
		Lot lot = lots.findById(lotId).orElseThrow(() -> ApiException.notFound("로트"));
		if (reason == null || reason.isBlank()) {
			throw ApiException.badRequest("REASON_REQUIRED", "격리 사유를 입력하세요.");
		}
		lot.hold(reason.trim());
		audit.record("LOT_HOLD", "LOT", lot.getLotNo(), reason.trim());
		return lot;
	}

	@Transactional
	public Lot release(Long lotId) {
		Lot lot = lots.findById(lotId).orElseThrow(() -> ApiException.notFound("로트"));
		lot.release();
		audit.record("LOT_RELEASE", "LOT", lot.getLotNo(), null);
		return lot;
	}

	/**
	 * 생산 투입: 부품을 FIFO(먼저 입고된 로트부터)로 필요한 만큼 차감한다.
	 *
	 * 로트 선택을 작업자에게 맡기지 않고 자동 FIFO로 한 이유:
	 * - 작업자가 매번 로트를 고르면 입력 실수가 추적 기록 오류로 바로 이어진다
	 * - 오래된 부품부터 쓰는 것이 공방의 실제 관행이고, 격리(ON_HOLD)된 로트는 자동으로 빠진다
	 *
	 * 반드시 호출한 쪽(조립 완료 처리) 트랜잭션 안에서 실행된다. 부족하면 예외가 나서
	 * 그 조립 처리 전체가 롤백되므로, "일부 부품만 빠지고 제품은 안 만들어진" 상태가 생기지 않는다.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public List<Allocation> consumeFifo(Part part, int quantity, String refType, String refNo) {
		List<Lot> candidates = lots.findFifoCandidatesForUpdate(part.getId());
		int available = candidates.stream().mapToInt(Lot::getRemainingQty).sum();
		if (available < quantity) {
			throw new ApiException(HttpStatus.CONFLICT, "INSUFFICIENT_STOCK",
					part.getName() + " 재고가 부족합니다. (필요 " + quantity + ", 투입 가능 " + available + ")");
		}
		List<Allocation> result = new ArrayList<>();
		int left = quantity;
		LocalDateTime now = time.now();
		String user = AuditService.currentUsername();
		for (Lot lot : candidates) {
			if (left == 0) {
				break;
			}
			int take = Math.min(left, lot.getRemainingQty());
			lot.changeQuantity(-take);
			movements.save(new StockMovement(lot, MovementType.CONSUME, -take, refType, refNo, null, user, now));
			result.add(new Allocation(lot, take));
			left -= take;
		}
		return result;
	}

	private String nextLotNo(Part part, LocalDateTime now) {
		String prefix = "L-" + part.getCode() + "-" + now.toLocalDate().format(LOT_DATE);
		return prefix + "-" + numbering.next(prefix);
	}
}
