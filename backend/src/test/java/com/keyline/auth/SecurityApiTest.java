package com.keyline.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import com.keyline.support.Fixtures;

/** 세션 로그인과 역할별 권한이 HTTP 수준에서 지켜지는지 확인한다. */
@SpringBootTest(properties = {"keyline.seed.enabled=false",
		"spring.datasource.url=jdbc:h2:mem:security;DB_CLOSE_DELAY=-1"})
@AutoConfigureMockMvc
class SecurityApiTest {

	@Autowired
	MockMvc mvc;
	@Autowired
	Fixtures fx;

	private MockHttpSession login(AppUser u) throws Exception {
		MockHttpSession session = new MockHttpSession();
		mvc.perform(post("/api/auth/login").session(session).contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"" + u.getUsername() + "\",\"password\":\"password1\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.role").value(u.getRole().name()));
		return session;
	}

	@Test
	void 로그인하지_않으면_API는_401() throws Exception {
		mvc.perform(get("/api/dashboard")).andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
	}

	@Test
	void 비밀번호가_틀리면_로그인_실패() throws Exception {
		AppUser u = fx.user(Role.WORKER);
		mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"" + u.getUsername() + "\",\"password\":\"wrong\"}"))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.code").value("LOGIN_FAILED"));
	}

	@Test
	void 로그인하면_세션으로_내_정보를_조회한다() throws Exception {
		AppUser u = fx.user(Role.MANAGER);
		MockHttpSession session = login(u);
		mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk())
				.andExpect(jsonPath("$.username").value(u.getUsername()));
	}

	@Test
	void 작업자는_주문을_볼_수_없고_기준정보를_수정할_수_없다() throws Exception {
		MockHttpSession session = login(fx.user(Role.WORKER));
		mvc.perform(get("/api/orders").session(session)).andExpect(status().isForbidden());
		mvc.perform(post("/api/parts").session(session).contentType(MediaType.APPLICATION_JSON)
				.content("{\"code\":\"X1\",\"name\":\"x\",\"category\":\"SWITCH\",\"unit\":\"EA\",\"safetyStock\":0,\"unitCost\":0}"))
				.andExpect(status().isForbidden());
		// 조회는 가능
		mvc.perform(get("/api/parts").session(session)).andExpect(status().isOk());
	}

	@Test
	void 생산담당은_감사로그와_사용자관리에_접근할_수_없다() throws Exception {
		MockHttpSession session = login(fx.user(Role.MANAGER));
		mvc.perform(get("/api/audit-logs").session(session)).andExpect(status().isForbidden());
		mvc.perform(get("/api/users").session(session)).andExpect(status().isForbidden());
	}

	@Test
	void 관리자는_감사로그를_볼_수_있다() throws Exception {
		MockHttpSession session = login(fx.user(Role.ADMIN));
		mvc.perform(get("/api/audit-logs").session(session)).andExpect(status().isOk())
				.andExpect(jsonPath("$.content").isArray());
	}
}
