package com.keyline.masterdata;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/** BOM 한 줄: 제품 1대를 만드는 데 부품이 몇 개 들어가는지. */
@Entity
@Table(name = "bom_item", uniqueConstraints = @UniqueConstraint(columnNames = {"product_id", "part_id"}))
public class BomItem {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id")
	private Product product;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "part_id")
	private Part part;

	@Column(nullable = false)
	private int quantity;

	protected BomItem() {
	}

	public BomItem(Product product, Part part, int quantity) {
		this.product = product;
		this.part = part;
		this.quantity = quantity;
	}

	public Long getId() {
		return id;
	}

	public Product getProduct() {
		return product;
	}

	public Part getPart() {
		return part;
	}

	public int getQuantity() {
		return quantity;
	}
}
