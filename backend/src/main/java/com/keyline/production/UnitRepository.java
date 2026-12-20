package com.keyline.production;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface UnitRepository extends JpaRepository<Unit, Long> {

	@Query("""
			select u from Unit u join fetch u.product join fetch u.workOrder w left join fetch w.salesOrder
			where u.serialNo = :serialNo
			""")
	Optional<Unit> findBySerialNo(String serialNo);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select u from Unit u where u.serialNo = :serialNo")
	Optional<Unit> findBySerialNoForUpdate(String serialNo);

	@Query("select u from Unit u join fetch u.product where u.workOrder.id = :workOrderId order by u.id")
	List<Unit> findByWorkOrderId(Long workOrderId);

	@Query("select u from Unit u join fetch u.product join fetch u.workOrder where u.workOrder.id in :ids")
	List<Unit> findByWorkOrderIds(Collection<Long> ids);

	@Query("""
			select u from Unit u join fetch u.product join fetch u.workOrder w left join fetch w.salesOrder
			where u.status in :statuses order by u.assembledAt
			""")
	List<Unit> findByStatusIn(Collection<UnitStatus> statuses);

	@Query("select u from Unit u join fetch u.product join fetch u.workOrder")
	List<Unit> findAllWithRefs();

	boolean existsByProductIdAndStatusIn(Long productId, Collection<UnitStatus> statuses);

}
