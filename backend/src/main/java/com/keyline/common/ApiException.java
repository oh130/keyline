package com.keyline.common;

import org.springframework.http.HttpStatus;

/**
 * 비즈니스 규칙 위반을 HTTP 상태 코드와 함께 던지는 예외.
 * details에는 프론트가 화면에 그대로 보여줄 추가 정보(예: 부족 자재 목록)를 담는다.
 */
public class ApiException extends RuntimeException {

	private final HttpStatus status;
	private final String code;
	private final transient Object details;

	public ApiException(HttpStatus status, String code, String message) {
		this(status, code, message, null);
	}

	public ApiException(HttpStatus status, String code, String message, Object details) {
		super(message);
		this.status = status;
		this.code = code;
		this.details = details;
	}

	public static ApiException notFound(String what) {
		return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", what + "을(를) 찾을 수 없습니다.");
	}

	public static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

	public static ApiException conflict(String code, String message) {
		return new ApiException(HttpStatus.CONFLICT, code, message);
	}

	public HttpStatus getStatus() {
		return status;
	}

	public String getCode() {
		return code;
	}

	public Object getDetails() {
		return details;
	}
}
