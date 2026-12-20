package com.keyline.production;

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
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** 완제품 1대. 시리얼 번호가 붙고, 조립 시 사용한 부품 로트가 UnitMaterial로 연결된다. */
@Entity
@Table(name = "unit", indexes = {@Index(columnList = "status"), @Index(columnList = "work_order_id")})
public class Unit {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 40)
	private String serialNo;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "work_order_id")
	private WorkOrder workOrder;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id")
	private Product product;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private UnitStatus status = UnitStatus.IN_PROCESS;

	/** 다음에 해야 할(불합격이면 걸린) 라우팅 공정 순번. 포장까지 끝나면 마지막 공정 순번에 머문다. */
	@Column(nullable = false)
	private int currentSeq;

	@Column(nullable = false, length = 30)
	private String assembledBy;

	@Column(nullable = false)
	private LocalDateTime assembledAt;

	@Column(nullable = false)
	private int reworkCount;

	private LocalDateTime packedAt;

	@Column(length = 30)
	private String packedBy;

	private LocalDateTime shippedAt;

	private LocalDateTime closedAt;

	protected Unit() {
	}

	/** 조립 공정이 끝난 순간 생성된다. nextSeq: 조립 다음 공정의 순번 */
	public Unit(String serialNo, WorkOrder workOrder, String assembledBy, LocalDateTime assembledAt, int nextSeq) {
		this.serialNo = serialNo;
		this.workOrder = workOrder;
		this.product = workOrder.getProduct();
		this.assembledBy = assembledBy;
		this.assembledAt = assembledAt;
		this.currentSeq = nextSeq;
	}

	/** 상태 전이 규칙을 엔티티가 직접 지킨다: 허용되지 않은 전이는 예외. */
	public void moveTo(UnitStatus next) {
		boolean allowed = switch (status) {
			case IN_PROCESS -> next == UnitStatus.FAILED || next == UnitStatus.PACKED;
			case FAILED -> next == UnitStatus.IN_PROCESS || next == UnitStatus.SCRAPPED;
			case PACKED -> next == UnitStatus.SHIPPED;
			case SHIPPED, SCRAPPED -> false;
		};
		if (!allowed) {
			throw new IllegalStateException(serialNo + ": " + status + " → " + next + " 전이는 허용되지 않습니다.");
		}
		if (status == UnitStatus.FAILED && next == UnitStatus.IN_PROCESS) {
			reworkCount++;
		}
		this.status = next;
	}

	/** 현재 공정을 마치고 다음 공정으로 넘어간다. */
	public void advanceTo(int nextSeq) {
		if (status != UnitStatus.IN_PROCESS) {
			throw new IllegalStateException(serialNo + ": 공정 진행 중이 아닌 유닛은 다음 공정으로 넘길 수 없습니다.");
		}
		this.currentSeq = nextSeq;
	}

	public void markPacked(String by, LocalDateTime at) {
		moveTo(UnitStatus.PACKED);
		this.packedBy = by;
		this.packedAt = at;
	}

	public void markShipped(LocalDateTime at) {
		moveTo(UnitStatus.SHIPPED);
		this.shippedAt = at;
	}

	public void markScrapped(LocalDateTime at) {
		moveTo(UnitStatus.SCRAPPED);
		this.closedAt = at;
	}

	public Long getId() {
		return id;
	}

	public String getSerialNo() {
		return serialNo;
	}

	public WorkOrder getWorkOrder() {
		return workOrder;
	}

	public Product getProduct() {
		return product;
	}

	public UnitStatus getStatus() {
		return status;
	}

	public int getCurrentSeq() {
		return currentSeq;
	}

	public String getAssembledBy() {
		return assembledBy;
	}

	public LocalDateTime getAssembledAt() {
		return assembledAt;
	}

	public int getReworkCount() {
		return reworkCount;
	}

	public LocalDateTime getPackedAt() {
		return packedAt;
	}

	public String getPackedBy() {
		return packedBy;
	}

	public LocalDateTime getShippedAt() {
		return shippedAt;
	}

	public LocalDateTime getClosedAt() {
		return closedAt;
	}
}
