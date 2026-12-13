package com.keyline.inventory;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.common.PageResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/inventory")
public class InventoryController {

	private final InventoryService service;
	private final StockQueryService stockQuery;
	private final LotRepository lots;
	private final StockMovementRepository movements;

	public InventoryController(InventoryService service, StockQueryService stockQuery, LotRepository lots,
			StockMovementRepository movements) {
		this.service = service;
		this.stockQuery = stockQuery;
		this.lots = lots;
		this.movements = movements;
	}

	public record LotDto(Long id, String lotNo, Long partId, String partCode, String partName, String unit,
			String supplier, LocalDateTime receivedAt, int receivedQty, int remainingQty, LotStatus status,
			String holdReason) {
		public static LotDto of(Lot l) {
			return new LotDto(l.getId(), l.getLotNo(), l.getPart().getId(), l.getPart().getCode(),
					l.getPart().getName(), l.getPart().getUnit(), l.getSupplier(), l.getReceivedAt(),
					l.getReceivedQty(), l.getRemainingQty(), l.getStatus(), l.getHoldReason());
		}
	}

	public record MovementDto(Long id, LocalDateTime createdAt, MovementType type, String partCode,
			String partName, String lotNo, int quantity, int lotBalanceAfter, String refType, String refNo,
			String note, String createdBy) {
		static MovementDto of(StockMovement m) {
			return new MovementDto(m.getId(), m.getCreatedAt(), m.getType(), m.getPart().getCode(),
					m.getPart().getName(), m.getLot().getLotNo(), m.getQuantity(), m.getLotBalanceAfter(),
					m.getRefType(), m.getRefNo(), m.getNote(), m.getCreatedBy());
		}
	}

	public record ReceiptRequest(@NotNull Long partId, @Min(1) int quantity, @Size(max = 50) String supplier,
			@Size(max = 40) String lotNo, @Size(max = 200) String note) {
	}

	public record AdjustRequest(int delta, @NotBlank @Size(max = 200) String reason) {
	}

	public record HoldRequest(@NotBlank @Size(max = 200) String reason) {
	}

	@GetMapping("/stock")
	public List<StockQueryService.StockRow> stock() {
		return stockQuery.stock();
	}

	@GetMapping("/lots")
	@Transactional(readOnly = true)
	public List<LotDto> lots(@RequestParam(required = false) Long partId) {
		List<Lot> list = partId == null ? lots.findAllWithPart() : lots.findByPartId(partId);
		return list.stream().map(LotDto::of).toList();
	}

	@GetMapping("/movements")
	@Transactional(readOnly = true)
	public PageResponse<MovementDto> movements(@RequestParam(required = false) Long partId,
			@RequestParam(required = false) MovementType type,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
		return PageResponse.of(movements.search(partId, type, PageRequest.of(page, Math.min(size, 200)))
				.map(MovementDto::of));
	}

	@PostMapping("/receipts")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	@Transactional
	@ResponseStatus(HttpStatus.CREATED)
	public LotDto receive(@Valid @RequestBody ReceiptRequest body) {
		return LotDto.of(service.receive(body.partId(), body.quantity(), body.supplier(), body.lotNo(), body.note()));
	}

	@PostMapping("/lots/{id}/adjust")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	@Transactional
	public LotDto adjust(@PathVariable Long id, @Valid @RequestBody AdjustRequest body) {
		return LotDto.of(service.adjust(id, body.delta(), body.reason()));
	}

	@PostMapping("/lots/{id}/hold")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	@Transactional
	public LotDto hold(@PathVariable Long id, @Valid @RequestBody HoldRequest body) {
		return LotDto.of(service.hold(id, body.reason()));
	}

	@PostMapping("/lots/{id}/release")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	@Transactional
	public LotDto release(@PathVariable Long id) {
		return LotDto.of(service.release(id));
	}
}
