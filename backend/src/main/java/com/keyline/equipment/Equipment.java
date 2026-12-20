package com.keyline.equipment;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 설비(작업장). 조립대, 검사기, 포장대처럼 공정이 실제로 이루어지는 자리.
 * 라우팅의 각 공정은 어느 설비에서 하는지 정해 두고, 설비가 멈추면 그 공정은 진행할 수 없다.
 */
@Entity
@Table(name = "equipment")
public class Equipment {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 20)
	private String code;

	@Column(nullable = false, length = 50)
	private String name;

	@Column(length = 100)
	private String description;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private EquipmentStatus status = EquipmentStatus.RUNNING;

	@Column(nullable = false)
	private boolean active = true;

	@Column(nullable = false)
	private LocalDateTime createdAt;

	protected Equipment() {
	}

	public Equipment(String code, String name, String description, LocalDateTime createdAt) {
		this.code = code;
		this.name = name;
		this.description = description;
		this.createdAt = createdAt;
	}

	public void update(String name, String description, boolean active) {
		this.name = name;
		this.description = description;
		this.active = active;
	}

	void changeStatus(EquipmentStatus status) {
		this.status = status;
	}

	public boolean isDown() {
		return status == EquipmentStatus.DOWN;
	}

	public Long getId() {
		return id;
	}

	public String getCode() {
		return code;
	}

	public String getName() {
		return name;
	}

	public String getDescription() {
		return description;
	}

	public EquipmentStatus getStatus() {
		return status;
	}

	public boolean isActive() {
		return active;
	}

	public LocalDateTime getCreatedAt() {
		return createdAt;
	}
}
