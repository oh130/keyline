package com.keyline.production;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UnitMaterialRepository extends JpaRepository<UnitMaterial, Long> {

	/** 정방향 추적: 시리얼 → 사용된 부품 로트 */
	@Query("select m from UnitMaterial m join fetch m.part join fetch m.lot where m.unit.id = :unitId order by m.part.code")
	List<UnitMaterial> findByUnitId(Long unitId);

	/** 역방향 추적: 로트 → 영향받은 완제품 */
	@Query("""
			select m from UnitMaterial m
			join fetch m.unit u join fetch u.product join fetch u.workOrder w left join fetch w.salesOrder
			where m.lot.id = :lotId order by u.assembledAt
			""")
	List<UnitMaterial> findByLotId(Long lotId);

	@Query("select m from UnitMaterial m join fetch m.lot l join fetch l.part where m.unit.id in :unitIds")
	List<UnitMaterial> findByUnitIds(Collection<Long> unitIds);
}
