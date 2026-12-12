package com.keyline.auth;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;

import jakarta.servlet.http.HttpServletResponse;

/**
 * 세션 기반 인증.
 * - 로그인은 폼 대신 JSON API(/api/auth/login)로 받고, 성공하면 SecurityContext를 HTTP 세션에 저장한다.
 * - 이후 요청은 JSESSIONID 쿠키로 인증된다. 프론트와 API가 같은 출처라 CORS 설정이 필요 없다.
 * - 역할별 권한은 컨트롤러의 @PreAuthorize로 건다.
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

	@Bean
	public PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	@Bean
	public SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

	@Bean
	public SecurityFilterChain filterChain(HttpSecurity http, SecurityContextRepository contextRepository)
			throws Exception {
		http
				// 같은 출처 SPA + SameSite=Lax 세션 쿠키라 다른 사이트에서 오는 POST에는 쿠키가 실리지 않는다.
				// 과제 범위에서는 CSRF 토큰을 따로 주고받지 않는다.
				.csrf(AbstractHttpConfigurer::disable)
				.formLogin(AbstractHttpConfigurer::disable)
				.httpBasic(AbstractHttpConfigurer::disable)
				.securityContext(sc -> sc.securityContextRepository(contextRepository))
				.authorizeHttpRequests(auth -> auth
						.requestMatchers("/api/auth/login").permitAll()
						.requestMatchers("/api/**").authenticated()
						// 정적 파일(React 빌드), Swagger UI는 누구나
						.anyRequest().permitAll())
				.exceptionHandling(ex -> ex
						.authenticationEntryPoint((req, res, e) -> writeError(res, HttpStatus.UNAUTHORIZED,
								"UNAUTHORIZED", "로그인이 필요합니다."))
						.accessDeniedHandler((req, res, e) -> writeError(res, HttpStatus.FORBIDDEN,
								"FORBIDDEN", "이 작업을 할 권한이 없습니다.")))
				.logout(logout -> logout
						.logoutUrl("/api/auth/logout")
						.logoutSuccessHandler((req, res, auth) -> res.setStatus(HttpStatus.NO_CONTENT.value())));
		return http.build();
	}

	private static void writeError(HttpServletResponse res, HttpStatus status, String code, String message)
			throws java.io.IOException {
		res.setStatus(status.value());
		res.setContentType(MediaType.APPLICATION_JSON_VALUE);
		res.setCharacterEncoding("UTF-8");
		res.getWriter().write("{\"code\":\"" + code + "\",\"message\":\"" + message + "\",\"details\":null}");
	}
}
