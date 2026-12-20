package com.keyline.production;

import java.util.List;

import com.keyline.common.ApiException;
import com.keyline.masterdata.RoutingStep;
import com.keyline.masterdata.StepType;

/** 제품 하나의 라우팅(순번 순으로 정렬된 공정 목록)과, 순번으로 공정을 찾는 도우미. */
public record Routing(List<RoutingStep> steps) {

	public boolean isEmpty() {
		return steps.isEmpty();
	}

	public RoutingStep first() {
		return steps.get(0);
	}

	public RoutingStep at(int seq) {
		return steps.stream().filter(s -> s.getSeq() == seq).findFirst()
				.orElseThrow(() -> ApiException.conflict("ROUTING_MISMATCH", "라우팅에 " + seq + "번 공정이 없습니다."));
	}

	/** seq 다음 공정. 마지막 공정이면 null */
	public RoutingStep after(int seq) {
		return steps.stream().filter(s -> s.getSeq() > seq).findFirst().orElse(null);
	}

	/** 생산 가능한 라우팅인가: 조립으로 시작해서 포장으로 끝나야 한다 */
	public void ensureUsable() {
		if (steps.size() < 2 || first().getType() != StepType.ASSEMBLY
				|| steps.get(steps.size() - 1).getType() != StepType.PACKING) {
			throw ApiException.badRequest("ROUTING_EMPTY",
					"라우팅(공정 순서)이 등록되지 않았거나 조립→…→포장 형태가 아닙니다. 기준정보에서 라우팅을 먼저 등록하세요.");
		}
	}
}
