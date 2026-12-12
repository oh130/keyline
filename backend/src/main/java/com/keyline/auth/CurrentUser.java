package com.keyline.auth;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.keyline.common.ApiException;
import com.keyline.common.audit.AuditService;

/** 서비스 계층에서 "지금 요청한 사용자"를 엔티티로 꺼내는 도우미. */
@Component
public class CurrentUser {

	private final AppUserRepository users;

	public CurrentUser(AppUserRepository users) {
		this.users = users;
	}

	public AppUser get() {
		String username = AuditService.currentUsername();
		return users.findByUsername(username)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요합니다."));
	}
}
