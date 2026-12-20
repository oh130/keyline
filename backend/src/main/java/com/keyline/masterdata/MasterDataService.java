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
import com.keyline.equipment.Equipment;
import com.keyline.equipment.EquipmentRepository;
import com.keyline.masterdata.MasterDataDtos.BomLineDto;
import com.keyline.masterdata.MasterDataDtos.BomLineRequest;
import com.keyline.masterdata.MasterDataDtos.PartDto;
import com.keyline.masterdata.MasterDataDtos.PartRequest;
import com.keyline.masterdata.MasterDataDtos.ProductDetailDto;
import com.keyline.masterdata.MasterDataDtos.ProductDto;
import com.keyline.masterdata.MasterDataDtos.ProductRequest;
import com.keyline.masterdata.MasterDataDtos.RoutingStepDto;
import com.keyline.masterdata.MasterDataDtos.RoutingStepRequest;
import com.keyline.production.UnitRepository;
import com.keyline.production.UnitStatus;
import com.keyline.production.WorkOrderRepository;
import com.keyline.production.WorkOrderStatus;

@Service
@Transactional(readOnly = true)
public class MasterDataService {

	private final PartRepository parts;
	private final ProductRepository products;
	private final BomItemRepository bomItems;
	private final RoutingStepRepository routingSteps;
	private final EquipmentRepository equipments;
	private final WorkOrderRepository workOrders;
	private final UnitRepository units;
	private final AuditService audit;

