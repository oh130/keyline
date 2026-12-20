package com.keyline.dashboard;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.dashboard.DashboardService.Dashboard;
import com.keyline.dashboard.DashboardService.Quality;

@RestController
@RequestMapping("/api")
public class DashboardController {

	private final DashboardService service;
	private final OeeService oee;

	public DashboardController(DashboardService service, OeeService oee) {
		this.service = service;
		this.oee = oee;
	}

	@GetMapping("/oee")
	public OeeService.OeeReport oee(@RequestParam(defaultValue = "7") int days) {
		return oee.report(Math.max(1, Math.min(days, 90)));
	}

	@GetMapping("/dashboard")
	public Dashboard dashboard() {
		return service.dashboard();
	}

	@GetMapping("/quality")
	public Quality quality(@RequestParam(defaultValue = "30") int days) {
		return service.quality(Math.max(1, Math.min(days, 365)));
	}
}
