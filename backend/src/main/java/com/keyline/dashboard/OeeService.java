package com.keyline.dashboard;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.keyline.common.TimeProvider;
import com.keyline.equipment.Downtime;
import com.keyline.equipment.DowntimeReason;
import com.keyline.equipment.DowntimeRepository;
import com.keyline.equipment.Equipment;
import com.keyline.equipment.EquipmentRepository;
import com.keyline.equipment.EquipmentStatus;
import com.keyline.masterdata.StepType;
import com.keyline.production.InspectionRepository;
import com.keyline.production.OperationRecord;
import com.keyline.production.OperationRecordRepository;

/**
 * OEE(Overall Equipment Effectiveness, 설비 종합 효율) 계산.
 *
 *   OEE = 가동률(Availability) × 성능(Performance) × 품질(Quality)
 *
 *   계획 시간       그날 그 설비의 첫 작업 시작 ~ 마지막 작업 끝 (정지 포함, 근무 09:00~18:00 안에서).
 *                  작은 작업장은 설비를 하루 종일 돌리지 않는다. 일감이 없어 비워 둔 시간은 '계획 정지'라서 손실로 치지 않는다.
 *                  작업 시작 시각은 따로 기록하지 않으므로 "완료 시각 − 표준 시간"으로 본다.
 *   가동 시간       계획 시간 − 비가동(정지) 시간
 *   가동률          가동 시간 ÷ 계획 시간                    → 멈춰서 잃은 시간
 *   성능            (처리 수량 × 표준 시간) ÷ 가동 시간       → 돌긴 했지만 느려서(작업 사이 공백 포함) 잃은 시간
 *   품질            양품 수 ÷ 처리 수량                       → 만들었지만 불량이라 잃은 시간
 *
 * 양품 판정(학습용 단순화): 조립 설비에서 만든 유닛이 이후 검사에서 한 번이라도 불합격하면 그 조립 실적은 불량으로 본다.
 * 검사·포장 같은 다른 설비의 실적은 모두 양품으로 센다. 검사기는 불량을 '찾아낸' 것이지 만든 게 아니기 때문이다.
 *
 * 현업 MES는 설비 PLC 신호로 실제 사이클 타임과 미세 정지까지 잡지만, 여기서는 작업자가 누른 공정 완료 기록과
 * 정지/재가동 기록만으로 같은 공식을 계산한다.
 */
@Service
@Transactional(readOnly = true)
public class OeeService {

	static final LocalTime SHIFT_START = LocalTime.of(9, 0);
	static final LocalTime SHIFT_END = LocalTime.of(18, 0);

	private final EquipmentRepository equipments;
	private final DowntimeRepository downtimes;
	private final OperationRecordRepository operations;
	private final InspectionRepository inspections;
	private final TimeProvider time;

	public OeeService(EquipmentRepository equipments, DowntimeRepository downtimes,
			OperationRecordRepository operations, InspectionRepository inspections, TimeProvider time) {
		this.equipments = equipments;
		this.downtimes = downtimes;
		this.operations = operations;
		this.inspections = inspections;
		this.time = time;
	}

	/** 비율은 모두 % (0~100). 계산할 수 없으면 null */
	public record OeeDay(LocalDate date, Double oee, Double availability, Double performance, Double quality,
			int count, long downMinutes) {
	}

	/**
	 * 시간 분해(분): 계획 시간 = 비가동 + 속도 손실 + 품질 손실 + 가치 시간.
	 * 가치 시간(fullyProductive)은 "양품만 표준 속도로 만들었다면 걸렸을 시간"이다. 가치 시간 ÷ 계획 시간 = OEE.
	 */
	public record TimeBreakdown(long plannedMinutes, long downMinutes, long speedLossMinutes, long qualityLossMinutes,
			long fullyProductiveMinutes) {
	}

	public record EquipmentOee(Long equipmentId, String code, String name, EquipmentStatus status, Double oee,
			Double availability, Double performance, Double quality, int count, int good, int plannedDays,
			TimeBreakdown time, Map<DowntimeReason, Long> downtimeByReason, List<OeeDay> daily) {
	}

