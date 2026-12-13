package com.keyline.production;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface InspectionRepository extends JpaRepository<Inspection, Long> {

	@Query("select i from Inspection i where i.unit.id = :unitId order by i.inspectedAt, i.id")
	List<Inspection> findByUnitId(Long unitId);

	@Query("""
			select i from Inspection i join fetch i.unit u join fetch u.product join fetch u.workOrder
			where i.inspectedAt >= :from order by i.inspectedAt desc, i.id desc
			""")
	List<Inspection> findSince(LocalDateTime from);

	@Query("select i from Inspection i join fetch i.unit order by i.inspectedAt, i.id")
	List<Inspection> findAllOrdered();
}
