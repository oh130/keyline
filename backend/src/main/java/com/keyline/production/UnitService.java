package com.keyline.production;

import java.util.Collection;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.common.audit.AuditService;
import com.keyline.production.ProductionDtos.InspectionRequest;
import com.keyline.production.ProductionDtos.UnitDto;

@Service
@Transactional(readOnly = true)
public class UnitService {

	private final UnitRepository units;
	private final InspectionRepository inspections;
	private final WorkOrderService workOrderService;
	private final AuditService audit;
	private final TimeProvider time;

	public UnitService(UnitRepository units, InspectionRepository inspections, WorkOrderService workOrderService,
			AuditService audit, TimeProvider time) {
		this.units = units;
		this.inspections = inspections;
		this.workOrderService = workOrderService;
		this.audit = audit;
		this.time = time;
	}

	/** 작업대 화면용 대기열: 검사 대기, 포장 대기, 불합격 처리 대기 등 */
	public List<UnitDto> queue(Collection<UnitStatus> statuses) {
		return workOrderService.toUnitDtos(units.findByStatusIn(statuses));
	}

	public UnitDto get(String serialNo) {
		Unit unit = find(serialNo);
		List<Inspection> history = inspections.findByUnitId(unit.getId());
		return UnitDto.of(unit, history.isEmpty() ? null : history.get(history.size() - 1));
	}

	/**
	 * 검사 결과 입력. 불합격이면 불량 유형 코드가 필수다.
	 * (자유 텍스트만 받으면 "같은 불량이 반복되는지" 집계할 수 없어서)
	 */
	@Transactional
	public UnitDto inspect(String serialNo, InspectionRequest r) {
		Unit unit = lock(serialNo);
		if (unit.getStatus() != UnitStatus.ASSEMBLED) {
			throw ApiException.conflict("INVALID_STATUS", "검사 대기(조립 완료) 상태인 유닛만 검사할 수 있습니다. 현재: " + unit.getStatus());
		}
		boolean passed = r.passed();
		if (!passed && r.defectType() == null) {
			throw ApiException.badRequest("DEFECT_REQUIRED", "불합격이면 불량 유형을 선택하세요.");
		}
		Inspection inspection = inspections.save(new Inspection(unit, passed, passed ? null : r.defectType(),
				blankToNull(r.note()), AuditService.currentUsername(), time.now()));
		unit.moveTo(passed ? UnitStatus.PASSED : UnitStatus.FAILED);
		audit.record(passed ? "INSPECT_PASS" : "INSPECT_FAIL", "UNIT", serialNo,
				passed ? null : r.defectType() + (r.note() == null ? "" : " / " + r.note()));
		return UnitDto.of(unit, inspection);
	}

	/** 재작업: 불합격 유닛을 고쳐서 다시 검사 대기로 보낸다. */
	@Transactional
	public UnitDto rework(String serialNo, String note) {
		Unit unit = lock(serialNo);
		if (unit.getStatus() != UnitStatus.FAILED) {
			throw ApiException.conflict("INVALID_STATUS", "불합격 상태인 유닛만 재작업할 수 있습니다.");
		}
		unit.moveTo(UnitStatus.ASSEMBLED);
		audit.record("UNIT_REWORK", "UNIT", serialNo, blankToNull(note));
		return get(serialNo);
	}

	/** 폐기: 투입된 부품은 돌려받지 않는다(이미 납땜됨). 작업 지시는 그만큼 더 조립해야 한다. */
	@Transactional
	public UnitDto scrap(String serialNo, String note) {
		Unit unit = lock(serialNo);
		if (unit.getStatus() != UnitStatus.FAILED) {
			throw ApiException.conflict("INVALID_STATUS", "불합격 상태인 유닛만 폐기할 수 있습니다.");
		}
		unit.markScrapped(time.now());
		audit.record("UNIT_SCRAP", "UNIT", serialNo, blankToNull(note));
		return get(serialNo);
	}

	@Transactional
	public UnitDto pack(String serialNo) {
		Unit unit = lock(serialNo);
		if (unit.getStatus() != UnitStatus.PASSED) {
			throw ApiException.conflict("INVALID_STATUS", "검사 합격한 유닛만 포장할 수 있습니다. 현재: " + unit.getStatus());
		}
		unit.markPacked(AuditService.currentUsername(), time.now());
		audit.record("UNIT_PACK", "UNIT", serialNo, null);
		workOrderService.syncAfterPack(unit.getWorkOrder());
		return get(serialNo);
	}

	private Unit find(String serialNo) {
		return units.findBySerialNo(serialNo.trim().toUpperCase())
				.orElseThrow(() -> ApiException.notFound("시리얼 " + serialNo));
	}

	/** 같은 유닛에 검사/포장이 동시에 들어오는 경우를 막기 위해 행 락 후 다시 읽는다. */
	private Unit lock(String serialNo) {
		String s = serialNo.trim().toUpperCase();
		units.findBySerialNoForUpdate(s).orElseThrow(() -> ApiException.notFound("시리얼 " + serialNo));
		return find(s);
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.trim();
	}
}
