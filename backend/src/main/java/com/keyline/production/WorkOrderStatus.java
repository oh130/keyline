package com.keyline.production;

import java.util.EnumSet;
import java.util.Set;

public enum WorkOrderStatus {
	/** 생성됨, 승인 전: 자재를 예약하지 않는다 */
	DRAFT,
	/** 승인됨: 자재 확인을 통과했고, 남은 수량만큼 자재가 예약된 것으로 본다 */
	RELEASED,
	/** 첫 유닛 조립이 시작됨 */
	IN_PROGRESS,
	/** 목표 수량만큼 포장까지 끝남 */
	COMPLETED,
	CANCELLED;

	/** 자재를 예약하고, BOM 수정을 막는 상태 */
	public static final Set<WorkOrderStatus> OPEN_STATUSES = EnumSet.of(RELEASED, IN_PROGRESS);
}
