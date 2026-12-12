package com.keyline.auth;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.common.audit.AuditService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/users")
public class UserController {

	private final AppUserRepository users;
	private final PasswordEncoder passwordEncoder;
	private final CurrentUser currentUser;
	private final AuditService audit;
	private final TimeProvider time;

	public UserController(AppUserRepository users, PasswordEncoder passwordEncoder, CurrentUser currentUser,
			AuditService audit, TimeProvider time) {
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		this.currentUser = currentUser;
		this.audit = audit;
		this.time = time;
	}

	@GetMapping
	@PreAuthorize("hasRole('ADMIN')")
	public List<UserDto> list() {
		return users.findAllByOrderByIdAsc().stream().map(UserDto::of).toList();
	}

	/** 작업 지시 담당자 선택용: 생산 담당 이상이 본다. */
	@GetMapping("/workers")
	@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
	public List<UserDto.Brief> workers() {
		return users.findByRoleAndActiveTrueOrderByNameAsc(Role.WORKER).stream().map(UserDto.Brief::of).toList();
	}

	public record CreateUserRequest(
			@NotBlank @Size(min = 3, max = 30) @Pattern(regexp = "^[a-zA-Z0-9_]+$", message = "영문, 숫자, _만 쓸 수 있습니다") String username,
			@NotBlank @Size(min = 6, max = 64) String password,
			@NotBlank @Size(max = 30) String name,
			@NotNull Role role) {
	}

	@PostMapping
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	@Transactional
	public UserDto create(@Valid @RequestBody CreateUserRequest body) {
		if (users.existsByUsername(body.username())) {
			throw ApiException.conflict("DUPLICATE_USERNAME", "이미 사용 중인 아이디입니다.");
		}
		AppUser user = users.save(new AppUser(body.username(), passwordEncoder.encode(body.password()),
				body.name(), body.role(), time.now()));
		audit.record("USER_CREATE", "USER", user.getUsername(), "역할 " + user.getRole());
		return UserDto.of(user);
	}

	public record UpdateUserRequest(@Size(max = 30) String name, Role role, Boolean active,
			@Size(min = 6, max = 64) String password) {
	}

	@PatchMapping("/{id}")
	@PreAuthorize("hasRole('ADMIN')")
	@Transactional
	public UserDto update(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest body) {
		AppUser user = users.findById(id).orElseThrow(() -> ApiException.notFound("사용자"));
		AppUser me = currentUser.get();
		boolean self = me.getId().equals(user.getId());
		if (self && (body.role() != null && body.role() != Role.ADMIN || Boolean.FALSE.equals(body.active()))) {
			// 관리자가 실수로 자기 권한을 없애 아무도 관리 화면에 못 들어가는 상황을 막는다
			throw ApiException.badRequest("SELF_LOCKOUT", "자기 자신의 관리자 권한이나 활성 상태는 바꿀 수 없습니다.");
		}
		StringBuilder changes = new StringBuilder();
		if (body.name() != null && !body.name().isBlank()) {
			user.setName(body.name().trim());
			changes.append("이름 ");
		}
		if (body.role() != null && body.role() != user.getRole()) {
			changes.append("역할 ").append(user.getRole()).append("→").append(body.role()).append(' ');
			user.setRole(body.role());
		}
		if (body.active() != null && body.active() != user.isActive()) {
			user.setActive(body.active());
			changes.append(body.active() ? "활성화 " : "비활성화 ");
		}
		if (body.password() != null && !body.password().isBlank()) {
			user.setPasswordHash(passwordEncoder.encode(body.password()));
			changes.append("비밀번호 재설정 ");
		}
		audit.record("USER_UPDATE", "USER", user.getUsername(), changes.toString().trim());
		return UserDto.of(user);
	}
}
