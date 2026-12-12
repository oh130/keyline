package com.keyline.auth;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.common.ApiException;
import com.keyline.common.audit.AuditService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

	private final AppUserRepository users;
	private final PasswordEncoder passwordEncoder;
	private final SecurityContextRepository contextRepository;
	private final CurrentUser currentUser;
	private final AuditService audit;

	public AuthController(AppUserRepository users, PasswordEncoder passwordEncoder,
			SecurityContextRepository contextRepository, CurrentUser currentUser, AuditService audit) {
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		this.contextRepository = contextRepository;
		this.currentUser = currentUser;
		this.audit = audit;
	}

	public record LoginRequest(@NotBlank String username, @NotBlank String password) {
	}

	@PostMapping("/login")
	@Transactional
	public UserDto login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		AppUser user = users.findByUsername(body.username().trim())
				.filter(AppUser::isActive)
				.filter(u -> passwordEncoder.matches(body.password(), u.getPasswordHash()))
				// 아이디가 없는지 비밀번호가 틀렸는지 구분해서 알려주지 않는다 (계정 존재 여부 노출 방지)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "LOGIN_FAILED",
						"아이디 또는 비밀번호가 올바르지 않습니다."));

		var auth = UsernamePasswordAuthenticationToken.authenticated(user.getUsername(), null,
				List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())));
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(auth);
		SecurityContextHolder.setContext(context);
		// 세션 고정 공격 방지: 로그인 시 세션 ID를 새로 발급
		request.getSession(true);
		request.changeSessionId();
		contextRepository.saveContext(context, request, response);

		audit.record("LOGIN", "USER", user.getUsername(), null);
		return UserDto.of(user);
	}

	@GetMapping("/me")
	public UserDto me() {
		return UserDto.of(currentUser.get());
	}
}
