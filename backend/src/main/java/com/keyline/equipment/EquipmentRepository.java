package com.keyline.equipment;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface EquipmentRepository extends JpaRepository<Equipment, Long> {

	List<Equipment> findAllByOrderByCodeAsc();

	Optional<Equipment> findByCode(String code);

	boolean existsByCode(String code);

	/** 정지/재가동이 동시에 들어와 비가동 기록이 두 개 열리는 것을 막는다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select e from Equipment e where e.id = :id")
	Optional<Equipment> findForUpdate(Long id);
}
