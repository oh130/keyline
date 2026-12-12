package com.keyline.common.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.common.PageResponse;

@RestController
@RequestMapping("/api/audit-logs")
@PreAuthorize("hasRole('ADMIN')")
public class AuditController {

	private final AuditLogRepository repository;

	public AuditController(AuditLogRepository repository) {
		this.repository = repository;
	}

	@GetMapping
	public PageResponse<AuditLog> list(@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "50") int size,
			@RequestParam(required = false) String keyword) {
		PageRequest pageable = PageRequest.of(page, Math.min(size, 200));
		Page<AuditLog> result = keyword == null || keyword.isBlank()
				? repository.findAllByOrderByCreatedAtDescIdDesc(pageable)
				: repository.search("%" + keyword.trim().toLowerCase() + "%", pageable);
		return PageResponse.of(result);
	}
}
