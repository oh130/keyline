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
			int bomLineCount, int materialCost) {
	}

	public record BomLineDto(Long partId, String partCode, String partName, PartCategory category, String unit,
			int quantity, int unitCost) {
		public static BomLineDto of(BomItem b) {
			Part p = b.getPart();
			return new BomLineDto(p.getId(), p.getCode(), p.getName(), p.getCategory(), p.getUnit(), b.getQuantity(),
					p.getUnitCost());
		}
	}

	public record ProductDetailDto(ProductDto product, List<BomLineDto> bom, boolean bomLocked) {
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
