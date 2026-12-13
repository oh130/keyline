package com.keyline.order;

public enum OrderStatus {
	/** 접수됨, 작업 지시 승인 전 */
	RECEIVED,
	/** 작업 지시가 승인되어 생산 중 */
	IN_PRODUCTION,
	/** 주문 수량만큼 포장 완료, 출하 대기 */
	READY,
	SHIPPED,
	CANCELLED
}