	public MasterDataService(PartRepository parts, ProductRepository products, BomItemRepository bomItems,
			RoutingStepRepository routingSteps, EquipmentRepository equipments, WorkOrderRepository workOrders,
			UnitRepository units, AuditService audit) {
		this.parts = parts;
		this.products = products;
		this.bomItems = bomItems;
		this.routingSteps = routingSteps;
		this.equipments = equipments;
		this.workOrders = workOrders;
		this.units = units;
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

	// ----- 제품 / BOM / 라우팅 -----

	public List<ProductDto> listProducts() {
		Map<Long, List<BomItem>> bomByProduct = bomItems.findAllWithParts().stream()
				.collect(Collectors.groupingBy(b -> b.getProduct().getId()));
		Map<Long, Long> stepsByProduct = routingSteps.findAllWithRefs().stream()
				.collect(Collectors.groupingBy(r -> r.getProduct().getId(), Collectors.counting()));
		return products.findAllByOrderByCodeAsc().stream()
				.map(p -> toDto(p, bomByProduct.getOrDefault(p.getId(), List.of()),
						stepsByProduct.getOrDefault(p.getId(), 0L).intValue()))
				.toList();
	}

	public ProductDetailDto getProduct(Long id) {
		Product product = products.findById(id).orElseThrow(() -> ApiException.notFound("제품"));
		List<BomItem> bom = bomItems.findByProductId(id);
		List<RoutingStep> routing = routingSteps.findByProductId(id);
		return new ProductDetailDto(toDto(product, bom, routing.size()), bom.stream().map(BomLineDto::of).toList(),
				isBomLocked(id), routing.stream().map(RoutingStepDto::of).toList(), isRoutingLocked(id));
	}

	@Transactional
	public ProductDto createProduct(ProductRequest r) {
		String code = r.code().trim().toUpperCase();
		if (products.existsByCode(code)) {
			throw ApiException.conflict("DUPLICATE_CODE", "이미 있는 제품 코드입니다: " + code);
		}
		Product product = products.save(new Product(code, r.name().trim(), blankToNull(r.description()), r.price()));
		audit.record("PRODUCT_CREATE", "PRODUCT", code, product.getName());
		return toDto(product, List.of(), 0);
	}

	@Transactional
	public ProductDto updateProduct(Long id, ProductRequest r) {
		Product product = products.findById(id).orElseThrow(() -> ApiException.notFound("제품"));
		product.update(r.name().trim(), blankToNull(r.description()), r.price(), r.active() == null || r.active());
		audit.record("PRODUCT_UPDATE", "PRODUCT", product.getCode(), product.getName());
		return toDto(product, bomItems.findByProductId(id), routingSteps.findByProductId(id).size());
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

	/**
	 * 라우팅을 통째로 교체한다.
	 *
	 * 규칙
	 * - 첫 공정은 조립(ASSEMBLY), 마지막 공정은 포장(PACKING). 둘 다 정확히 한 번.
	 *   (조립에서 부품이 투입되고 시리얼이 생기며, 포장이 끝나야 출하할 수 있으므로)
	 * - 순번은 보낸 순서대로 10, 20, 30 … 으로 매긴다.
	 * - 공정 중간에 있는 유닛이 있으면 수정을 막는다. 유닛은 "지금 몇 번 공정에 있는지"를 순번으로 기억하는데,
	 *   도중에 순서가 바뀌면 그 유닛이 어디에 있는지가 달라져 버리기 때문이다.
	 */
	@Transactional
	public ProductDetailDto replaceRouting(Long productId, List<RoutingStepRequest> steps) {
		Product product = products.findById(productId).orElseThrow(() -> ApiException.notFound("제품"));
		if (isRoutingLocked(productId)) {
			throw ApiException.conflict("ROUTING_LOCKED",
					"공정이 진행 중인 유닛이 있어 라우팅을 수정할 수 없습니다. 진행 중인 유닛을 먼저 포장하거나 폐기하세요.");
		}
		validateRouting(steps);
		routingSteps.deleteByProductId(productId);
		routingSteps.flush();
		int seq = 10;
		for (RoutingStepRequest s : steps) {
			Equipment eq = equipments.findById(s.equipmentId()).orElseThrow(() -> ApiException.notFound("설비"));
			if (!eq.isActive()) {
				throw ApiException.badRequest("EQUIPMENT_INACTIVE", eq.getName() + "은(는) 사용 중지된 설비입니다.");
			}
			routingSteps.save(new RoutingStep(product, seq, s.name().trim(), s.type(), eq, s.standardSeconds()));
			seq += 10;
		}
		audit.record("ROUTING_UPDATE", "PRODUCT", product.getCode(),
				steps.stream().map(RoutingStepRequest::name).collect(Collectors.joining(" → ")));
		return getProduct(productId);
	}

	static void validateRouting(List<RoutingStepRequest> steps) {
		if (steps.size() < 2 || steps.size() > 10) {
			throw ApiException.badRequest("ROUTING_SIZE", "라우팅은 공정 2~10개로 구성해야 합니다.");
		}
		if (steps.get(0).type() != StepType.ASSEMBLY) {
			throw ApiException.badRequest("ROUTING_FIRST", "첫 공정은 조립이어야 합니다. (부품 투입과 시리얼 발급이 여기서 일어납니다)");
		}
		if (steps.get(steps.size() - 1).type() != StepType.PACKING) {
			throw ApiException.badRequest("ROUTING_LAST", "마지막 공정은 포장이어야 합니다.");
		}
		long assembly = steps.stream().filter(s -> s.type() == StepType.ASSEMBLY).count();
		long packing = steps.stream().filter(s -> s.type() == StepType.PACKING).count();
		if (assembly != 1 || packing != 1) {
			throw ApiException.badRequest("ROUTING_DUPLICATE", "조립과 포장 공정은 각각 한 번만 둘 수 있습니다.");
		}
	}

	private boolean isBomLocked(Long productId) {
		return workOrders.existsByProductIdAndStatusIn(productId, WorkOrderStatus.OPEN_STATUSES);
	}

	private boolean isRoutingLocked(Long productId) {
		return units.existsByProductIdAndStatusIn(productId, List.of(UnitStatus.IN_PROCESS, UnitStatus.FAILED));
	}

	private static ProductDto toDto(Product p, List<BomItem> bom, int routingSteps) {
		int materialCost = bom.stream().mapToInt(b -> b.getQuantity() * b.getPart().getUnitCost()).sum();
		return new ProductDto(p.getId(), p.getCode(), p.getName(), p.getDescription(), p.getPrice(), p.isActive(),
				bom.size(), materialCost, routingSteps);
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.trim();
	}
}
