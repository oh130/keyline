package com.keyline.order;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.order.OrderService.CreateOrderRequest;
import com.keyline.order.OrderService.OrderDetail;
import com.keyline.order.OrderService.OrderSummary;
import com.keyline.order.OrderService.ShipRequest;

import jakarta.validation.Valid;

/** 주문: 조회는 생산 담당 이상, 작업자는 작업 지시 화면만 쓴다. */
@RestController
@RequestMapping("/api/orders")
@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
public class OrderController {

	private final OrderService service;

	public OrderController(OrderService service) {
		this.service = service;
	}

	@GetMapping
	public List<OrderSummary> list() {
		return service.list();
	}

	@GetMapping("/{id}")
	public OrderDetail detail(@PathVariable Long id) {
		return service.detail(id);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public OrderSummary create(@Valid @RequestBody CreateOrderRequest body) {
		return service.create(body);
	}

	@PostMapping("/{id}/cancel")
	public OrderSummary cancel(@PathVariable Long id) {
		return service.cancel(id);
	}

	@PostMapping("/{id}/ship")
	public OrderSummary ship(@PathVariable Long id, @Valid @RequestBody(required = false) ShipRequest body) {
		return service.ship(id, body == null ? null : body.trackingNo());
	}
}
