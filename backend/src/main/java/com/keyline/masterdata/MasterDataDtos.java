package com.keyline.masterdata;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class MasterDataDtos {

	private MasterDataDtos() {
	}

	public record PartDto(Long id, String code, String name, PartCategory category, String unit, int safetyStock,
			int unitCost, String defaultSupplier, boolean active) {
		public static PartDto of(Part p) {
			return new PartDto(p.getId(), p.getCode(), p.getName(), p.getCategory(), p.getUnit(), p.getSafetyStock(),
					p.getUnitCost(), p.getDefaultSupplier(), p.isActive());
		}
	}

	public record PartRequest(
			@NotBlank @Size(max = 30) String code,
			@NotBlank @Size(max = 80) String name,
			@NotNull PartCategory category,
			@NotBlank @Size(max = 10) String unit,
			@Min(0) int safetyStock,
			@Min(0) int unitCost,
			@Size(max = 50) String defaultSupplier,
			Boolean active) {
	}

	public record ProductDto(Long id, String code, String name, String description, int price, boolean active,
			int bomLineCount, int materialCost, int routingStepCount) {
	}

	public record RoutingStepDto(Long id, int seq, String name, StepType type, Long equipmentId, String equipmentCode,
			String equipmentName, int standardSeconds) {
		public static RoutingStepDto of(RoutingStep r) {
			return new RoutingStepDto(r.getId(), r.getSeq(), r.getName(), r.getType(), r.getEquipment().getId(),
					r.getEquipment().getCode(), r.getEquipment().getName(), r.getStandardSeconds());
		}
	}

	/** 라우팅 한 줄 요청. 순번(seq)은 보낸 순서대로 서버가 10, 20, 30 …으로 매긴다. */
	public record RoutingStepRequest(@NotBlank @Size(max = 40) String name, @NotNull StepType type,
			@NotNull Long equipmentId, @Min(1) @jakarta.validation.constraints.Max(86400) int standardSeconds) {
	}

	public record RoutingUpdateRequest(@NotNull @Valid List<RoutingStepRequest> steps) {
	}

	public record BomLineDto(Long partId, String partCode, String partName, PartCategory category, String unit,
			int quantity, int unitCost) {
		public static BomLineDto of(BomItem b) {
			Part p = b.getPart();
			return new BomLineDto(p.getId(), p.getCode(), p.getName(), p.getCategory(), p.getUnit(), b.getQuantity(),
					p.getUnitCost());
		}
	}

	public record ProductDetailDto(ProductDto product, List<BomLineDto> bom, boolean bomLocked,
			List<RoutingStepDto> routing, boolean routingLocked) {
	}

	public record ProductRequest(
			@NotBlank @Size(max = 30) String code,
			@NotBlank @Size(max = 80) String name,
			@Size(max = 300) String description,
			@Min(0) int price,
			Boolean active) {
	}

	public record BomLineRequest(@NotNull Long partId, @Min(1) int quantity) {
	}

	public record BomUpdateRequest(@NotNull @Valid List<BomLineRequest> lines) {
	}
}
