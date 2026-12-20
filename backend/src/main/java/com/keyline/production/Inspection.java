package com.keyline.production;

import java.time.LocalDateTime;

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

/** 검사 기록. 재작업 후 재검사하면 한 유닛에 여러 건이 쌓인다. */
@Entity
@Table(name = "inspection", indexes = {@Index(columnList = "unit_id"), @Index(columnList = "inspectedAt")})
public class Inspection {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "unit_id")
	private Unit unit;

	@Column(nullable = false)
	private boolean passed;

	@Enumerated(EnumType.STRING)
	@Column(length = 20)
	private DefectType defectType;

	@Column(length = 300)
	private String note;

	@Column(nullable = false, length = 30)
	private String inspector;

	@Column(nullable = false)
	private LocalDateTime inspectedAt;

	/** 어느 검사 공정에서 나온 결과인지 (라우팅에 검사가 여러 개일 수 있다) */
	@Column(length = 40)
	private String stepName;

	protected Inspection() {
	}

	public Inspection(Unit unit, String stepName, boolean passed, DefectType defectType, String note,
			String inspector, LocalDateTime inspectedAt) {
		this.unit = unit;
		this.stepName = stepName;
		this.passed = passed;
		this.defectType = defectType;
		this.note = note;
		this.inspector = inspector;
		this.inspectedAt = inspectedAt;
	}

	public String getStepName() {
		return stepName;
	}

	public Long getId() {
		return id;
	}

	public Unit getUnit() {
		return unit;
	}

	public boolean isPassed() {
		return passed;
	}

	public DefectType getDefectType() {
		return defectType;
	}

	public String getNote() {
		return note;
	}

	public String getInspector() {
		return inspector;
	}

	public LocalDateTime getInspectedAt() {
		return inspectedAt;
	}
}
