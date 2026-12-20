package com.keyline.equipment;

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

/** 비가동 기록 1건. 설비를 멈출 때 생기고, 다시 가동할 때 endedAt이 채워진다. */
@Entity
@Table(name = "downtime", indexes = {@Index(columnList = "equipment_id"), @Index(columnList = "startedAt")})
public class Downtime {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "equipment_id")
	private Equipment equipment;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private DowntimeReason reason;

	@Column(length = 200)
	private String note;

	@Column(nullable = false)
	private LocalDateTime startedAt;

	private LocalDateTime endedAt;

	@Column(nullable = false, length = 30)
	private String reportedBy;

	@Column(length = 30)
	private String resolvedBy;

	protected Downtime() {
	}

	public Downtime(Equipment equipment, DowntimeReason reason, String note, LocalDateTime startedAt,
			String reportedBy) {
		this.equipment = equipment;
		this.reason = reason;
		this.note = note;
		this.startedAt = startedAt;
		this.reportedBy = reportedBy;
	}

	void close(LocalDateTime at, String by) {
		this.endedAt = at;
		this.resolvedBy = by;
	}

	public Long getId() {
		return id;
	}

	public Equipment getEquipment() {
		return equipment;
	}

	public DowntimeReason getReason() {
		return reason;
	}

	public String getNote() {
		return note;
	}

	public LocalDateTime getStartedAt() {
		return startedAt;
	}

	public LocalDateTime getEndedAt() {
		return endedAt;
	}

	public String getReportedBy() {
		return reportedBy;
	}

	public String getResolvedBy() {
		return resolvedBy;
	}
}
