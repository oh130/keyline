package com.keyline.common.numbering;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface DocSequenceRepository extends JpaRepository<DocSequence, String> {

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from DocSequence s where s.seqKey = :key")
	Optional<DocSequence> findForUpdate(String key);
}
