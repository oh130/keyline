package com.keyline.inventory;

import java.time.LocalDateTime;

import com.keyline.masterdata.Part;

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

/**
 * 재고 이동 이력. 로트 수량이 바뀔 때마다 한 줄씩 추가만 하고 절대 고치지 않는다.
 * 로트 잔량 = 그 로트의 이동 수량 합계 가 항상 성립해야 한다 (테스트로 검증).
 */
@Entity
@Table(name = "stock_movement", indexes = {@Index(columnList = "createdAt"), @Index(columnList = "part_id")})
public class StockMovement {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "part_id")
	private Part part;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "lot_id")
	private Lot lot;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private MovementType type;

	/** 부호 있는 수량: 입고 +, 투입 - */
	@Column(nullable = false)
	private int quantity;

	/** 이동 직후 로트 잔량 */
	@Column(nullable = false)
	private int lotBalanceAfter;

	/** 무엇 때문에 움직였는지: WORK_ORDER / UNIT / RECEIPT / ADJUSTMENT */
	@Column(length = 20)
	private String refType;

	@Column(length = 40)
	private String refNo;

	@Column(length = 200)
	private String note;

	@Column(nullable = false, length = 30)
	private String createdBy;

	@Column(nullable = false)
	private LocalDateTime createdAt;

	protected StockMovement() {
	}

	public StockMovement(Lot lot, MovementType type, int quantity, String refType, String refNo, String note,
			String createdBy, LocalDateTime createdAt) {
		this.part = lot.getPart();
		this.lot = lot;
		this.type = type;
		this.quantity = quantity;
		this.lotBalanceAfter = lot.getRemainingQty();
		this.refType = refType;
		this.refNo = refNo;
		this.note = note;
		this.createdBy = createdBy;
		this.createdAt = createdAt;
	}

	public Long getId() {
		return id;
	}

	public Part getPart() {
		return part;
	}

	public Lot getLot() {
		return lot;
	}

	public MovementType getType() {
		return type;
	}

	public int getQuantity() {
		return quantity;
	}

	public int getLotBalanceAfter() {
		return lotBalanceAfter;
	}

	public String getRefType() {
		return refType;
	}

	public String getRefNo() {
		return refNo;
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
}
