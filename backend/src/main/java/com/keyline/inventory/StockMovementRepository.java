package com.keyline.inventory;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {

	@Query(value = """
			select m from StockMovement m join fetch m.part join fetch m.lot
			where (:partId is null or m.part.id = :partId)
			  and (:type is null or m.type = :type)
			order by m.createdAt desc, m.id desc
			""", countQuery = """
			select count(m) from StockMovement m
			where (:partId is null or m.part.id = :partId)
			  and (:type is null or m.type = :type)
			""")
	Page<StockMovement> search(Long partId, MovementType type, Pageable pageable);

	@Query("select coalesce(sum(m.quantity), 0) from StockMovement m where m.lot.id = :lotId")
	long sumQuantityByLotId(Long lotId);
}
