package com.keyline.masterdata;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.masterdata.MasterDataDtos.BomUpdateRequest;
import com.keyline.masterdata.MasterDataDtos.PartDto;
import com.keyline.masterdata.MasterDataDtos.PartRequest;
import com.keyline.masterdata.MasterDataDtos.ProductDetailDto;
import com.keyline.masterdata.MasterDataDtos.ProductDto;
import com.keyline.masterdata.MasterDataDtos.ProductRequest;

import jakarta.validation.Valid;

/** 기준정보: 누구나 조회, 수정은 관리자만. */
@RestController
@RequestMapping("/api")
public class MasterDataController {

	private final MasterDataService service;

	public MasterDataController(MasterDataService service) {
		this.service = service;
	}

	@GetMapping("/parts")
	public List<PartDto> parts() {
		return service.listParts();
	}

	@PostMapping("/parts")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public PartDto createPart(@Valid @RequestBody PartRequest body) {
		return service.createPart(body);
	}

	@PutMapping("/parts/{id}")
	@PreAuthorize("hasRole('ADMIN')")
	public PartDto updatePart(@PathVariable Long id, @Valid @RequestBody PartRequest body) {
		return service.updatePart(id, body);
	}

	@GetMapping("/products")
	public List<ProductDto> products() {
		return service.listProducts();
	}

	@GetMapping("/products/{id}")
	public ProductDetailDto product(@PathVariable Long id) {
		return service.getProduct(id);
	}

	@PostMapping("/products")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public ProductDto createProduct(@Valid @RequestBody ProductRequest body) {
		return service.createProduct(body);
	}

	@PutMapping("/products/{id}")
	@PreAuthorize("hasRole('ADMIN')")
	public ProductDto updateProduct(@PathVariable Long id, @Valid @RequestBody ProductRequest body) {
		return service.updateProduct(id, body);
	}

	@PutMapping("/products/{id}/bom")
	@PreAuthorize("hasRole('ADMIN')")
	public ProductDetailDto replaceBom(@PathVariable Long id, @Valid @RequestBody BomUpdateRequest body) {
		return service.replaceBom(id, body.lines());
	}

	@PutMapping("/products/{id}/routing")
	@PreAuthorize("hasRole('ADMIN')")
	public ProductDetailDto replaceRouting(@PathVariable Long id,
			@Valid @RequestBody MasterDataDtos.RoutingUpdateRequest body) {
		return service.replaceRouting(id, body.steps());
	}
}
