package com.keyline.auth;

public enum Role {
	/** 전체 기능, 사용자 관리, 기준정보 수정, 감사 로그 조회 */
	ADMIN,
	/** 주문 등록, 작업 지시 생성·승인, 입고 등록, 출하 처리 */
	MANAGER,
	/** 배정된 작업 지시 조회, 조립 완료, 검사 결과 입력, 포장 */
	WORKER
}
