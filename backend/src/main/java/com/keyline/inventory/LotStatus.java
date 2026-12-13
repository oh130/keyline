package com.keyline.inventory;

public enum LotStatus {
	/** 생산에 투입 가능 */
	AVAILABLE,
	/** 불량 의심 등으로 격리: 수량은 남아 있지만 FIFO 투입 대상에서 빠진다 */
	ON_HOLD
}
