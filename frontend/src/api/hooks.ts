import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  AuditLog, CheckResult, Dashboard, Downtime, DowntimeReason, Equipment, OeeReport, StepType, Lot, LotTrace, Movement, MovementType, OrderDetail, OrderSummary, Page, Part,
  PartCategory, Product, ProductDetail, Quality, Role, SearchHit, StockRow, Unit, UnitStatus, UnitTrace, User,
  UserBrief, WorkOrderDetail, WorkOrderSummary, DefectType,
} from './types';

/**
 * 서버 상태는 전부 TanStack Query로 관리한다.
 * 변경(mutation)이 성공하면 영향받는 목록 캐시를 무효화해서, 다른 화면으로 가도 최신 값이 보이게 한다.
 * 생산 흐름은 서로 얽혀 있어서(조립 → 재고 차감 → 대시보드 변화) 생산 관련 변경은 넓게 무효화한다.
 */
export const keys = {
  dashboard: ['dashboard'] as const,
  quality: (days: number) => ['quality', days] as const,
  orders: ['orders'] as const,
  order: (id: number) => ['orders', id] as const,
  workOrders: ['work-orders'] as const,
  workOrder: (id: number) => ['work-orders', id] as const,
  units: (statuses: string) => ['units', statuses] as const,
  unit: (serial: string) => ['unit', serial] as const,
  stock: ['inventory', 'stock'] as const,
  lots: (partId?: number) => ['inventory', 'lots', partId ?? 'all'] as const,
  movements: (params: object) => ['inventory', 'movements', params] as const,
  parts: ['parts'] as const,
  products: ['products'] as const,
  product: (id: number) => ['products', id] as const,
  check: (productId: number, qty: number) => ['planning', productId, qty] as const,
  traceUnit: (serial: string) => ['trace', 'unit', serial] as const,
  traceLot: (lotNo: string) => ['trace', 'lot', lotNo] as const,
  traceSearch: (q: string) => ['trace', 'search', q] as const,
  users: ['users'] as const,
  workers: ['users', 'workers'] as const,
  audit: (params: object) => ['audit', params] as const,
  equipment: ['equipment'] as const,
  downtimes: (days: number) => ['equipment', 'downtimes', days] as const,
  oee: (days: number) => ['oee', days] as const,
};

/** 생산·재고 흐름이 바뀌면 다시 불러와야 하는 캐시들 */
const PRODUCTION_KEYS = [
  ['dashboard'], ['quality'], ['orders'], ['work-orders'], ['units'], ['unit'], ['inventory'], ['planning'], ['trace'],
  ['products'], ['equipment'], ['oee'],
];

function useInvalidateProduction() {
  const qc = useQueryClient();
  return () => PRODUCTION_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: k }));
}

// ======================= 조회 =======================

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>('/api/dashboard') });

export const useQuality = (days: number) =>
  useQuery({ queryKey: keys.quality(days), queryFn: () => api.get<Quality>(`/api/quality?days=${days}`) });

export const useOrders = () => useQuery({ queryKey: keys.orders, queryFn: () => api.get<OrderSummary[]>('/api/orders') });

export const useOrder = (id: number) =>
  useQuery({ queryKey: keys.order(id), queryFn: () => api.get<OrderDetail>(`/api/orders/${id}`) });

export const useWorkOrders = () =>
  useQuery({ queryKey: keys.workOrders, queryFn: () => api.get<WorkOrderSummary[]>('/api/work-orders') });

export const useWorkOrder = (id: number) =>
  useQuery({ queryKey: keys.workOrder(id), queryFn: () => api.get<WorkOrderDetail>(`/api/work-orders/${id}`) });

export const useUnitQueue = (statuses: UnitStatus[]) => {
  const s = statuses.join(',');
  return useQuery({
    queryKey: keys.units(s),
    queryFn: () => api.get<Unit[]>(`/api/units?status=${s}`),
    refetchInterval: 15_000, // 작업대는 여러 명이 같이 쓰므로 주기적으로 새로 고친다
  });
};

export const useUnit = (serial: string | null) =>
  useQuery({
    queryKey: keys.unit(serial ?? ''),
    queryFn: () => api.get<Unit>(`/api/units/${encodeURIComponent(serial!)}`),
    enabled: !!serial,
    retry: false,
  });

export const useStock = () => useQuery({ queryKey: keys.stock, queryFn: () => api.get<StockRow[]>('/api/inventory/stock') });

export const useLots = (partId?: number) =>
  useQuery({
    queryKey: keys.lots(partId),
    queryFn: () => api.get<Lot[]>(`/api/inventory/lots${partId ? `?partId=${partId}` : ''}`),
  });

