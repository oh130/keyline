package com.keyline.common.audit;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.TimeProvider;

@Service
public class AuditService {

	private final AuditLogRepository repository;
	private final TimeProvider time;

	public AuditService(AuditLogRepository repository, TimeProvider time) {
		this.repository = repository;
		this.time = time;
	}

	/** 호출한 쪽 트랜잭션에 함께 묶인다: 본 작업이 롤백되면 감사 로그도 남지 않는다. */
	@Transactional(propagation = Propagation.MANDATORY)
	public void record(String action, String targetType, String targetRef, String detail) {
		repository.save(new AuditLog(time.now(), currentUsername(), action, targetType, targetRef, detail));
	}

	public static String currentUsername() {
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		return auth == null || !auth.isAuthenticated() ? "system" : auth.getName();
	}
}
