package com.keyline.masterdata;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface BomItemRepository extends JpaRepository<BomItem, Long> {

	@Query("select b from BomItem b join fetch b.part where b.product.id = :productId order by b.part.code")
	List<BomItem> findByProductId(Long productId);

	@Query("select b from BomItem b join fetch b.part join fetch b.product")
	List<BomItem> findAllWithParts();

	@Modifying
	@Query("delete from BomItem b where b.product.id = :productId")
	void deleteByProductId(Long productId);

	@Query("select count(b) from BomItem b where b.part.id = :partId")
	long countByPartId(Long partId);
}
