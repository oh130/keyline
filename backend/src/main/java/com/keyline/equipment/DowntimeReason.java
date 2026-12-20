package com.keyline.equipment;

/**
 * 비가동 사유. OEE의 '가동률 손실'을 사유별로 나눠 보기 위한 코드.
 * 자유 텍스트만 받으면 "어떤 이유로 가장 많이 멈추는지" 집계할 수 없어서 코드로 고르게 한다.
 */
public enum DowntimeReason {
	/** 고장 */
	BREAKDOWN,
	/** 셋업·지그 교체 (다른 제품으로 바꿀 때) */
	SETUP,
	/** 자재 대기 */
	MATERIAL,
	/** 예방 보전·점검 */
	MAINTENANCE,
	/** 기타 */
	OTHER
}
