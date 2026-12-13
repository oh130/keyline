package com.keyline.production;

/**
 * 완제품 1대(시리얼)의 상태 흐름.
 *
 * ASSEMBLED ─검사 합격→ PASSED ─포장→ PACKED ─출하→ SHIPPED
 *     │
 *     └─검사 불합격→ FAILED ─재작업→ ASSEMBLED (다시 검사)
 *                        └─폐기→ SCRAPPED
 */
public enum UnitStatus {
	ASSEMBLED, PASSED, FAILED, PACKED, SHIPPED, SCRAPPED
}
