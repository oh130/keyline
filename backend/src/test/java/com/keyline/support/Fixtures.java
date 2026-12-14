package com.keyline.support;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.keyline.auth.AppUser;
import com.keyline.auth.AppUserRepository;
import com.keyline.auth.Role;
import com.keyline.masterdata.BomItem;
import com.keyline.masterdata.BomItemRepository;
import com.keyline.masterdata.Part;
import com.keyline.masterdata.PartCategory;
import com.keyline.masterdata.PartRepository;
import com.keyline.masterdata.Product;
import com.keyline.masterdata.ProductRepository;

/**
 * 테스트 데이터 도우미. 테스트끼리 DB를 공유하므로 코드에 일련번호를 붙여 서로 겹치지 않게 한다.
 */
@Component
public class Fixtures {

	private static final AtomicInteger SEQ = new AtomicInteger();

	private final AppUserRepository users;
	private final PasswordEncoder encoder;
	private final PartRepository parts;
	private final ProductRepository products;
	private final BomItemRepository bomItems;

	public Fixtures(AppUserRepository users, PasswordEncoder encoder, PartRepository parts,
			ProductRepository products, BomItemRepository bomItems) {
		this.users = users;
		this.encoder = encoder;
		this.parts = parts;
		this.products = products;
		this.bomItems = bomItems;
	}

	public AppUser user(Role role) {
		String name = role.name().toLowerCase() + SEQ.incrementAndGet();
		return users.save(new AppUser(name, encoder.encode("password1"), name, role, LocalDateTime.now()));
	}

	public Part part(String prefix) {
		return parts.save(new Part(prefix + "-" + SEQ.incrementAndGet(), prefix + " 부품", PartCategory.SWITCH, "EA",
				0, 100, "테스트공급"));
	}

	public Product product(Map<Part, Integer> bom) {
		Product p = products.save(new Product("P" + SEQ.incrementAndGet(), "테스트 제품", null, 10000));
		bom.forEach((part, qty) -> bomItems.save(new BomItem(p, part, qty)));
		return p;
	}

	/** 이후 서비스 호출을 이 사용자로 실행한다. */
	public void loginAs(AppUser u) {
		SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
				u.getUsername(), null, List.of(new SimpleGrantedAuthority("ROLE_" + u.getRole().name()))));
	}
}
