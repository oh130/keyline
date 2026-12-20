// 백엔드 DTO와 1:1로 맞춘 타입. 날짜는 ISO 문자열로 온다.

export type Role = 'ADMIN' | 'MANAGER' | 'WORKER';

export interface User {
  id: number;
  username: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
}

export interface UserBrief {
  id: number;
  username: string;
  name: string;
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

// ---------- 기준정보 ----------

export type PartCategory =
  | 'SWITCH' | 'KEYCAP' | 'PCB' | 'PLATE' | 'CASE' | 'STABILIZER' | 'CABLE' | 'ELECTRONIC' | 'HARDWARE' | 'PACKAGING';

export interface Part {
  id: number;
  code: string;
  name: string;
  category: PartCategory;
  unit: string;
  safetyStock: number;
  unitCost: number;
  defaultSupplier: string | null;
  active: boolean;
}

export interface Product {
  id: number;
  code: string;
  name: string;
  description: string | null;
  price: number;
  active: boolean;
  bomLineCount: number;
  materialCost: number;
  routingStepCount: number;
}

export interface BomLine {
  partId: number;
  partCode: string;
  partName: string;
  category: PartCategory;
  unit: string;
  quantity: number;
  unitCost: number;
}

// ---------- 라우팅 / 설비 ----------

export type StepType = 'ASSEMBLY' | 'PROCESS' | 'INSPECTION' | 'PACKING';

export interface RoutingStep {
  id: number;
  seq: number;
  name: string;
  type: StepType;
  equipmentId: number;
  equipmentCode: string;
  equipmentName: string;
  standardSeconds: number;
}

export interface ProductDetail {
  product: Product;
  bom: BomLine[];
  bomLocked: boolean;
  routing: RoutingStep[];
  routingLocked: boolean;
}

export type EquipmentStatus = 'RUNNING' | 'DOWN';
export type DowntimeReason = 'BREAKDOWN' | 'SETUP' | 'MATERIAL' | 'MAINTENANCE' | 'OTHER';

export interface Equipment {
  id: number;
  code: string;
  name: string;
  description: string | null;
  status: EquipmentStatus;
  active: boolean;
  downtime: { id: number; reason: DowntimeReason; note: string | null; startedAt: string; reportedBy: string } | null;
}

export interface Downtime {
  id: number;
  equipmentId: number;
  equipmentCode: string;
  equipmentName: string;
  reason: DowntimeReason;
  note: string | null;
  startedAt: string;
  endedAt: string | null;
  minutes: number;
  reportedBy: string;
  resolvedBy: string | null;
}

/** 비율은 % (0~100), 계산할 수 없으면 null */
export interface OeeDay {
  date: string;
  oee: number | null;
  availability: number | null;
  performance: number | null;
  quality: number | null;
  count: number;
  downMinutes: number;
}

export interface TimeBreakdown {
  plannedMinutes: number;
  downMinutes: number;
  speedLossMinutes: number;
  qualityLossMinutes: number;
  fullyProductiveMinutes: number;
}

export interface EquipmentOee {
  equipmentId: number;
  code: string;
  name: string;
  status: EquipmentStatus;
  oee: number | null;
  availability: number | null;
  performance: number | null;
  quality: number | null;
  count: number;
  good: number;
  plannedDays: number;
  time: TimeBreakdown;
  downtimeByReason: Partial<Record<DowntimeReason, number>>;
  daily: OeeDay[];
}

export interface OeeReport {
  days: number;
  shiftStart: string;
  shiftEnd: string;
  averageOee: number | null;
  equipment: EquipmentOee[];
}

export interface ProductRef {
  id: number;
  code: string;
  name: string;
}

// ---------- 재고 ----------

export type StockState = 'OK' | 'LOW' | 'SHORT';
export type LotStatus = 'AVAILABLE' | 'ON_HOLD';
export type MovementType = 'RECEIPT' | 'CONSUME' | 'ADJUST';

export interface StockRow {
  partId: number;
  code: string;
  name: string;
  category: PartCategory;
  unit: string;
  safetyStock: number;
  unitCost: number;
  onHand: number;
  available: number;
  onHold: number;
  reserved: number;
  free: number;
  lotCount: number;
  state: StockState;
  active: boolean;
}

export interface Lot {
  id: number;
  lotNo: string;
  partId: number;
  partCode: string;
  partName: string;
  unit: string;
  supplier: string | null;
  receivedAt: string;
  receivedQty: number;
  remainingQty: number;
  status: LotStatus;
  holdReason: string | null;
}

export interface Movement {
  id: number;
  createdAt: string;
  type: MovementType;
  partCode: string;
  partName: string;
  lotNo: string;
  quantity: number;
  lotBalanceAfter: number;
  refType: string | null;
  refNo: string | null;
  note: string | null;
  createdBy: string;
}

// ---------- 자재 확인 ----------

export interface MaterialLine {
  partId: number;
  partCode: string;
  partName: string;
  unit: string;
  perUnit: number;
  required: number;
  available: number;
  reservedByOthers: number;
  free: number;
  shortage: number;
}

export interface CheckResult {
  ok: boolean;
  quantity: number;
  lines: MaterialLine[];
}

// ---------- 주문 / 생산 ----------

export type OrderStatus = 'RECEIVED' | 'IN_PRODUCTION' | 'READY' | 'SHIPPED' | 'CANCELLED';
export type WorkOrderStatus = 'DRAFT' | 'RELEASED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type UnitStatus = 'IN_PROCESS' | 'FAILED' | 'PACKED' | 'SHIPPED' | 'SCRAPPED';
export type DefectType =
  | 'SWITCH_CHATTER' | 'KEY_DEAD' | 'SOLDER_DEFECT' | 'LED_FAIL' | 'STAB_RATTLE' | 'USB_FAIL' | 'COSMETIC' | 'OTHER';

export interface OrderSummary {
  id: number;
  orderNo: string;
  customerName: string;
  product: ProductRef;
  quantity: number;
  dueDate: string | null;
  status: OrderStatus;
  note: string | null;
  createdBy: string;
  createdAt: string;
  shippedAt: string | null;
  trackingNo: string | null;
  plannedQty: number;
  doneQty: number;
}

export interface Progress {
  built: number;
  inProcess: number;
  failed: number;
  done: number;
  shipped: number;
  scrapped: number;
}

export interface WorkOrderSummary {
  id: number;
  woNo: string;
  product: ProductRef;
  quantity: number;
  status: WorkOrderStatus;
  assignee: UserBrief | null;
  dueDate: string | null;
  orderId: number | null;
  orderNo: string | null;
  customerName: string | null;
  progress: Progress;
  note: string | null;
  createdBy: string;
  createdAt: string;
  releasedAt: string | null;
  completedAt: string | null;
}

export interface Unit {
  id: number;
  serialNo: string;
  status: UnitStatus;
  product: ProductRef;
  workOrderId: number;
  woNo: string;
  orderNo: string | null;
  assembledBy: string;
  assembledAt: string;
  packedBy: string | null;
  packedAt: string | null;
  shippedAt: string | null;
  reworkCount: number;
  lastDefect: DefectType | null;
  lastInspectionNote: string | null;
  /** 지금 해야 할 공정. 포장까지 끝났거나 불합격·폐기면 null */
  currentStep: RouteStep | null;
  route: RouteStep[];
}

export type StepState = 'DONE' | 'CURRENT' | 'TODO';

export interface RouteStep {
  seq: number;
  name: string;
  type: StepType;
  equipmentId: number;
  equipmentCode: string;
  equipmentName: string;
  equipmentDown: boolean;
  standardSeconds: number;
  state: StepState;
}

export interface WorkOrderDetail {
  workOrder: WorkOrderSummary;
  materials: CheckResult;
  remainingToBuild: number;
  firstStep: RouteStep | null;
  units: Unit[];
}

export interface OrderDetail {
  order: OrderSummary;
  workOrders: WorkOrderSummary[];
  units: Unit[];
  unplannedQty: number;
  unplannedMaterials: CheckResult | null;
}

export interface Inspection {
  id: number;
  stepName: string;
  passed: boolean;
  defectType: DefectType | null;
  note: string | null;
  inspector: string;
  inspectedAt: string;
}

// ---------- 추적 ----------

export interface OrderRef {
  id: number;
  orderNo: string;
  customerName: string;
  shippedAt: string | null;
  trackingNo: string | null;
}

export interface MaterialTrace {
  partId: number;
  partCode: string;
  partName: string;
  category: PartCategory;
  lotId: number;
  lotNo: string;
  supplier: string | null;
  receivedAt: string;
  quantity: number;
  lotStatus: LotStatus;
  holdReason: string | null;
}

export interface UnitTrace {
  unit: Unit;
  order: OrderRef | null;
  materials: MaterialTrace[];
  inspections: Inspection[];
  operations: Operation[];
}

export interface Operation {
  id: number;
  seq: number;
  stepName: string;
  stepType: StepType;
  equipmentCode: string;
  equipmentName: string;
  ok: boolean;
  operator: string;
  completedAt: string;
}

export interface AffectedUnit {
  unitId: number;
  serialNo: string;
  status: UnitStatus;
  productCode: string;
  productName: string;
  workOrderId: number;
  woNo: string;
  order: OrderRef | null;
  quantity: number;
  assembledAt: string;
  shippedAt: string | null;
  lastDefect: DefectType | null;
}

export interface LotTrace {
  lot: Lot;
  consumedQty: number;
  units: AffectedUnit[];
  statusCounts: Partial<Record<UnitStatus, number>>;
  shippedCustomers: string[];
  defects: Partial<Record<DefectType, number>>;
}

export interface SearchHit {
  type: 'UNIT' | 'LOT';
  key: string;
  label: string;
}

// ---------- 대시보드 / 품질 ----------

export interface Kpis {
  openOrders: number;
  readyToShip: number;
  activeWorkOrders: number;
  draftWorkOrders: number;
  wipUnits: number;
  failedUnits: number;
  downEquipment: number;
  lowStockParts: number;
  shortParts: number;
  firstPassYield: number;
  shippedUnits30d: number;
  overdueOrders: number;
}

export interface DailyPoint {
  date: string;
  assembled: number;
  passed: number;
  failed: number;
  packed: number;
  shipped: number;
}

export interface DueOrder {
  id: number;
  orderNo: string;
  customerName: string;
  productName: string;
  quantity: number;
  dueDate: string;
  status: OrderStatus;
  daysLeft: number;
}

export interface ParetoItem {
  defectType: DefectType;
  count: number;
  cumulativePercent: number;
}

export interface Dashboard {
  kpis: Kpis;
  daily: DailyPoint[];
  orderPipeline: Record<OrderStatus, number>;
  workOrderPipeline: Record<WorkOrderStatus, number>;
  stockAlerts: StockRow[];
  dueSoon: DueOrder[];
  pareto: ParetoItem[];
  wip: WipStep[];
}

export interface WipStep {
  stepName: string;
  stepType: StepType;
  equipmentCode: string;
  equipmentName: string;
  equipmentDown: boolean;
  waiting: number;
  failed: number;
}

export interface LotQuality {
  lotId: number;
  lotNo: string;
  partCode: string;
  partName: string;
  supplier: string | null;
  unitsUsing: number;
  unitsFailed: number;
  /** % */
  failRate: number;
  controlUnits: number;
  /** % — 같은 제품 중 이 로트를 쓰지 않은 유닛의 불합격률 */
  controlFailRate: number;
  lift: number;
  topDefect: DefectType | null;
  onHold: boolean;
}

export interface ProductQuality {
  productCode: string;
  productName: string;
  inspectedUnits: number;
  firstPassUnits: number;
  firstPassYield: number;
}

export interface InspectionRow {
  id: number;
  serialNo: string;
  productName: string;
  woNo: string;
  stepName: string;
  passed: boolean;
  defectType: DefectType | null;
  note: string | null;
  inspector: string;
  inspectedAt: string;
}

export interface Quality {
  days: number;
  inspections: number;
  failures: number;
  firstPassYield: number;
  /** % */
  unitFailRate: number;
  pareto: ParetoItem[];
  suspectLots: LotQuality[];
  byProduct: ProductQuality[];
  recent: InspectionRow[];
}

export interface AuditLog {
  id: number;
  createdAt: string;
  username: string;
  action: string;
  targetType: string | null;
  targetRef: string | null;
  detail: string | null;
}
