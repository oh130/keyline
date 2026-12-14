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

	public DashboardController(DashboardService service) {
		this.service = service;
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