export const useMovements = (params: { partId?: number; type?: MovementType | ''; page: number; size: number }) =>
  useQuery({
    queryKey: keys.movements(params),
    queryFn: () => {
      const q = new URLSearchParams({ page: String(params.page), size: String(params.size) });
      if (params.partId) q.set('partId', String(params.partId));
      if (params.type) q.set('type', params.type);
      return api.get<Page<Movement>>(`/api/inventory/movements?${q}`);
    },
    placeholderData: (prev) => prev,
  });

export const useParts = () => useQuery({ queryKey: keys.parts, queryFn: () => api.get<Part[]>('/api/parts') });

export const useProducts = () => useQuery({ queryKey: keys.products, queryFn: () => api.get<Product[]>('/api/products') });

export const useProduct = (id: number | null) =>
  useQuery({
    queryKey: keys.product(id ?? 0),
    queryFn: () => api.get<ProductDetail>(`/api/products/${id}`),
    enabled: id != null,
  });

/** 주문·작업 지시 등록 폼의 실시간 자재 확인 */
export const useMaterialCheck = (productId: number | null, quantity: number) =>
  useQuery({
    queryKey: keys.check(productId ?? 0, quantity),
    queryFn: () => api.get<CheckResult>(`/api/planning/check?productId=${productId}&quantity=${quantity}`),
    enabled: productId != null && quantity >= 1 && quantity <= 500,
    placeholderData: (prev) => prev,
  });

export const useUnitTrace = (serial: string | null) =>
  useQuery({
    queryKey: keys.traceUnit(serial ?? ''),
    queryFn: () => api.get<UnitTrace>(`/api/trace/units/${encodeURIComponent(serial!)}`),
    enabled: !!serial,
    retry: false,
  });

export const useLotTrace = (lotNo: string | null) =>
  useQuery({
    queryKey: keys.traceLot(lotNo ?? ''),
    queryFn: () => api.get<LotTrace>(`/api/trace/lots/${encodeURIComponent(lotNo!)}`),
    enabled: !!lotNo,
    retry: false,
  });

