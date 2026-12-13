package com.keyline.masterdata;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.ApiException;
import com.keyline.common.audit.AuditService;
import com.keyline.masterdata.MasterDataDtos.BomLineDto;
import com.keyline.masterdata.MasterDataDtos.BomLineRequest;
import com.keyline.masterdata.MasterDataDtos.PartDto;
import com.keyline.masterdata.MasterDataDtos.PartRequest;
import com.keyline.masterdata.MasterDataDtos.ProductDetailDto;
import com.keyline.masterdata.MasterDataDtos.ProductDto;
import com.keyline.masterdata.MasterDataDtos.ProductRequest;
import com.keyline.production.WorkOrderRepository;
import com.keyline.production.WorkOrderStatus;

@Service
@Transactional(readOnly = true)
public class MasterDataService {

	private final PartRepository parts;
	private final ProductRepository products;
	private final BomItemRepository bomItems;
	private final WorkOrderRepository workOrders;
	private final AuditService audit;

	public MasterDataService(PartRepository parts, ProductRepository products, BomItemRepository bomItems,
			WorkOrderRepository workOrders, AuditService audit) {
		this.parts = parts;
		this.products = products;
		this.bomItems = bomItems;
		this.workOrders = workOrders;
		this.audit = audit;
	}

	// ----- 부품 -----

	public List<PartDto> listParts() {
		return parts.findAllByOrderByCodeAsc().stream().map(PartDto::of).toList();
	}

	@Transactional
	public PartDto createPart(PartRequest r) {
		String code = r.code().trim().toUpperCase();
		if (parts.existsByCode(code)) {
			throw ApiException.conflict("DUPLICATE_CODE", "이미 있는 부품 코드입니다: " + code);
		}
		Part part = parts.save(new Part(code, r.name().trim(), r.category(), r.unit().trim(), r.safetyStock(),
				r.unitCost(), blankToNull(r.defaultSupplier())));
		audit.record("PART_CREATE", "PART", code, part.getName());
		return PartDto.of(part);
	}

	@Transactional
	public PartDto updatePart(Long id, PartRequest r) {
		Part part = parts.findById(id).orElseThrow(() -> ApiException.notFound("부품"));
		part.update(r.name().trim(), r.category(), r.unit().trim(), r.safetyStock(), r.unitCost(),
				blankToNull(r.defaultSupplier()), r.active() == null || r.active());
		audit.record("PART_UPDATE", "PART", part.getCode(), "안전재고 " + r.safetyStock());
		return PartDto.of(part);
	}

	// ----- 제품 / BOM -----

	public List<ProductDto> listProducts() {
		Map<Long, List<BomItem>> bomByProduct = bomItems.findAllWithParts().stream()
				.collect(Collectors.groupingBy(b -> b.getProduct().getId()));
		return products.findAllByOrderByCodeAsc().stream()
				.map(p -> toDto(p, bomByProduct.getOrDefault(p.getId(), List.of())))
				.toList();
	}

	public ProductDetailDto getProduct(Long id) {
		Product product = products.findById(id).orElseThrow(() -> ApiException.notFound("제품"));
		List<BomItem> bom = bomItems.findByProductId(id);
		return new ProductDetailDto(toDto(product, bom), bom.stream().map(BomLineDto::of).toList(),
				isBomLocked(id));
	}

	@Transactional
	public ProductDto createProduct(ProductRequest r) {
		String code = r.code().trim().toUpperCase();
		if (products.existsByCode(code)) {
			throw ApiException.conflict("DUPLICATE_CODE", "이미 있는 제품 코드입니다: " + code);
		}
		Product product = products.save(new Product(code, r.name().trim(), blankToNull(r.description()), r.price()));
		audit.record("PRODUCT_CREATE", "PRODUCT", code, product.getName());
		return toDto(product, List.of());
	}

	@Transactional
	public ProductDto updateProduct(Long id, ProductRequest r) {
		Product product = products.findById(id).orElseThrow(() -> ApiException.notFound("제품"));
		product.update(r.name().trim(), blankToNull(r.description()), r.price(), r.active() == null || r.active());
		audit.record("PRODUCT_UPDATE", "PRODUCT", product.getCode(), product.getName());
		return toDto(product, bomItems.findByProductId(id));
	}

	/**
	 * BOM을 통째로 교체한다.
	 * 진행 중인 작업 지시는 현재 BOM으로 필요 자재를 계산하므로, 그런 작업 지시가 있으면 수정을 막는다.
	 */
	@Transactional
	public ProductDetailDto replaceBom(Long productId, List<BomLineRequest> lines) {
		Product product = products.findById(productId).orElseThrow(() -> ApiException.notFound("제품"));
		if (isBomLocked(productId)) {
			throw ApiException.conflict("BOM_LOCKED", "진행 중인 작업 지시가 있어 BOM을 수정할 수 없습니다. 작업 지시를 먼저 완료하거나 취소하세요.");
		}
		Set<Long> seen = new HashSet<>();
		for (BomLineRequest line : lines) {
			if (!seen.add(line.partId())) {
				throw ApiException.badRequest("DUPLICATE_PART", "같은 부품이 BOM에 두 번 들어갈 수 없습니다.");
			}
		}
		bomItems.deleteByProductId(productId);
		bomItems.flush();
		for (BomLineRequest line : lines) {
			Part part = parts.findById(line.partId()).orElseThrow(() -> ApiException.notFound("부품"));
			bomItems.save(new BomItem(product, part, line.quantity()));
		}
		audit.record("BOM_UPDATE", "PRODUCT", product.getCode(), lines.size() + "개 부품");
		return getProduct(productId);
	}

	private boolean isBomLocked(Long productId) {
		return workOrders.existsByProductIdAndStatusIn(productId, WorkOrderStatus.OPEN_STATUSES);
	}

	private static ProductDto toDto(Product p, List<BomItem> bom) {
		int materialCost = bom.stream().mapToInt(b -> b.getQuantity() * b.getPart().getUnitCost()).sum();
		return new ProductDto(p.getId(), p.getCode(), p.getName(), p.getDescription(), p.getPrice(), p.isActive(),
				bom.size(), materialCost);
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.trim();
	}
}
