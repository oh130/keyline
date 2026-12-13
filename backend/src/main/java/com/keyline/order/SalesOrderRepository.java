package com.keyline.order;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SalesOrderRepository extends JpaRepository<SalesOrder, Long> {

	@Query("select o from SalesOrder o join fetch o.product order by o.createdAt desc, o.id desc")
	List<SalesOrder> findAllWithProduct();

	@Query("select o from SalesOrder o join fetch o.product where o.id = :id")
	Optional<SalesOrder> findWithProduct(Long id);

}
