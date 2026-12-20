package com.keyline.production;

/**
 * 완제품 1대(시리얼)의 상태. 어느 공정에 있는지는 Unit.currentSeq(라우팅 순번)가 따로 가진다.
 *
 * IN_PROCESS ─(라우팅 순서대로 공정 진행)→ … ─포장 공정 완료→ PACKED ─출하→ SHIPPED
 *     │
 *     └─검사 공정 불합격→ FAILED ─재작업→ IN_PROCESS (같은 검사 공정부터 다시)
 *                            └─폐기→ SCRAPPED
 */
public enum UnitStatus {
	IN_PROCESS, FAILED, PACKED, SHIPPED, SCRAPPED
}
