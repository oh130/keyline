package com.keyline.masterdata;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductRepository extends JpaRepository<Product, Long> {

	boolean existsByCode(String code);

	List<Product> findAllByOrderByCodeAsc();
}
