package com.keyline.trace;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.trace.TraceService.LotTrace;
import com.keyline.trace.TraceService.SearchHit;
import com.keyline.trace.TraceService.UnitTrace;

@RestController
@RequestMapping("/api/trace")
public class TraceController {

	private final TraceService service;

	public TraceController(TraceService service) {
		this.service = service;
	}

	@GetMapping("/units/{serial}")
	public UnitTrace unit(@PathVariable String serial) {
		return service.traceUnit(serial);
	}

	@GetMapping("/lots/{lotNo}")
	public LotTrace lot(@PathVariable String lotNo) {
		return service.traceLot(lotNo);
	}

	@GetMapping("/search")
	public List<SearchHit> search(@RequestParam String q) {
		return service.search(q);
	}
}
