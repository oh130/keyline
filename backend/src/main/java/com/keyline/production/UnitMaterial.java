package com.keyline.production;

import com.keyline.inventory.Lot;
import com.keyline.masterdata.Part;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * 추적성의 핵심 테이블: "유닛 X에 로트 Y의 부품이 N개 들어갔다".
 * 시리얼 → 로트(정방향), 로트 → 시리얼(역방향) 조회가 모두 이 테이블 하나로 된다.
 */
@Entity
@Table(name = "unit_material", indexes = {@Index(columnList = "unit_id"), @Index(columnList = "lot_id")})
public class UnitMaterial {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "unit_id")
	private Unit unit;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "part_id")
	private Part part;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "lot_id")
	private Lot lot;

	@Column(nullable = false)
	private int quantity;

	protected UnitMaterial() {
	}

	public UnitMaterial(Unit unit, Lot lot, int quantity) {
		this.unit = unit;
		this.part = lot.getPart();
		this.lot = lot;
		this.quantity = quantity;
	}

	public Long getId() {
		return id;
	}

	public Unit getUnit() {
		return unit;
	}

	public Part getPart() {
		return part;
	}

	public Lot getLot() {
		return lot;
	}

	public int getQuantity() {
		return quantity;
	}
}
