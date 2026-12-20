package com.keyline.equipment;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.ApiException;
import com.keyline.common.TimeProvider;
import com.keyline.common.audit.AuditService;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Service
@Transactional(readOnly = true)
public class EquipmentService {

	private final EquipmentRepository equipments;
	private final DowntimeRepository downtimes;
	private final AuditService audit;
	private final TimeProvider time;

	public EquipmentService(EquipmentRepository equipments, DowntimeRepository downtimes, AuditService audit,
			TimeProvider time) {
		this.equipments = equipments;
		this.downtimes = downtimes;
		this.audit = audit;
		this.time = time;
	}

	public record OpenDowntime(Long id, DowntimeReason reason, String note, LocalDateTime startedAt,
			String reportedBy) {
		static OpenDowntime of(Downtime d) {
			return d == null ? null
					: new OpenDowntime(d.getId(), d.getReason(), d.getNote(), d.getStartedAt(), d.getReportedBy());
		}
	}

	public record EquipmentDto(Long id, String code, String name, String description, EquipmentStatus status,
			boolean active, OpenDowntime downtime) {
		public static EquipmentDto of(Equipment e, Downtime open) {
			return new EquipmentDto(e.getId(), e.getCode(), e.getName(), e.getDescription(), e.getStatus(),
					e.isActive(), OpenDowntime.of(open));
		}
	}

	public record DowntimeDto(Long id, Long equipmentId, String equipmentCode, String equipmentName,
			DowntimeReason reason, String note, LocalDateTime startedAt, LocalDateTime endedAt, long minutes,
			String reportedBy, String resolvedBy) {
	}

	public record EquipmentRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 50) String name,
			@Size(max = 100) String description, Boolean active) {
	}

	public record StopRequest(@NotNull DowntimeReason reason, @Size(max = 200) String note) {
	}

	public List<EquipmentDto> list() {
		Map<Long, Downtime> open = downtimes.findAllOpen().stream()
				.collect(Collectors.toMap(d -> d.getEquipment().getId(), Function.identity()));
		return equipments.findAllByOrderByCodeAsc().stream().map(e -> EquipmentDto.of(e, open.get(e.getId())))
				.toList();
	}

	public List<DowntimeDto> downtimes(int days) {
		LocalDateTime now = time.now();
		LocalDateTime from = now.toLocalDate().minusDays(days - 1L).atStartOfDay();
		return downtimes.findOverlapping(from).stream().map(d -> {
			LocalDateTime end = d.getEndedAt() != null ? d.getEndedAt() : now;
			return new DowntimeDto(d.getId(), d.getEquipment().getId(), d.getEquipment().getCode(),
					d.getEquipment().getName(), d.getReason(), d.getNote(), d.getStartedAt(), d.getEndedAt(),
					java.time.Duration.between(d.getStartedAt(), end).toMinutes(), d.getReportedBy(),
					d.getResolvedBy());
		}).toList();
	}

	@Transactional
	public EquipmentDto create(EquipmentRequest r) {
		String code = r.code().trim().toUpperCase();
		if (equipments.existsByCode(code)) {
			throw ApiException.conflict("DUPLICATE_CODE", "이미 있는 설비 코드입니다: " + code);
		}
		Equipment e = equipments.save(new Equipment(code, r.name().trim(), blankToNull(r.description()), time.now()));
		audit.record("EQUIPMENT_CREATE", "EQUIPMENT", code, e.getName());
		return EquipmentDto.of(e, null);
	}

	@Transactional
	public EquipmentDto update(Long id, EquipmentRequest r) {
		Equipment e = equipments.findById(id).orElseThrow(() -> ApiException.notFound("설비"));
		e.update(r.name().trim(), blankToNull(r.description()), r.active() == null || r.active());
		audit.record("EQUIPMENT_UPDATE", "EQUIPMENT", e.getCode(), e.getName());
		return EquipmentDto.of(e, downtimes.findOpen(id).orElse(null));
	}

	/** 정지: 비가동 기록을 연다. 작업자도 할 수 있다(고장은 현장에서 먼저 안다). */
	@Transactional
	public EquipmentDto stop(Long id, StopRequest r) {
		Equipment e = equipments.findForUpdate(id).orElseThrow(() -> ApiException.notFound("설비"));
		if (e.isDown()) {
			throw ApiException.conflict("ALREADY_DOWN", e.getName() + "은(는) 이미 정지 상태입니다.");
		}
		Downtime d = downtimes.save(new Downtime(e, r.reason(), blankToNull(r.note()), time.now(),
				AuditService.currentUsername()));
		e.changeStatus(EquipmentStatus.DOWN);
		audit.record("EQUIPMENT_STOP", "EQUIPMENT", e.getCode(), r.reason() + (d.getNote() == null ? "" : " / " + d.getNote()));
		return EquipmentDto.of(e, d);
	}

	/** 재가동: 열린 비가동 기록을 닫는다. 닫힌 구간 길이가 OEE의 가동률 손실이 된다. */
	@Transactional
	public EquipmentDto resume(Long id) {
		Equipment e = equipments.findForUpdate(id).orElseThrow(() -> ApiException.notFound("설비"));
		if (!e.isDown()) {
			throw ApiException.conflict("NOT_DOWN", e.getName() + "은(는) 이미 가동 중입니다.");
		}
		downtimes.findOpen(id).ifPresent(d -> d.close(time.now(), AuditService.currentUsername()));
		e.changeStatus(EquipmentStatus.RUNNING);
		audit.record("EQUIPMENT_RESUME", "EQUIPMENT", e.getCode(), null);
		return EquipmentDto.of(e, null);
	}

	/** 공정을 진행하기 전에 호출: 설비가 멈춰 있으면 작업을 막는다. */
	public void ensureRunning(Equipment e) {
		if (e.isDown()) {
			throw ApiException.conflict("EQUIPMENT_DOWN",
					e.getName() + "이(가) 정지 상태라 이 공정을 진행할 수 없습니다. 설비를 재가동한 뒤 다시 시도하세요.");
		}
		if (!e.isActive()) {
			throw ApiException.conflict("EQUIPMENT_INACTIVE", e.getName() + "은(는) 사용 중지된 설비입니다.");
		}
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.trim();
	}
}
