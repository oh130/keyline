package com.keyline.production;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.common.audit.AuditService;
import com.keyline.equipment.EquipmentService;
import com.keyline.masterdata.RoutingStep;
import com.keyline.masterdata.StepType;
import com.keyline.production.ProductionDtos.InspectionRequest;
import com.keyline.production.ProductionDtos.UnitDto;

/**
 * 유닛(시리얼) 단위 공정 진행.
 *
 * 유닛은 라우팅 순서대로만 움직인다. 어떤 요청이 들어오든 먼저 "이 유닛이 지금 있는 공정"을 라우팅에서 찾고,
 * 그 공정의 종류가 요청과 맞는지(검사 공정에 포장 요청이 오면 거절), 그 공정의 설비가 가동 중인지 확인한 뒤 처리한다.
 * 처리할 때마다 공정 실적(OperationRecord)을 한 줄씩 남긴다.
 */
@Service
@Transactional(readOnly = true)
public class UnitService {

	private final UnitRepository units;
	private final InspectionRepository inspections;
	private final OperationRecordRepository operations;
	private final WorkOrderService workOrderService;
	private final EquipmentService equipment;
	private final AuditService audit;
	private final TimeProvider time;

	public UnitService(UnitRepository units, InspectionRepository inspections, OperationRecordRepository operations,
			WorkOrderService workOrderService, EquipmentService equipment, AuditService audit, TimeProvider time) {
		this.units = units;
		this.inspections = inspections;
		this.operations = operations;
		this.workOrderService = workOrderService;
		this.equipment = equipment;
		this.audit = audit;
		this.time = time;
	}

	/** 작업대 화면용 대기열 */
	public List<UnitDto> queue(Collection<UnitStatus> statuses) {
		return workOrderService.toUnitDtos(units.findByStatusIn(statuses));
	}

	public UnitDto get(String serialNo) {
		return workOrderService.toUnitDto(find(serialNo));
	}

	/** 일반 공정(펌웨어 기록 등) 완료 */
	@Transactional
	public UnitDto process(String serialNo) {
		Step s = begin(serialNo, StepType.PROCESS);
		record(s, true);
		advance(s);
		audit.record("UNIT_PROCESS", "UNIT", s.unit.getSerialNo(), s.step.getName());
		return get(serialNo);
	}

	/**
	 * 검사 공정 결과 입력. 불합격이면 불량 유형 코드가 필수다.
	 * (자유 텍스트만 받으면 "같은 불량이 반복되는지" 집계할 수 없어서)
	 * 합격하면 다음 공정으로, 불합격하면 그 검사 공정에 멈춘 채 FAILED가 된다.
	 */
	@Transactional
	public UnitDto inspect(String serialNo, InspectionRequest r) {
		Step s = begin(serialNo, StepType.INSPECTION);
		boolean passed = r.passed();
		if (!passed && r.defectType() == null) {
			throw ApiException.badRequest("DEFECT_REQUIRED", "불합격이면 불량 유형을 선택하세요.");
		}
		inspections.save(new Inspection(s.unit, s.step.getName(), passed, passed ? null : r.defectType(),
				blankToNull(r.note()), AuditService.currentUsername(), s.now));
		record(s, passed);
		if (passed) {
			advance(s);
		} else {
			s.unit.moveTo(UnitStatus.FAILED);
		}
		audit.record(passed ? "INSPECT_PASS" : "INSPECT_FAIL", "UNIT", s.unit.getSerialNo(),
				s.step.getName() + (passed ? "" : " / " + r.defectType() + (r.note() == null ? "" : " / " + r.note())));
		return get(serialNo);
	}

	/** 포장 공정(마지막) 완료 → 출하 가능한 완제품 */
	@Transactional
	public UnitDto pack(String serialNo) {
		Step s = begin(serialNo, StepType.PACKING);
		record(s, true);
		s.unit.markPacked(AuditService.currentUsername(), s.now);
		audit.record("UNIT_PACK", "UNIT", s.unit.getSerialNo(), null);
		workOrderService.syncAfterPack(s.unit.getWorkOrder());
		return get(serialNo);
	}

	/** 재작업: 불합격 유닛을 고쳐서, 불합격 난 그 검사 공정부터 다시 받게 한다. */
	@Transactional
	public UnitDto rework(String serialNo, String note) {
		Unit unit = lock(serialNo);
		if (unit.getStatus() != UnitStatus.FAILED) {
			throw ApiException.conflict("INVALID_STATUS", "불합격 상태인 유닛만 재작업할 수 있습니다.");
		}
		unit.moveTo(UnitStatus.IN_PROCESS);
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

	// ---------------- 내부 ----------------

	private record Step(Unit unit, Routing routing, RoutingStep step, LocalDateTime now) {
	}

	/**
	 * 공정 처리의 공통 앞부분.
	 * 1. 유닛 행 락 (같은 유닛에 두 사람이 동시에 버튼을 눌러도 한 번만 처리)
	 * 2. 공정 진행 중인 유닛인지
	 * 3. 지금 공정이 요청한 종류인지 (예: 검사 차례인데 포장을 누르면 거절)
	 * 4. 그 공정의 설비가 가동 중인지
	 */
	private Step begin(String serialNo, StepType expected) {
		Unit unit = lock(serialNo);
		if (unit.getStatus() != UnitStatus.IN_PROCESS) {
			throw ApiException.conflict("INVALID_STATUS", "공정 진행 중인 유닛이 아닙니다. 현재: " + unit.getStatus());
		}
		Routing routing = workOrderService.routing(unit.getProduct().getId());
		RoutingStep step = routing.at(unit.getCurrentSeq());
		if (step.getType() != expected) {
			throw ApiException.conflict("WRONG_STEP",
					"지금은 '" + step.getName() + "' 공정 차례입니다. (" + step.getType() + ")");
		}
		equipment.ensureRunning(step.getEquipment());
		return new Step(unit, routing, step, time.now());
	}

	private void record(Step s, boolean ok) {
		operations.save(new OperationRecord(s.unit, s.step.getSeq(), s.step.getName(), s.step.getType(),
				s.step.getEquipment(), s.step.getStandardSeconds(), ok, AuditService.currentUsername(), s.now));
	}

	private static void advance(Step s) {
		RoutingStep next = s.routing.after(s.step.getSeq());
		// 포장이 항상 마지막이므로 포장 외 공정 뒤에는 반드시 다음 공정이 있다
		s.unit.advanceTo(next.getSeq());
	}

	private Unit find(String serialNo) {
		return units.findBySerialNo(serialNo.trim().toUpperCase())
				.orElseThrow(() -> ApiException.notFound("시리얼 " + serialNo));
	}

	/** 행 락 후 연관 엔티티까지 다시 읽는다. */
	private Unit lock(String serialNo) {
		String s = serialNo.trim().toUpperCase();
		units.findBySerialNoForUpdate(s).orElseThrow(() -> ApiException.notFound("시리얼 " + serialNo));
		return find(s);
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.trim();
	}
}
