package com.keyline.production;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import com.keyline.auth.UserDto;
import com.keyline.masterdata.Product;
import com.keyline.order.SalesOrder;
import com.keyline.production.MaterialPlanner.CheckResult;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class ProductionDtos {

	private ProductionDtos() {
	}

	public record ProductRef(Long id, String code, String name) {
		public static ProductRef of(Product p) {
			return new ProductRef(p.getId(), p.getCode(), p.getName());
		}
	}

	/**
	 * 작업 지시 진행 현황.
	 * built: 폐기되지 않은 유닛 수(조립된 것), done: 포장 또는 출하까지 끝난 수
	 */
	public record Progress(int built, int awaitingInspection, int passed, int failed, int done, int shipped,
			int scrapped) {
		public static Progress of(List<Unit> units) {
			int built = 0, awaiting = 0, passed = 0, failed = 0, done = 0, shipped = 0, scrapped = 0;
			for (Unit u : units) {
				switch (u.getStatus()) {
					case ASSEMBLED -> awaiting++;
					case PASSED -> passed++;
					case FAILED -> failed++;
					case PACKED -> done++;
					case SHIPPED -> {
						done++;
						shipped++;
					}
					case SCRAPPED -> scrapped++;
				}
				if (u.getStatus() != UnitStatus.SCRAPPED) {
					built++;
				}
			}
			return new Progress(built, awaiting, passed, failed, done, shipped, scrapped);
		}
	}

	public record WorkOrderSummary(Long id, String woNo, ProductRef product, int quantity, WorkOrderStatus status,
			UserDto.Brief assignee, LocalDate dueDate, Long orderId, String orderNo, String customerName,
			Progress progress, String note, String createdBy, LocalDateTime createdAt, LocalDateTime releasedAt,
			LocalDateTime completedAt) {
		public static WorkOrderSummary of(WorkOrder w, List<Unit> units) {
			SalesOrder o = w.getSalesOrder();
			return new WorkOrderSummary(w.getId(), w.getWoNo(), ProductRef.of(w.getProduct()), w.getQuantity(),
					w.getStatus(), UserDto.Brief.of(w.getAssignee()), w.getDueDate(),
					o == null ? null : o.getId(), o == null ? null : o.getOrderNo(),
					o == null ? null : o.getCustomerName(), Progress.of(units), w.getNote(), w.getCreatedBy(),
					w.getCreatedAt(), w.getReleasedAt(), w.getCompletedAt());
		}
	}

	public record UnitDto(Long id, String serialNo, UnitStatus status, ProductRef product, Long workOrderId,
			String woNo, String orderNo, String assembledBy, LocalDateTime assembledAt, String packedBy,
			LocalDateTime packedAt, LocalDateTime shippedAt, int reworkCount, DefectType lastDefect,
			String lastInspectionNote) {
		public static UnitDto of(Unit u, Inspection lastInspection) {
			WorkOrder w = u.getWorkOrder();
			SalesOrder o = w.getSalesOrder();
			boolean failedLast = lastInspection != null && !lastInspection.isPassed();
			return new UnitDto(u.getId(), u.getSerialNo(), u.getStatus(), ProductRef.of(u.getProduct()), w.getId(),
					w.getWoNo(), o == null ? null : o.getOrderNo(), u.getAssembledBy(), u.getAssembledAt(),
					u.getPackedBy(), u.getPackedAt(), u.getShippedAt(), u.getReworkCount(),
					failedLast ? lastInspection.getDefectType() : null,
					lastInspection == null ? null : lastInspection.getNote());
		}
	}

	public record WorkOrderDetail(WorkOrderSummary workOrder, CheckResult materials, int remainingToBuild,
			List<UnitDto> units) {
	}

	public record CreateWorkOrderRequest(Long productId, Long salesOrderId,
			@NotNull @Min(1) @Max(500) Integer quantity, Long assigneeId, LocalDate dueDate,
			@Size(max = 300) String note) {
	}

	public record AssignRequest(Long assigneeId) {
	}

	public record InspectionRequest(@NotNull Boolean passed, DefectType defectType, @Size(max = 300) String note) {
	}

	public record NoteRequest(@Size(max = 300) String note) {
	}

	public record InspectionDto(Long id, boolean passed, DefectType defectType, String note, String inspector,
			LocalDateTime inspectedAt) {
		public static InspectionDto of(Inspection i) {
			return new InspectionDto(i.getId(), i.isPassed(), i.getDefectType(), i.getNote(), i.getInspector(),
					i.getInspectedAt());
		}
	}
}
