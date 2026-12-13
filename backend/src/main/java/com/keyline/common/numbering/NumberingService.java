package com.keyline.common.numbering;

import org.springframework.boot.context.event.ApplicationStartedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 동시 요청에도 겹치지 않는 일련번호 발급.
 *
 * 처음에는 "오늘 만든 건수 + 1"로 번호를 매겼는데, 두 요청이 동시에 같은 건수를 읽으면 같은 번호가 나와
 * 유니크 제약 위반이 났다 (AssemblyConcurrencyTest가 잡아낸 버그).
 * 그래서 키별 마지막 값을 테이블에 두고, 그 행에 쓰기 락을 건 채로 +1 한다.
 * 락은 호출한 쪽 트랜잭션이 끝날 때 풀리므로 같은 키의 번호 발급만 줄을 선다.
 *
 * 키 행이 아직 없을 때(그날 첫 번호)는 두 요청이 동시에 INSERT하면 하나가 실패한다.
 * 이때만 미리 만들어 둔 전역 락 행(GLOBAL_LOCK)을 잡아 줄을 세운다.
 * 별도 트랜잭션(REQUIRES_NEW)으로 만들면 커넥션이 하나 더 필요해서, 동시 요청이 커넥션 풀을 다 잡고 있을 때
 * 서로 기다리다 멈추는 문제가 있었다. 그래서 같은 트랜잭션 안에서 처리한다.
 */
@Service
public class NumberingService {

	static final String GLOBAL_LOCK = "__GLOBAL__";

	private final DocSequenceRepository repository;

	public NumberingService(DocSequenceRepository repository) {
		this.repository = repository;
	}

	/** 서버 시작 시 전역 락 행을 만들어 둔다 (샘플 데이터 생성보다 먼저). */
	@EventListener(ApplicationStartedEvent.class)
	@Order(0)
	@Transactional
	public void ensureGlobalLockRow() {
		if (!repository.existsById(GLOBAL_LOCK)) {
			repository.save(new DocSequence(GLOBAL_LOCK));
		}
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public long next(String key) {
		DocSequence seq = repository.findForUpdate(key).orElseGet(() -> {
			repository.findForUpdate(GLOBAL_LOCK).orElseThrow();
			// 전역 락을 기다리는 동안 다른 요청이 만들고 커밋했을 수 있으니 다시 확인한다
			return repository.findForUpdate(key).orElseGet(() -> repository.saveAndFlush(new DocSequence(key)));
		});
		return seq.increment();
	}
}
