package com.keyline.masterdata;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PartRepository extends JpaRepository<Part, Long> {

	boolean existsByCode(String code);

	List<Part> findAllByOrderByCodeAsc();
}
