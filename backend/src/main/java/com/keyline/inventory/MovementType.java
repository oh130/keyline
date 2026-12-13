package com.keyline.inventory;

public enum MovementType {
	/** 입고 (+) */
	RECEIPT,
	/** 생산 투입 (-) */
	CONSUME,
	/** 실사 조정·파손 등 수동 조정 (+/-) */
	ADJUST
}
