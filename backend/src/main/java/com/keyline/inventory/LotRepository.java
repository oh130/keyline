package com.keyline.inventory;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface LotRepository extends JpaRepository<Lot, Long> {

	@Query("select l from Lot l join fetch l.part where l.lotNo = :lotNo")
	Optional<Lot> findByLotNo(String lotNo);

	@Query("select l from Lot l join fetch l.part order by l.receivedAt desc, l.id desc")
	List<Lot> findAllWithPart();

	@Query("select l from Lot l join fetch l.part where l.part.id = :partId order by l.receivedAt desc, l.id desc")
	List<Lot> findByPartId(Long partId);

	/**
	 * FIFO 투입 후보: 투입 가능 상태이고 잔량이 있는 로트를 먼저 들어온 순서로.
	 * 비관적 쓰기 락(SELECT ... FOR UPDATE)을 걸어, 두 작업자가 동시에 조립 완료를 눌러도
	 * 같은 로트 잔량을 둘이 동시에 차감해 음수가 되는 일이 없게 한다.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("""
			select l from Lot l
			where l.part.id = :partId and l.status = com.keyline.inventory.LotStatus.AVAILABLE and l.remainingQty > 0
			order by l.receivedAt asc, l.id asc
			""")
	List<Lot> findFifoCandidatesForUpdate(Long partId);


	/** 부품별 [부품ID, 상태, 잔량 합계] */
	@Query("select l.part.id, l.status, sum(l.remainingQty), count(l) from Lot l group by l.part.id, l.status")
	List<Object[]> sumRemainingByPartAndStatus();
}
