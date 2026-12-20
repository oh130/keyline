import type {
  DefectType, DowntimeReason, EquipmentStatus, LotStatus, MovementType, OrderStatus, PartCategory, Role, StepType, StockState, UnitStatus, WorkOrderStatus,
} from './api/types';

type ChipColor = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info';

export interface Label {
  label: string;
  color: ChipColor;
}

export const ROLE: Record<Role, Label> = {
  ADMIN: { label: '관리자', color: 'secondary' },
  MANAGER: { label: '생산 담당', color: 'primary' },
  WORKER: { label: '작업자', color: 'info' },
};

export const ORDER_STATUS: Record<OrderStatus, Label> = {
  RECEIVED: { label: '접수', color: 'default' },
  IN_PRODUCTION: { label: '생산 중', color: 'primary' },
  READY: { label: '출하 대기', color: 'warning' },
  SHIPPED: { label: '출하 완료', color: 'success' },
  CANCELLED: { label: '취소', color: 'default' },
};

export const WO_STATUS: Record<WorkOrderStatus, Label> = {
  DRAFT: { label: '승인 대기', color: 'default' },
  RELEASED: { label: '승인됨', color: 'info' },
  IN_PROGRESS: { label: '진행 중', color: 'primary' },
  COMPLETED: { label: '완료', color: 'success' },
  CANCELLED: { label: '취소', color: 'default' },
};

export const UNIT_STATUS: Record<UnitStatus, Label> = {
  IN_PROCESS: { label: '공정 중', color: 'primary' },
  FAILED: { label: '불합격', color: 'error' },
  PACKED: { label: '포장 완료', color: 'warning' },
  SHIPPED: { label: '출하', color: 'success' },
  SCRAPPED: { label: '폐기', color: 'default' },
};

export const STEP_TYPE: Record<StepType, { label: string; hint: string }> = {
  ASSEMBLY: { label: '조립', hint: '부품 투입, 시리얼 발급. 첫 공정 고정' },
  PROCESS: { label: '작업', hint: '완료만 기록 (펌웨어 기록 등)' },
  INSPECTION: { label: '검사', hint: '합격/불합격 입력' },
  PACKING: { label: '포장', hint: '끝나면 출하 가능. 마지막 공정 고정' },
};

export const EQUIPMENT_STATUS: Record<EquipmentStatus, Label> = {
  RUNNING: { label: '가동', color: 'success' },
  DOWN: { label: '정지', color: 'error' },
};

export const DOWNTIME_REASON: Record<DowntimeReason, string> = {
  BREAKDOWN: '고장',
  SETUP: '셋업·교체',
  MATERIAL: '자재 대기',
  MAINTENANCE: '점검',
  OTHER: '기타',
};

export const LOT_STATUS: Record<LotStatus, Label> = {
  AVAILABLE: { label: '사용 가능', color: 'success' },
  ON_HOLD: { label: '격리', color: 'error' },
};

export const STOCK_STATE: Record<StockState, Label> = {
  OK: { label: '정상', color: 'success' },
  LOW: { label: '안전재고 미만', color: 'warning' },
  SHORT: { label: '예약 대비 부족', color: 'error' },
};

export const MOVEMENT_TYPE: Record<MovementType, Label> = {
  RECEIPT: { label: '입고', color: 'success' },
  CONSUME: { label: '생산 투입', color: 'primary' },
  ADJUST: { label: '조정', color: 'warning' },
};

export const DEFECT: Record<DefectType, { label: string; hint: string }> = {
  SWITCH_CHATTER: { label: '스위치 채터링', hint: '한 번 눌렀는데 여러 번 입력' },
  KEY_DEAD: { label: '키 무반응', hint: '특정 키 입력 안 됨' },
  SOLDER_DEFECT: { label: '납땜 불량', hint: '브릿지·냉납' },
  LED_FAIL: { label: 'LED 불량', hint: '미점등·색 이상' },
  STAB_RATTLE: { label: '스태빌 잡음', hint: '스페이스바·엔터 덜걱거림' },
  USB_FAIL: { label: 'USB 인식 불가', hint: 'PC에서 장치 인식 안 됨' },
  COSMETIC: { label: '외관 불량', hint: '흠집·찍힘' },
  OTHER: { label: '기타', hint: '메모에 상세 기록' },
};

export const PART_CATEGORY: Record<PartCategory, string> = {
  SWITCH: '스위치',
  KEYCAP: '키캡',
  PCB: 'PCB',
  PLATE: '보강판',
  CASE: '케이스',
  STABILIZER: '스태빌라이저',
  CABLE: '케이블',
  ELECTRONIC: '전자부품',
  HARDWARE: '체결부품',
  PACKAGING: '포장재',
};

/** 감사 로그 action 코드 → 한국어 */
export const AUDIT_ACTION: Record<string, string> = {
  LOGIN: '로그인',
  USER_CREATE: '사용자 등록',
  USER_UPDATE: '사용자 수정',
  PART_CREATE: '부품 등록',
  PART_UPDATE: '부품 수정',
  PRODUCT_CREATE: '제품 등록',
  PRODUCT_UPDATE: '제품 수정',
  BOM_UPDATE: 'BOM 수정',
  STOCK_RECEIVE: '입고',
  STOCK_ADJUST: '재고 조정',
  LOT_HOLD: '로트 격리',
  LOT_RELEASE: '격리 해제',
  ORDER_CREATE: '주문 등록',
  ORDER_CANCEL: '주문 취소',
  ORDER_READY: '출하 준비 완료',
  ORDER_SHIP: '출하',
  WO_CREATE: '작업 지시 생성',
  WO_RELEASE: '작업 지시 승인',
  WO_CANCEL: '작업 지시 취소',
  WO_ASSIGN: '담당자 배정',
  WO_COMPLETE: '작업 지시 완료',
  UNIT_ASSEMBLE: '조립 완료',
  INSPECT_PASS: '검사 합격',
  INSPECT_FAIL: '검사 불합격',
  UNIT_REWORK: '재작업',
  UNIT_SCRAP: '폐기',
  UNIT_PACK: '포장',
  UNIT_PROCESS: '공정 완료',
  ROUTING_UPDATE: '라우팅 수정',
  EQUIPMENT_CREATE: '설비 등록',
  EQUIPMENT_UPDATE: '설비 수정',
  EQUIPMENT_STOP: '설비 정지',
  EQUIPMENT_RESUME: '설비 재가동',
};
