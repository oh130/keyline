package com.keyline.auth;

import java.time.LocalDateTime;

/** 비밀번호 해시는 절대 응답에 넣지 않는다. */
public record UserDto(Long id, String username, String name, Role role, boolean active, LocalDateTime createdAt) {

	public static UserDto of(AppUser u) {
		return new UserDto(u.getId(), u.getUsername(), u.getName(), u.getRole(), u.isActive(), u.getCreatedAt());
	}

	/** 다른 화면(작업 지시 담당자 등)에 붙는 요약 정보 */
	public record Brief(Long id, String username, String name) {
		public static Brief of(AppUser u) {
			return u == null ? null : new Brief(u.getId(), u.getUsername(), u.getName());
		}
	}
}
