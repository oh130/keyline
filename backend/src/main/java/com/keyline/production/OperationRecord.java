package com.keyline.production;

import java.time.LocalDateTime;

import com.keyline.equipment.Equipment;
import com.keyline.masterdata.StepType;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * 공정 실적: "어느 유닛이, 어느 공정을, 어느 설비에서, 누가, 언제 끝냈는가" 한 줄.
 * MES의 기본 기록이다. 추적 화면의 공정 이력과 OEE(설비별 생산 수량)가 모두 이 표에서 나온다.
 *
 * 공정 이름·종류·표준 시간은 라우팅에서 복사해 둔다(스냅샷).
 * 나중에 라우팅을 고쳐도 과거 실적이 바뀌면 안 되기 때문이다.
 */
@Entity
@Table(name = "operation_record", indexes = {@Index(columnList = "unit_id"), @Index(columnList = "completedAt"),
		@Index(columnList = "equipment_id")})
public class OperationRecord {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "unit_id")
	private Unit unit;

	@Column(nullable = false)
	private int seq;

	@Column(nullable = false, length = 40)
	private String stepName;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private StepType stepType;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "equipment_id")
	private Equipment equipment;

	@Column(nullable = false)
	private int standardSeconds;

	/** 검사 불합격이면 false. 그 외 공정은 항상 true */
	@Column(nullable = false)
	private boolean ok;

	@Column(nullable = false, length = 30)
	private String operator;

	@Column(nullable = false)
	private LocalDateTime completedAt;

	protected OperationRecord() {
	}

	public OperationRecord(Unit unit, int seq, String stepName, StepType stepType, Equipment equipment,
			int standardSeconds, boolean ok, String operator, LocalDateTime completedAt) {
		this.unit = unit;
		this.seq = seq;
		this.stepName = stepName;
		this.stepType = stepType;
		this.equipment = equipment;
		this.standardSeconds = standardSeconds;
		this.ok = ok;
		this.operator = operator;
		this.completedAt = completedAt;
	}

	public Long getId() {
		return id;
	}

	public Unit getUnit() {
		return unit;
	}

	public int getSeq() {
		return seq;
	}

	public String getStepName() {
		return stepName;
	}

	public StepType getStepType() {
		return stepType;
	}

	public Equipment getEquipment() {
		return equipment;
	}

	public int getStandardSeconds() {
		return standardSeconds;
	}

	public boolean isOk() {
		return ok;
	}

	public String getOperator() {
		return operator;
	}

	public LocalDateTime getCompletedAt() {
		return completedAt;
	}
}
