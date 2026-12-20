package com.keyline.production;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface OperationRecordRepository extends JpaRepository<OperationRecord, Long> {

	@Query("""
			select r from OperationRecord r join fetch r.equipment
			where r.unit.id = :unitId order by r.completedAt, r.id
			""")
	List<OperationRecord> findByUnitId(Long unitId);

	@Query("""
			select r from OperationRecord r join fetch r.equipment join fetch r.unit
			where r.completedAt >= :from order by r.completedAt
			""")
	List<OperationRecord> findSince(LocalDateTime from);
}
