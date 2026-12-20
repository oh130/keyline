package com.keyline.equipment;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface DowntimeRepository extends JpaRepository<Downtime, Long> {

	@Query("select d from Downtime d where d.equipment.id = :equipmentId and d.endedAt is null")
	Optional<Downtime> findOpen(Long equipmentId);

	@Query("select d from Downtime d join fetch d.equipment where d.endedAt is null")
	List<Downtime> findAllOpen();

	/** from 이후에 끝났거나 아직 진행 중인 비가동 (구간이 걸치는 것 전부) */
	@Query("""
			select d from Downtime d join fetch d.equipment
			where d.endedAt is null or d.endedAt >= :from
			order by d.startedAt desc
			""")
	List<Downtime> findOverlapping(LocalDateTime from);
}
