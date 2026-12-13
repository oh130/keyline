package com.keyline.masterdata;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 부품 기준정보. 실제 수량은 로트(Lot) 단위로 관리하고 여기에는 두지 않는다. */
@Entity
@Table(name = "part")
public class Part {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 30)
	private String code;

	@Column(nullable = false, length = 80)
	private String name;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private PartCategory category;

	@Column(nullable = false, length = 10)
	private String unit;

	/** 이 수량 아래로 떨어지면 대시보드·재고 화면에서 경고 */
	@Column(nullable = false)
	private int safetyStock;

	@Column(nullable = false)
	private int unitCost;

	@Column(length = 50)
	private String defaultSupplier;

	@Column(nullable = false)
	private boolean active = true;

	protected Part() {
	}

	public Part(String code, String name, PartCategory category, String unit, int safetyStock, int unitCost,
			String defaultSupplier) {
		this.code = code;
		this.name = name;
		this.category = category;
		this.unit = unit;
		this.safetyStock = safetyStock;
		this.unitCost = unitCost;
		this.defaultSupplier = defaultSupplier;
	}

	public void update(String name, PartCategory category, String unit, int safetyStock, int unitCost,
			String defaultSupplier, boolean active) {
		this.name = name;
		this.category = category;
		this.unit = unit;
		this.safetyStock = safetyStock;
		this.unitCost = unitCost;
		this.defaultSupplier = defaultSupplier;
		this.active = active;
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

	public PartCategory getCategory() {
		return category;
	}

	public String getUnit() {
		return unit;
	}

	public int getSafetyStock() {
		return safetyStock;
	}

	public int getUnitCost() {
		return unitCost;
	}

	public String getDefaultSupplier() {
		return defaultSupplier;
	}

	public boolean isActive() {
		return active;
	}
}
