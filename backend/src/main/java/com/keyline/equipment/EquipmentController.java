package com.keyline.equipment;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.common.ApiException;
import com.keyline.equipment.EquipmentService.DowntimeDto;
import com.keyline.equipment.EquipmentService.EquipmentDto;
import com.keyline.equipment.EquipmentService.EquipmentRequest;
import com.keyline.equipment.EquipmentService.StopRequest;

import jakarta.validation.Valid;

/** 설비: 조회·정지·재가동은 누구나, 등록·수정은 관리자만. OEE는 DashboardController에 있다. */
@RestController
@RequestMapping("/api/equipment")
public class EquipmentController {

	private final EquipmentService service;

	public EquipmentController(EquipmentService service) {
		this.service = service;
	}

	@GetMapping
	public List<EquipmentDto> list() {
		return service.list();
	}

	@GetMapping("/downtimes")
	public List<DowntimeDto> downtimes(@RequestParam(defaultValue = "7") int days) {
		if (days < 1 || days > 90) {
			throw ApiException.badRequest("INVALID_RANGE", "기간은 1~90일 사이여야 합니다.");
		}
		return service.downtimes(days);
	}

	@PostMapping
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public EquipmentDto create(@Valid @RequestBody EquipmentRequest body) {
		return service.create(body);
	}

	@PutMapping("/{id}")
	@PreAuthorize("hasRole('ADMIN')")
	public EquipmentDto update(@PathVariable Long id, @Valid @RequestBody EquipmentRequest body) {
		return service.update(id, body);
	}

	@PostMapping("/{id}/stop")
	public EquipmentDto stop(@PathVariable Long id, @Valid @RequestBody StopRequest body) {
		return service.stop(id, body);
	}

	@PostMapping("/{id}/resume")
	public EquipmentDto resume(@PathVariable Long id) {
		return service.resume(id);
	}
}
