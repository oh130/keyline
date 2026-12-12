package com.keyline.common.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

	Page<AuditLog> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);

	@Query("""
			select a from AuditLog a
			where lower(a.username) like :pattern
			   or lower(a.action) like :pattern
			   or lower(a.targetRef) like :pattern
			   or lower(a.detail) like :pattern
			order by a.createdAt desc, a.id desc
			""")
	Page<AuditLog> search(@Param("pattern") String pattern, Pageable pageable);
}