	public record OeeReport(int days, LocalTime shiftStart, LocalTime shiftEnd, Double averageOee,
			List<EquipmentOee> equipment) {
	}

	public OeeReport report(int days) {
		LocalDateTime now = time.now();
		LocalDate today = now.toLocalDate();
		LocalDate firstDay = today.minusDays(days - 1L);
		LocalDateTime from = firstDay.atStartOfDay();

		List<OperationRecord> records = operations.findSince(from);
		List<Downtime> downs = downtimes.findOverlapping(from);
		Set<Long> failedUnits = inspections.findAllOrdered().stream().filter(i -> !i.isPassed())
				.map(i -> i.getUnit().getId()).collect(Collectors.toSet());

		Map<Long, List<OperationRecord>> recordsByEq = records.stream()
				.collect(Collectors.groupingBy(r -> r.getEquipment().getId()));
		Map<Long, List<Downtime>> downsByEq = downs.stream()
				.collect(Collectors.groupingBy(d -> d.getEquipment().getId()));

		List<EquipmentOee> result = new ArrayList<>();
		for (Equipment eq : equipments.findAllByOrderByCodeAsc()) {
			if (!eq.isActive()) {
				continue;
			}
			result.add(forEquipment(eq, recordsByEq.getOrDefault(eq.getId(), List.of()),
					downsByEq.getOrDefault(eq.getId(), List.of()), failedUnits, firstDay, today, now));
		}
		List<Double> oees = result.stream().map(EquipmentOee::oee).filter(java.util.Objects::nonNull).toList();
		Double avg = oees.isEmpty() ? null : round1(oees.stream().mapToDouble(Double::doubleValue).average().orElse(0));
		return new OeeReport(days, SHIFT_START, SHIFT_END, avg, result);
	}

