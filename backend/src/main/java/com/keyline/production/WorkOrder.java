package com.keyline.production;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.keyline.auth.AppUser;
import com.keyline.masterdata.Product;
import com.keyline.order.SalesOrder;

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

@Entity
@Table(name = "work_order")
public class WorkOrder {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 30)
	private String woNo;

	/** 주문 없이 재고용으로 만드는 작업 지시도 있으므로 nullable */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "sales_order_id")
	private SalesOrder salesOrder;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id")
	private Product product;

	@Column(nullable = false)
	private int quantity;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private WorkOrderStatus status = WorkOrderStatus.DRAFT;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "assignee_id")
	private AppUser assignee;

	private LocalDate dueDate;

	@Column(length = 300)
	private String note;

	@Column(nullable = false, length = 30)
	private String createdBy;

	@Column(nullable = false)
	private LocalDateTime createdAt;

	private LocalDateTime releasedAt;

	private LocalDateTime completedAt;

	protected WorkOrder() {
	}

	public WorkOrder(String woNo, SalesOrder salesOrder, Product product, int quantity, AppUser assignee,
			LocalDate dueDate, String note, String createdBy, LocalDateTime createdAt) {
		this.woNo = woNo;
		this.salesOrder = salesOrder;
		this.product = product;
		this.quantity = quantity;
		this.assignee = assignee;
		this.dueDate = dueDate;
		this.note = note;
		this.createdBy = createdBy;
		this.createdAt = createdAt;
	}

	public void release(LocalDateTime at) {
		this.status = WorkOrderStatus.RELEASED;
		this.releasedAt = at;
	}

	public void start() {
		if (status == WorkOrderStatus.RELEASED) {
			this.status = WorkOrderStatus.IN_PROGRESS;
		}
	}

	public void complete(LocalDateTime at) {
		this.status = WorkOrderStatus.COMPLETED;
		this.completedAt = at;
	}

	public void cancel() {
		this.status = WorkOrderStatus.CANCELLED;
	}

	public void assign(AppUser user) {
		this.assignee = user;
	}

	public Long getId() {
		return id;
	}

	public String getWoNo() {
		return woNo;
	}

	public SalesOrder getSalesOrder() {
		return salesOrder;
	}

	public Product getProduct() {
		return product;
	}

	public int getQuantity() {
		return quantity;
	}

	public WorkOrderStatus getStatus() {
		return status;
	}

	public AppUser getAssignee() {
		return assignee;
	}

	public LocalDate getDueDate() {
		return dueDate;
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

	public LocalDateTime getReleasedAt() {
		return releasedAt;
	}

	public LocalDateTime getCompletedAt() {
		return completedAt;
	}
}
