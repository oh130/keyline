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
 * 부품 로트: 같은 날 같은 공급처에서 한 번에 들어온 부품 묶음.
 * 재고 수량은 부품이 아니라 로트에 있다. 그래야 "이 완제품에 어느 로트가 들어갔는지" 추적할 수 있다.
 */
@Entity
@Table(name = "lot", indexes = @Index(columnList = "part_id, status, receivedAt"))
public class Lot {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true, length = 40)
	private String lotNo;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "part_id")
	private Part part;

	@Column(length = 50)
	private String supplier;

	@Column(nullable = false)
	private LocalDateTime receivedAt;

	@Column(nullable = false)
	private int receivedQty;

	@Column(nullable = false)
	private int remainingQty;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private LotStatus status = LotStatus.AVAILABLE;

	@Column(length = 200)
	private String holdReason;

	protected Lot() {
	}

	public Lot(String lotNo, Part part, String supplier, LocalDateTime receivedAt, int quantity) {
		this.lotNo = lotNo;
		this.part = part;
		this.supplier = supplier;
		this.receivedAt = receivedAt;
		this.receivedQty = quantity;
		this.remainingQty = quantity;
	}

	/** 수량 변경은 반드시 이 메서드로만: 음수 재고를 원천 차단한다. */
	public void changeQuantity(int delta) {
		int next = remainingQty + delta;
		if (next < 0) {
			throw new IllegalStateException("로트 " + lotNo + " 잔량이 음수가 됩니다.");
		}
		this.remainingQty = next;
	}

	public void hold(String reason) {
		this.status = LotStatus.ON_HOLD;
		this.holdReason = reason;
	}

	public void release() {
		this.status = LotStatus.AVAILABLE;
		this.holdReason = null;
	}

	public Long getId() {
		return id;
	}

	public String getLotNo() {
		return lotNo;
	}

	public Part getPart() {
		return part;
	}

	public String getSupplier() {
		return supplier;
	}

	public LocalDateTime getReceivedAt() {
		return receivedAt;
	}

	public int getReceivedQty() {
		return receivedQty;
	}

	public int getRemainingQty() {
		return remainingQty;
	}

	public LotStatus getStatus() {
		return status;
	}

	public String getHoldReason() {
		return holdReason;
	}
}