export const useTraceSearch = (q: string) =>
  useQuery({
    queryKey: keys.traceSearch(q),
    queryFn: () => api.get<SearchHit[]>(`/api/trace/search?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length >= 2,
    placeholderData: (prev) => prev,
    staleTime: 10_000,
  });

export const useUsers = () => useQuery({ queryKey: keys.users, queryFn: () => api.get<User[]>('/api/users') });

export const useWorkers = (enabled = true) =>
  useQuery({ queryKey: keys.workers, queryFn: () => api.get<UserBrief[]>('/api/users/workers'), enabled });

export const useAuditLogs = (params: { page: number; size: number; keyword: string }) =>
  useQuery({
    queryKey: keys.audit(params),
    queryFn: () => {
      const q = new URLSearchParams({ page: String(params.page), size: String(params.size) });
      if (params.keyword) q.set('keyword', params.keyword);
      return api.get<Page<AuditLog>>(`/api/audit-logs?${q}`);
    },
    placeholderData: (prev) => prev,
  });

export const useEquipment = () =>
  useQuery({ queryKey: keys.equipment, queryFn: () => api.get<Equipment[]>('/api/equipment'), refetchInterval: 30_000 });

export const useDowntimes = (days: number) =>
  useQuery({ queryKey: keys.downtimes(days), queryFn: () => api.get<Downtime[]>(`/api/equipment/downtimes?days=${days}`) });

export const useOee = (days: number) =>
  useQuery({ queryKey: keys.oee(days), queryFn: () => api.get<OeeReport>(`/api/oee?days=${days}`), placeholderData: (prev) => prev });

// ======================= 변경 =======================

export interface CreateOrderInput {
  customerName: string;
  productId: number;
  quantity: number;
  dueDate: string | null;
  note: string | null;
  createWorkOrder: boolean;
  assigneeId: number | null;
}

export function useCreateOrder() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: (input: CreateOrderInput) => api.post<OrderSummary>('/api/orders', input),
    onSuccess: invalidate,
  });
}

export function useOrderAction() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: ({ id, action, trackingNo }: { id: number; action: 'cancel' | 'ship'; trackingNo?: string }) =>
      api.post<OrderSummary>(`/api/orders/${id}/${action}`, action === 'ship' ? { trackingNo } : undefined),
    onSuccess: invalidate,
  });
}

export interface CreateWorkOrderInput {
  productId: number | null;
  salesOrderId: number | null;
  quantity: number;
  assigneeId: number | null;
  dueDate: string | null;
  note: string | null;
}

export function useCreateWorkOrder() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: (input: CreateWorkOrderInput) => api.post<WorkOrderSummary>('/api/work-orders', input),
    onSuccess: invalidate,
  });
}

export function useWorkOrderAction() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'release' | 'cancel' }) =>
      api.post<WorkOrderSummary>(`/api/work-orders/${id}/${action}`),
    onSuccess: invalidate,
  });
}

export function useAssignWorkOrder() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: ({ id, assigneeId }: { id: number; assigneeId: number | null }) =>
      api.patch<WorkOrderSummary>(`/api/work-orders/${id}/assignee`, { assigneeId }),
    onSuccess: invalidate,
  });
}

export function useAssemble() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: (workOrderId: number) => api.post<Unit>(`/api/work-orders/${workOrderId}/assemble`),
    onSuccess: invalidate,
  });
}

export type UnitAction =
  | { kind: 'inspect'; passed: boolean; defectType?: DefectType | null; note?: string }
  | { kind: 'rework'; note?: string }
  | { kind: 'scrap'; note?: string }
  | { kind: 'pack' }
  | { kind: 'process' };

export function useUnitAction() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: ({ serial, action }: { serial: string; action: UnitAction }) => {
      const base = `/api/units/${encodeURIComponent(serial)}`;
      switch (action.kind) {
        case 'inspect':
          return api.post<Unit>(`${base}/inspection`, {
            passed: action.passed, defectType: action.defectType ?? null, note: action.note || null,
          });
        case 'rework':
          return api.post<Unit>(`${base}/rework`, { note: action.note || null });
        case 'scrap':
          return api.post<Unit>(`${base}/scrap`, { note: action.note || null });
        case 'pack':
          return api.post<Unit>(`${base}/pack`);
        case 'process':
          return api.post<Unit>(`${base}/process`);
      }
    },
    onSuccess: invalidate,
  });
}

export interface ReceiptInput {
  partId: number;
  quantity: number;
  supplier: string | null;
  lotNo: string | null;
  note: string | null;
}

export function useReceive() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: (input: ReceiptInput) => api.post<Lot>('/api/inventory/receipts', input),
    onSuccess: invalidate,
  });
}

export function useLotAction() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: (p: { lotId: number; action: 'hold'; reason: string } | { lotId: number; action: 'release' }
      | { lotId: number; action: 'adjust'; delta: number; reason: string }) => {
      const base = `/api/inventory/lots/${p.lotId}`;
      if (p.action === 'hold') return api.post<Lot>(`${base}/hold`, { reason: p.reason });
      if (p.action === 'release') return api.post<Lot>(`${base}/release`);
      return api.post<Lot>(`${base}/adjust`, { delta: p.delta, reason: p.reason });
    },
    onSuccess: invalidate,
  });
}

export interface PartInput {
  code: string;
  name: string;
  category: PartCategory;
  unit: string;
  safetyStock: number;
  unitCost: number;
  defaultSupplier: string | null;
  active: boolean;
}

export function useSavePart() {
  const invalidate = useInvalidateProduction();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: PartInput }) =>
      id ? api.put<Part>(`/api/parts/${id}`, input) : api.post<Part>('/api/parts', input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.parts });
      invalidate();
    },
  });
}

export interface ProductInput {
  code: string;
  name: string;
  description: string | null;
  price: number;
  active: boolean;
}

export function useSaveProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: ProductInput }) =>
      id ? api.put<Product>(`/api/products/${id}`, input) : api.post<Product>('/api/products', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.products }),
  });
}

export function useSaveBom() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: ({ productId, lines }: { productId: number; lines: { partId: number; quantity: number }[] }) =>
      api.put<ProductDetail>(`/api/products/${productId}/bom`, { lines }),
    onSuccess: invalidate,
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { username: string; password: string; name: string; role: Role }) =>
      api.post<User>('/api/users', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.users }),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: number; name?: string; role?: Role; active?: boolean; password?: string }) =>
      api.patch<User>(`/api/users/${id}`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.users }),
  });
}

export interface RoutingStepInput {
  name: string;
  type: StepType;
  equipmentId: number;
  standardSeconds: number;
}

export function useSaveRouting() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: ({ productId, steps }: { productId: number; steps: RoutingStepInput[] }) =>
      api.put<ProductDetail>(`/api/products/${productId}/routing`, { steps }),
    onSuccess: invalidate,
  });
}

export function useEquipmentAction() {
  const invalidate = useInvalidateProduction();
  return useMutation({
    mutationFn: (p: { id: number; action: 'stop'; reason: DowntimeReason; note: string | null } | { id: number; action: 'resume' }) =>
      p.action === 'stop'
        ? api.post<Equipment>(`/api/equipment/${p.id}/stop`, { reason: p.reason, note: p.note })
        : api.post<Equipment>(`/api/equipment/${p.id}/resume`),
    onSuccess: invalidate,
  });
}
