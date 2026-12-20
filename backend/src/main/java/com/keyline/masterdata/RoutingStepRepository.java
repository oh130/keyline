package com.keyline.masterdata;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface RoutingStepRepository extends JpaRepository<RoutingStep, Long> {

	@Query("select r from RoutingStep r join fetch r.equipment where r.product.id = :productId order by r.seq")
	List<RoutingStep> findByProductId(Long productId);

	@Query("select r from RoutingStep r join fetch r.equipment join fetch r.product order by r.product.id, r.seq")
	List<RoutingStep> findAllWithRefs();

	@Modifying
	@Query("delete from RoutingStep r where r.product.id = :productId")
	void deleteByProductId(Long productId);
}
