package com.keyline.common;

import java.time.Duration;
import java.time.LocalDateTime;

import org.springframework.stereotype.Component;

/**
 * 현재 시각을 한 곳에서 준다.
 * 샘플 데이터 생성기가 "지난 2주 동안 일어난 일"을 실제 서비스 로직으로 재현할 수 있도록
 * 시각을 과거로 잠시 옮겨 둘 수 있게 만들었다. 운영 중에는 항상 offset이 0이다.
 */
@Component
public class TimeProvider {

	private volatile Duration offset = Duration.ZERO;

	public LocalDateTime now() {
		return LocalDateTime.now().plus(offset);
	}

	public void setNow(LocalDateTime fakeNow) {
		this.offset = Duration.between(LocalDateTime.now(), fakeNow);
	}

	public void reset() {
		this.offset = Duration.ZERO;
	}
}
