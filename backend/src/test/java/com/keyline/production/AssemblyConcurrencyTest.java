package com.keyline.production;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.core.context.SecurityContextHolder;

import com.keyline.auth.AppUser;
import com.keyline.auth.Role;
import com.keyline.common.ApiException;
import com.keyline.inventory.InventoryService;
import com.keyline.inventory.Lot;
import com.keyline.inventory.LotRepository;
import com.keyline.inventory.StockMovementRepository;
import com.keyline.masterdata.Part;
import com.keyline.masterdata.Product;
import com.keyline.production.ProductionDtos.CreateWorkOrderRequest;
import com.keyline.support.Fixtures;

/**
 * 동시 요청에서도 재고·수량 규칙이 깨지지 않는지 검증한다.
 * 실제 스레드 여러 개로 같은 순간에 요청을 보낸다 (테스트 트랜잭션 없이, 실제 커밋으로).
 */
@SpringBootTest(properties = {"keyline.seed.enabled=false",
		"spring.datasource.url=jdbc:h2:mem:concurrency;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000"})
class AssemblyConcurrencyTest {

	@Autowired
	Fixtures fx;
	@Autowired
	InventoryService inventory;
	@Autowired
	WorkOrderService workOrders;
	@Autowired
	LotRepository lots;
	@Autowired
	StockMovementRepository movements;

	@Test
	void 같은_작업지시에_조립완료가_동시에_들어와도_목표수량을_넘지_않는다() throws Exception {
		AppUser manager = fx.user(Role.MANAGER);
		fx.loginAs(manager);
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 1));
		inventory.receive(sw.getId(), 100, null, null, null);
		Long woId = workOrders.create(new CreateWorkOrderRequest(p.getId(), null, 3, null, null, null)).id();
		workOrders.release(woId);

		List<Outcome> outcomes = runConcurrently(10, manager, () -> workOrders.assemble(woId));

		assertThat(outcomes.stream().filter(Outcome::ok)).hasSize(3);
		assertThat(outcomes.stream().filter(o -> !o.ok()))
				.allSatisfy(o -> assertThat(o.code()).isEqualTo("QUANTITY_REACHED"));
		fx.loginAs(manager);
		assertThat(workOrders.detail(woId).units()).hasSize(3);
	}

	@Test
	void 남은_재고를_두_작업지시가_동시에_가져가려하면_하나만_성공하고_음수재고가_생기지_않는다() throws Exception {
		AppUser manager = fx.user(Role.MANAGER);
		fx.loginAs(manager);
		Part sw = fx.part("SW");
		Product p = fx.product(Map.of(sw, 5));
		Lot lot = inventory.receive(sw.getId(), 10, null, null, null);
		Long wo1 = workOrders.create(new CreateWorkOrderRequest(p.getId(), null, 1, null, null, null)).id();
		Long wo2 = workOrders.create(new CreateWorkOrderRequest(p.getId(), null, 1, null, null, null)).id();
		workOrders.release(wo1);
		workOrders.release(wo2);
		// 승인 뒤 재고가 5개로 줄어든 상황 (파손 등): 두 작업 지시 중 하나만 만들 수 있다
		inventory.adjust(lot.getId(), -5, "파손");

		List<Long> targets = List.of(wo1, wo2);
		List<Outcome> outcomes = new ArrayList<>();
		ExecutorService pool = Executors.newFixedThreadPool(2);
		CountDownLatch start = new CountDownLatch(1);
		List<Future<Outcome>> futures = new ArrayList<>();
		for (Long target : targets) {
			futures.add(pool.submit(task(start, manager, () -> workOrders.assemble(target))));
		}
		start.countDown();
		for (Future<Outcome> f : futures) {
			outcomes.add(f.get());
		}
		pool.shutdown();

		assertThat(outcomes.stream().filter(Outcome::ok)).hasSize(1);
		assertThat(outcomes.stream().filter(o -> !o.ok()))
				.singleElement().satisfies(o -> assertThat(o.code()).isEqualTo("INSUFFICIENT_STOCK"));
		Lot after = lots.findById(lot.getId()).orElseThrow();
		assertThat(after.getRemainingQty()).isZero();
		assertThat(movements.sumQuantityByLotId(lot.getId())).isZero();
	}

	// ---------------- 도우미 ----------------

	record Outcome(boolean ok, String code) {
	}

	private List<Outcome> runConcurrently(int threads, AppUser as, Callable<?> action) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(threads);
		CountDownLatch start = new CountDownLatch(1);
		List<Future<Outcome>> futures = new ArrayList<>();
		for (int i = 0; i < threads; i++) {
			futures.add(pool.submit(task(start, as, action)));
		}
		start.countDown();
		List<Outcome> result = new ArrayList<>();
		for (Future<Outcome> f : futures) {
			result.add(f.get());
		}
		pool.shutdown();
		return result;
	}

	private Callable<Outcome> task(CountDownLatch start, AppUser as, Callable<?> action) {
		return () -> {
			fx.loginAs(as);
			try {
				start.await();
				action.call();
				return new Outcome(true, null);
			} catch (ApiException e) {
				return new Outcome(false, e.getCode());
			} finally {
				SecurityContextHolder.clearContext();
			}
		};
	}
}
