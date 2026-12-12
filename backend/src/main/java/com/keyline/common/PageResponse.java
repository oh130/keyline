package com.keyline.common;

import java.util.List;

import org.springframework.data.domain.Page;

/** Spring의 Page를 그대로 JSON으로 내보내면 구조가 버전마다 달라서, 프론트가 쓰는 필드만 고정한다. */
public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {

	public static <T> PageResponse<T> of(Page<T> page) {
		return new PageResponse<>(page.getContent(), page.getNumber(), page.getSize(), page.getTotalElements(),
				page.getTotalPages());
	}
}
