package com.keyline.masterdata;

import com.keyline.equipment.Equipment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/**
 * 라우팅(공정 순서) 한 줄.
 * BOM이 "무엇으로 만드는가"라면 라우팅은 "어떤 순서로, 어느 설비에서, 몇 초 걸려 만드는가"다.
 * 표준 시간(standardSeconds)은 OEE 성능(Performance) 계산의 기준이 된다.
 */
@Entity
@Table(name = "routing_step", uniqueConstraints = @UniqueConstraint(columnNames = {"product_id", "seq"}))
public class RoutingStep {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id")
	private Product product;

	/** 10, 20, 30 … 처럼 띄워서 매긴다 (중간에 공정을 끼워 넣기 쉽게: 현업 관례) */
	@Column(nullable = false)
	private int seq;

	@Column(nullable = false, length = 40)
	private String name;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private StepType type;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "equipment_id")
	private Equipment equipment;

	/** 1대를 처리하는 데 걸려야 하는 표준 시간(초) */
	@Column(nullable = false)
	private int standardSeconds;

	protected RoutingStep() {
	}

	public RoutingStep(Product product, int seq, String name, StepType type, Equipment equipment,
			int standardSeconds) {
		this.product = product;
		this.seq = seq;
		this.name = name;
		this.type = type;
		this.equipment = equipment;
		this.standardSeconds = standardSeconds;
	}

	public Long getId() {
		return id;
	}

	public Product getProduct() {
		return product;
	}

	public int getSeq() {
		return seq;
	}

	public String getName() {
		return name;
	}

	public StepType getType() {
		return type;
	}

	public Equipment getEquipment() {
		return equipment;
	}

	public int getStandardSeconds() {
		return standardSeconds;
	}
}
