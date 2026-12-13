package com.keyline.production;

/**
 * 불합격 사유 코드. 자유 텍스트만 받으면 집계가 안 되어서 "같은 불량이 반복되는지" 볼 수 없다.
 * 그래서 사유는 코드로 고르고, 상세 내용은 메모로 따로 받는다.
 */
public enum DefectType {
	/** 스위치 채터링(한 번 눌러도 여러 번 입력) */
	SWITCH_CHATTER,
	/** 키 무반응 */
	KEY_DEAD,
	/** 납땜 불량(브릿지·냉납) */
	SOLDER_DEFECT,
	/** LED 불량 */
	LED_FAIL,
	/** 스태빌라이저 잡음 */
	STAB_RATTLE,
	/** USB 인식 불가 */
	USB_FAIL,
	/** 케이스 흠집·외관 */
	COSMETIC,
	OTHER
}
