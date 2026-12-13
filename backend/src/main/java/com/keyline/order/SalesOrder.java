package com.keyline.order;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.keyline.masterdata.Product;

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

/** 판매 주문. 공방 규모에 맞춰 주문 1건 = 제품 1종으로 단순화했다. */
@Entity
@Table(name = "sales_order")
public class SalesOrder {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 30)
	private String orderNo;

	@Column(nullable = false, length = 50)
	private String customerName;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id")
	private Product product;

	@Column(nullable = false)
	private int quantity;

	private LocalDate dueDate;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private OrderStatus status = OrderStatus.RECEIVED;

	@Column(length = 300)
	private String note;

	@Column(nullable = false, length = 30)
	private String createdBy;

	@Column(nullable = false)
	private LocalDateTime createdAt;

	private LocalDateTime shippedAt;

	@Column(length = 50)
	private String trackingNo;

	protected SalesOrder() {
	}

	public SalesOrder(String orderNo, String customerName, Product product, int quantity, LocalDate dueDate,
			String note, String createdBy, LocalDateTime createdAt) {
		this.orderNo = orderNo;
		this.customerName = customerName;
		this.product = product;
		this.quantity = quantity;
		this.dueDate = dueDate;
		this.note = note;
		this.createdBy = createdBy;
		this.createdAt = createdAt;
	}

	public void changeStatus(OrderStatus next) {
		this.status = next;
	}

	public void ship(LocalDateTime at, String trackingNo) {
		this.status = OrderStatus.SHIPPED;
		this.shippedAt = at;
		this.trackingNo = trackingNo;
	}

	public Long getId() {
		return id;
	}

	public String getOrderNo() {
		return orderNo;
	}

	public String getCustomerName() {
		return customerName;
	}

	public Product getProduct() {
		return product;
	}

	public int getQuantity() {
		return quantity;
	}

	public LocalDate getDueDate() {
		return dueDate;
	}

	public OrderStatus getStatus() {
		return status;
	}

	public String getNote() {
		return note;
	}

	public String getCreatedBy() {
		return createdBy;
	}

	public LocalDateTime getCreatedAt() {
		return createdAt;
	}

	public LocalDateTime getShippedAt() {
		return shippedAt;
	}

	public String getTrackingNo() {
		return trackingNo;
	}
}
