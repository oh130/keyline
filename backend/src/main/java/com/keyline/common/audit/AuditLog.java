package com.keyline.common.audit;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

/** 누가 언제 무엇을 바꿨는지 남기는 감사 로그. 수정·삭제하지 않고 추가만 한다. */
@Entity
@Table(name = "audit_log", indexes = @Index(columnList = "createdAt"))
public class AuditLog {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private LocalDateTime createdAt;

	@Column(nullable = false, length = 50)
	private String username;

	@Column(nullable = false, length = 50)
	private String action;

	@Column(length = 50)
	private String targetType;

	@Column(length = 80)
	private String targetRef;

	@Column(length = 500)
	private String detail;

	protected AuditLog() {
	}

	public AuditLog(LocalDateTime createdAt, String username, String action, String targetType, String targetRef,
			String detail) {
		this.createdAt = createdAt;
		this.username = username;
		this.action = action;
		this.targetType = targetType;
		this.targetRef = targetRef;
		this.detail = detail;
	}

	public Long getId() {
		return id;
	}

	public LocalDateTime getCreatedAt() {
		return createdAt;
	}

	public String getUsername() {
		return username;
	}

	public String getAction() {
		return action;
	}

	public String getTargetType() {
		return targetType;
	}

	public String getTargetRef() {
		return targetRef;
	}

	public String getDetail() {
		return detail;
	}
}