	private EquipmentOee forEquipment(Equipment eq, List<OperationRecord> records, List<Downtime> downs,
			Set<Long> failedUnits, LocalDate firstDay, LocalDate today, LocalDateTime now) {
		long planned = 0, down = 0, std = 0, goodStd = 0;
		int count = 0, good = 0, plannedDays = 0;
		Map<DowntimeReason, Long> byReason = new EnumMap<>(DowntimeReason.class);
		List<OeeDay> daily = new ArrayList<>();

		Map<LocalDate, List<OperationRecord>> recordsByDay = records.stream()
				.collect(Collectors.groupingBy(r -> r.getCompletedAt().toLocalDate()));

		for (LocalDate d = firstDay; !d.isAfter(today); d = d.plusDays(1)) {
			LocalDateTime shiftStart = d.atTime(SHIFT_START);
			LocalDateTime shiftEnd = min(d.atTime(SHIFT_END), now);
			if (!shiftEnd.isAfter(shiftStart)) {
				daily.add(new OeeDay(d, null, null, null, null, 0, 0));
				continue;
			}
			List<OperationRecord> dayRecords = recordsByDay.getOrDefault(d, List.of()).stream()
					.filter(r -> r.getCompletedAt().isAfter(shiftStart) && !r.getCompletedAt().isAfter(shiftEnd)).toList();

			// 계획 시간 창: 작업(완료 − 표준 시간 ~ 완료)과 정지 구간을 모두 덮는 가장 이른 시각 ~ 가장 늦은 시각
			LocalDateTime start = null, end = null;
			for (OperationRecord r : dayRecords) {
				start = earlier(start, r.getCompletedAt().minusSeconds(r.getStandardSeconds()));
				end = later(end, r.getCompletedAt());
			}
			for (Downtime dt : downs) {
				LocalDateTime ds = dt.getStartedAt(), de = dt.getEndedAt() != null ? dt.getEndedAt() : now;
				if (overlapSeconds(ds, de, shiftStart, shiftEnd) > 0) {
					start = earlier(start, ds);
					end = later(end, de);
				}
			}
			if (start == null) {
				daily.add(new OeeDay(d, null, null, null, null, 0, 0)); // 가동 계획 없음
				continue;
			}
			start = later(start, shiftStart);
			end = min(end, shiftEnd);
			if (!end.isAfter(start)) {
				daily.add(new OeeDay(d, null, null, null, null, 0, 0));
				continue;
			}

			long dayDown = 0;
			Map<DowntimeReason, Long> dayReason = new HashMap<>();
			for (Downtime dt : downs) {
				long s = overlapSeconds(dt.getStartedAt(), dt.getEndedAt() != null ? dt.getEndedAt() : now, start, end);
				if (s > 0) {
					dayDown += s;
					dayReason.merge(dt.getReason(), s, Long::sum);
				}
			}
			long dayPlanned = Duration.between(start, end).toSeconds();
			long dayStd = 0, dayGoodStd = 0;
			int dayGood = 0;
			for (OperationRecord r : dayRecords) {
				dayStd += r.getStandardSeconds();
				if (isGood(r, failedUnits)) {
					dayGood++;
					dayGoodStd += r.getStandardSeconds();
				}
			}
			Ratios dr = ratios(dayPlanned, dayDown, dayStd, dayRecords.size(), dayGood);
			daily.add(new OeeDay(d, dr.oee, dr.a, dr.p, dr.q, dayRecords.size(), dayDown / 60));

			plannedDays++;
			planned += dayPlanned;
			down += dayDown;
			std += dayStd;
			goodStd += dayGoodStd;
			count += dayRecords.size();
			good += dayGood;
			dayReason.forEach((k, v) -> byReason.merge(k, v, Long::sum));
		}

		Ratios r = ratios(planned, down, std, count, good);
		long run = planned - down;
		// 표준 시간 합이 가동 시간보다 크면(표준 시간을 넉넉히 잡은 경우) 성능은 100%로 보고,
		// 가동 시간을 양품·불량 비율대로 나눈다
		long speedLoss = Math.max(0, run - std);
		long effective = Math.min(run, std);
		long qualityLoss = std == 0 ? 0 : Math.round((double) (std - goodStd) * effective / std);
		long productive = effective - qualityLoss;
		Map<DowntimeReason, Long> byReasonMinutes = new EnumMap<>(DowntimeReason.class);
		byReason.forEach((k, v) -> byReasonMinutes.put(k, v / 60));
		return new EquipmentOee(eq.getId(), eq.getCode(), eq.getName(), eq.getStatus(), r.oee, r.a, r.p, r.q, count,
				good, plannedDays, new TimeBreakdown(planned / 60, down / 60, speedLoss / 60, qualityLoss / 60,
						productive / 60),
				byReasonMinutes, daily);
	}

	private static boolean isGood(OperationRecord r, Set<Long> failedUnits) {
		return r.getStepType() != StepType.ASSEMBLY || !failedUnits.contains(r.getUnit().getId());
	}

	private record Ratios(Double oee, Double a, Double p, Double q) {
	}

	private static Ratios ratios(long planned, long down, long std, int count, int good) {
		if (planned <= 0) {
			return new Ratios(null, null, null, null);
		}
		long run = planned - down;
		double a = (double) run / planned;
		double p = run <= 0 ? 0 : Math.min(1.0, (double) std / run);
		Double q = count == 0 ? null : (double) good / count;
		double oee = a * p * (q == null ? 1.0 : q);
		return new Ratios(round1(oee * 100), round1(a * 100), round1(p * 100), q == null ? null : round1(q * 100));
	}

	private static long overlapSeconds(LocalDateTime s1, LocalDateTime e1, LocalDateTime s2, LocalDateTime e2) {
		LocalDateTime s = s1.isAfter(s2) ? s1 : s2;
		LocalDateTime e = e1.isBefore(e2) ? e1 : e2;
		return e.isAfter(s) ? Duration.between(s, e).toSeconds() : 0;
	}

	private static LocalDateTime min(LocalDateTime a, LocalDateTime b) {
		return a.isBefore(b) ? a : b;
	}

	private static LocalDateTime earlier(LocalDateTime current, LocalDateTime t) {
		return current == null || t.isBefore(current) ? t : current;
	}

	private static LocalDateTime later(LocalDateTime current, LocalDateTime t) {
		return current == null || t.isAfter(current) ? t : current;
	}

	private static double round1(double v) {
		return Math.round(v * 10) / 10.0;
	}
}
