package com.keyline.production;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.common.ApiException;
import com.keyline.production.MaterialPlanner.CheckResult;
import com.keyline.production.ProductionDtos.AssignRequest;
import com.keyline.production.ProductionDtos.CreateWorkOrderRequest;
import com.keyline.production.ProductionDtos.InspectionRequest;
import com.keyline.production.ProductionDtos.NoteRequest;
import com.keyline.production.ProductionDtos.UnitDto;
import com.keyline.production.ProductionDtos.WorkOrderDetail;
import com.keyline.production.ProductionDtos.WorkOrderSummary;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api")
public class ProductionController {

	private final WorkOrderService workOrders;
	private final UnitService units;
	private final MaterialPlanner planner;

	public ProductionController(WorkOrderService workOrders, UnitService units, MaterialPlanner planner) {
		this.workOrders = workOrders;
		this.units = units;
		this.planner = planner;
	}

	// ----- 작업 지시 -----

	@GetMapping("/work-orders")
	public List<WorkOrderSummary> list() {
		return workOrders.list();
	}

	@GetMapping("/work-orders/{id}")
	public WorkOrderDetail detail(@PathVariable Long id) {
		return workOrders.detail(id);
	}

	@PostMapping("/work-orders")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	@ResponseStatus(HttpStatus.CREATED)
	public WorkOrderSummary create(@Valid @RequestBody CreateWorkOrderRequest body) {
		return workOrders.create(body);
	}

	@PostMapping("/work-orders/{id}/release")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	public WorkOrderSummary release(@PathVariable Long id) {
		return workOrders.release(id);
	}

	@PostMapping("/work-orders/{id}/cancel")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	public WorkOrderSummary cancel(@PathVariable Long id) {
		return workOrders.cancel(id);
	}

	@PatchMapping("/work-orders/{id}/assignee")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	public WorkOrderSummary assign(@PathVariable Long id, @RequestBody AssignRequest body) {
		return workOrders.assign(id, body.assigneeId());
	}

	/** 조립 완료 1대: 작업자는 자기 작업 지시만 (서비스에서 확인) */
	@PostMapping("/work-orders/{id}/assemble")
	@ResponseStatus(HttpStatus.CREATED)
	public UnitDto assemble(@PathVariable Long id) {
		return workOrders.assemble(id);
	}

	/** 주문·작업 지시 등록 화면의 "자재 미리 확인" */
	@GetMapping("/planning/check")
	public CheckResult check(@RequestParam Long productId, @RequestParam int quantity) {
		if (quantity < 1 || quantity > 500) {
			throw ApiException.badRequest("INVALID_QUANTITY", "수량은 1~500 사이여야 합니다.");
		}
		return planner.check(productId, quantity, null);
	}

	// ----- 유닛 (시리얼) -----

	/** 예: /api/units?status=IN_PROCESS,FAILED */
	@GetMapping("/units")
	public List<UnitDto> queue(@RequestParam(defaultValue = "IN_PROCESS,FAILED") String status) {
		Set<UnitStatus> statuses;
		try {
			statuses = Arrays.stream(status.split(",")).map(String::trim).filter(s -> !s.isEmpty())
					.map(UnitStatus::valueOf).collect(Collectors.toCollection(() -> EnumSet.noneOf(UnitStatus.class)));
		} catch (IllegalArgumentException e) {
			throw ApiException.badRequest("INVALID_STATUS", "알 수 없는 상태값입니다.");
		}
		return units.queue(statuses);
	}

	@GetMapping("/units/{serial}")
	public UnitDto unit(@PathVariable String serial) {
		return units.get(serial);
	}

	/** 일반 공정(펌웨어 기록 등) 완료 */
	@PostMapping("/units/{serial}/process")
	public UnitDto process(@PathVariable String serial) {
		return units.process(serial);
	}

	@PostMapping("/units/{serial}/inspection")
	public UnitDto inspect(@PathVariable String serial, @Valid @RequestBody InspectionRequest body) {
		return units.inspect(serial, body);
	}

	@PostMapping("/units/{serial}/rework")
	public UnitDto rework(@PathVariable String serial, @Valid @RequestBody(required = false) NoteRequest body) {
		return units.rework(serial, body == null ? null : body.note());
	}

	/** 폐기는 비용이 생기는 결정이라 생산 담당 이상만 */
	@PostMapping("/units/{serial}/scrap")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	public UnitDto scrap(@PathVariable String serial, @Valid @RequestBody(required = false) NoteRequest body) {
		return units.scrap(serial, body == null ? null : body.note());
	}

	@PostMapping("/units/{serial}/pack")
	public UnitDto pack(@PathVariable String serial) {
		return units.pack(serial);
	}
}
