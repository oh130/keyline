package com.keyline.production;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface WorkOrderRepository extends JpaRepository<WorkOrder, Long> {

	boolean existsByProductIdAndStatusIn(Long productId, Collection<WorkOrderStatus> statuses);

	@Query("""
			select w from WorkOrder w join fetch w.product left join fetch w.assignee left join fetch w.salesOrder
			order by w.createdAt desc, w.id desc
			""")
	List<WorkOrder> findAllWithRefs();

	@Query("""
			select w from WorkOrder w join fetch w.product left join fetch w.assignee left join fetch w.salesOrder
			where w.id = :id
			""")
	Optional<WorkOrder> findWithRefs(Long id);

	/**
	 * 조립 처리용: 같은 작업 지시에 동시에 조립 완료가 들어와 목표 수량을 넘겨 만드는 것을 막기 위해
	 * 작업 지시 행에 쓰기 락을 건다.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select w from WorkOrder w where w.id = :id")
	Optional<WorkOrder> findForUpdate(Long id);

	@Query("select w from WorkOrder w join fetch w.product where w.status in :statuses")
	List<WorkOrder> findByStatusIn(Collection<WorkOrderStatus> statuses);

	@Query("""
			select w from WorkOrder w join fetch w.product left join fetch w.assignee
			where w.salesOrder.id = :orderId order by w.id
			""")
	List<WorkOrder> findBySalesOrderId(Long orderId);

}
