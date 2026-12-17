import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  InputAdornment, Link, Menu, MenuItem, Stack, Tab, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import { useLotAction, useLots, useMovements, useParts, useReceive, useStock } from '../api/hooks';
import type { Lot, Movement, MovementType, StockRow } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Code, PageHeader, QueryState, StatusChip } from '../components/common';
import { useNotify } from '../components/Notify';
import { LOT_STATUS, MOVEMENT_TYPE, PART_CATEGORY, STOCK_STATE } from '../labels';
import { fmtDate, fmtDateTime, fmtNumber } from '../format';

type TabKey = 'stock' | 'lots' | 'movements';

export default function InventoryPage() {
  const [params, setParams] = useSearchParams();
  const { hasRole } = useAuth();
  const isMgr = hasRole('ADMIN', 'MANAGER');
  const tab = (params.get('tab') as TabKey) ?? 'stock';
  const receivePart = params.get('receive');
  const receiveQty = params.get('qty');

  const setTab = (t: TabKey) => setParams((p) => { p.set('tab', t); return p; });
  const openReceive = (partId?: number, qty?: number) =>
    setParams((p) => { p.set('receive', partId ? String(partId) : 'new'); if (qty) p.set('qty', String(qty)); else p.delete('qty'); return p; });
  const closeReceive = () => setParams((p) => { p.delete('receive'); p.delete('qty'); return p; });

  return (
    <>
      <PageHeader
        title="재고"
        description="재고는 로트 단위로 관리합니다. 생산에 투입하면 오래된 로트부터 자동으로 차감되고, 모든 변동이 이력으로 남습니다."
        actions={isMgr && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => openReceive()}>입고 등록</Button>}
      />
      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="stock" label="부품별 재고" />
          <Tab value="lots" label="로트" />
          <Tab value="movements" label="입출고 이력" />
        </Tabs>
        <Box sx={{ p: 2 }}>
          {tab === 'stock' && <StockTab isMgr={isMgr} onReceive={openReceive} onLots={(partId) => setParams((p) => { p.set('tab', 'lots'); p.set('part', String(partId)); return p; })} />}
          {tab === 'lots' && <LotsTab isMgr={isMgr} partId={params.get('part') ? Number(params.get('part')) : undefined} onPart={(id) => setParams((p) => { if (id) p.set('part', String(id)); else p.delete('part'); return p; })} />}
          {tab === 'movements' && <MovementsTab />}
        </Box>
      </Card>
      {isMgr && (
        <ReceiptDialog
          open={!!receivePart}
          partId={receivePart && receivePart !== 'new' ? Number(receivePart) : undefined}
          qty={receiveQty ? Number(receiveQty) : undefined}
          onClose={closeReceive}
        />
      )}
    </>
  );
}

// ---------------- 부품별 재고 ----------------

function StockTab({ isMgr, onReceive, onLots }: { isMgr: boolean; onReceive: (partId: number, qty?: number) => void; onLots: (partId: number) => void }) {
  const { data = [], isLoading, error } = useStock();
  const [search, setSearch] = useState('');
  const [onlyAlert, setOnlyAlert] = useState(false);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data
      .filter((r) => !onlyAlert || r.state !== 'OK')
      .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q));
  }, [data, search, onlyAlert]);
  const alertCount = data.filter((r) => r.state !== 'OK').length;

  const columns: GridColDef<StockRow>[] = [
    {
      field: 'name', headerName: '부품', flex: 1, minWidth: 220,
      renderCell: (p) => (
        <Box sx={{ lineHeight: 1.3, py: 0.8 }}>
          <Typography fontWeight={700} fontSize={14}>{p.row.name}</Typography>
          <Typography variant="caption" color="text.secondary" className="mono">{p.row.code}</Typography>
        </Box>
      ),
    },
    { field: 'category', headerName: '분류', width: 100, valueGetter: (_, r) => PART_CATEGORY[r.category] },
    { field: 'available', headerName: '가용', width: 90, type: 'number', valueFormatter: (v) => fmtNumber(v as number) },
    { field: 'reserved', headerName: '예약', width: 90, type: 'number', valueFormatter: (v) => fmtNumber(v as number) },
    {
      field: 'free', headerName: '여유', width: 90, type: 'number',
      renderCell: (p) => <Typography fontWeight={800} fontSize={14} color={p.row.free < 0 ? 'error.main' : undefined}>{fmtNumber(p.row.free)}</Typography>,
    },
    { field: 'safetyStock', headerName: '안전재고', width: 90, type: 'number', valueFormatter: (v) => fmtNumber(v as number) },
    {
      field: 'level', headerName: '수준', width: 140, sortable: false,
      renderCell: (p) => {
        const ratio = p.row.safetyStock ? p.row.free / p.row.safetyStock : 1;
        return (
          <Tooltip title={`여유 ${fmtNumber(p.row.free)} / 안전재고 ${fmtNumber(p.row.safetyStock)}`}>
            <Box sx={{ width: '100%', height: 8, borderRadius: 8, bgcolor: '#EBEEF5', overflow: 'hidden' }}>
              <Box sx={{ height: '100%', width: `${Math.max(0, Math.min(100, ratio * 50))}%`, bgcolor: p.row.state === 'OK' ? 'success.main' : p.row.state === 'LOW' ? 'warning.main' : 'error.main' }} />
            </Box>
          </Tooltip>
        );
      },
    },
    {
      field: 'onHold', headerName: '격리', width: 80, type: 'number',
      renderCell: (p) => (p.row.onHold ? <Typography color="error" fontWeight={700} fontSize={14}>{fmtNumber(p.row.onHold)}</Typography> : <Typography color="text.disabled">-</Typography>),
    },
    { field: 'state', headerName: '상태', width: 130, renderCell: (p) => <StatusChip value={STOCK_STATE[p.row.state]} /> },
    {
      field: 'actions', headerName: '', width: 150, sortable: false,
      renderCell: (p) => (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', height: '100%' }}>
          <Button size="small" onClick={(e) => { e.stopPropagation(); onLots(p.row.partId); }}>로트 {p.row.lotCount}</Button>
          {isMgr && (
            <Button size="small" variant={p.row.state === 'OK' ? 'text' : 'outlined'} color={p.row.state === 'OK' ? 'primary' : 'warning'}
              onClick={(e) => { e.stopPropagation(); onReceive(p.row.partId, p.row.state === 'OK' ? undefined : Math.max(p.row.safetyStock * 2 - p.row.free, 1)); }}>
              입고
            </Button>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2, alignItems: { sm: 'center' } }}>
        <TextField
          placeholder="부품 코드·이름" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ width: { sm: 260 } }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }}
        />
        <Chip
          label={`주의 필요 ${alertCount}`} color={onlyAlert ? 'warning' : 'default'} variant={onlyAlert ? 'filled' : 'outlined'}
          onClick={() => setOnlyAlert((v) => !v)}
        />
        <Typography variant="caption" color="text.secondary" sx={{ ml: { sm: 'auto !important' } }}>
          여유 = 가용 − 승인된 작업 지시 예약분. 격리된 로트는 가용에서 빠집니다.
        </Typography>
      </Stack>
      <QueryState isLoading={isLoading} error={error}>
        <Box sx={{ height: 600 }}>
          <DataGrid rows={rows} columns={columns} getRowId={(r) => r.partId} rowHeight={62} hideFooter={rows.length <= 100}
            getRowClassName={(p) => (p.row.state === 'SHORT' ? 'row-short' : '')}
            sx={{ '& .row-short': { bgcolor: 'rgba(220,38,38,0.04)' } }}
            localeText={{ noRowsLabel: '부품이 없습니다.' }} />
        </Box>
      </QueryState>
    </>
  );
}

// ---------------- 로트 ----------------

function LotsTab({ isMgr, partId, onPart }: { isMgr: boolean; partId?: number; onPart: (id?: number) => void }) {
  const { data = [], isLoading, error } = useLots(partId);
  const { data: parts = [] } = useParts();
  const [hideEmpty, setHideEmpty] = useState(true);
  const [menu, setMenu] = useState<{ el: HTMLElement; lot: Lot } | null>(null);
  const [dialog, setDialog] = useState<{ kind: 'hold' | 'adjust' | 'release'; lot: Lot } | null>(null);
  const rows = data.filter((l) => !hideEmpty || l.remainingQty > 0);

  const columns: GridColDef<Lot>[] = [
    {
      field: 'lotNo', headerName: '로트', width: 200,
      renderCell: (p) => <Link component={RouterLink} to={`/trace?lot=${encodeURIComponent(p.row.lotNo)}`} underline="hover"><Code strong>{p.row.lotNo}</Code></Link>,
    },
    { field: 'partName', headerName: '부품', flex: 1, minWidth: 180, valueGetter: (_, r) => `${r.partName} (${r.partCode})` },
    { field: 'supplier', headerName: '공급처', width: 120, valueGetter: (_, r) => r.supplier ?? '-' },
    { field: 'receivedAt', headerName: '입고일', width: 110, valueFormatter: (v) => fmtDate(v as string) },
    {
      field: 'remainingQty', headerName: '잔량 / 입고', width: 150,
      renderCell: (p) => (
        <Box sx={{ width: '100%', pt: 1 }}>
          <Typography fontSize={14} fontWeight={700}>{fmtNumber(p.row.remainingQty)} <Typography component="span" variant="caption" color="text.secondary">/ {fmtNumber(p.row.receivedQty)}</Typography></Typography>
          <Box sx={{ height: 4, borderRadius: 4, bgcolor: '#EBEEF5', overflow: 'hidden' }}>
            <Box sx={{ height: '100%', width: `${(p.row.remainingQty / Math.max(1, p.row.receivedQty)) * 100}%`, bgcolor: 'primary.main' }} />
          </Box>
        </Box>
      ),
    },
    {
      field: 'status', headerName: '상태', width: 220,
      renderCell: (p) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%', minWidth: 0 }}>
          <StatusChip value={LOT_STATUS[p.row.status]} />
          {p.row.holdReason && <Tooltip title={p.row.holdReason}><Typography variant="caption" color="error" noWrap>{p.row.holdReason}</Typography></Tooltip>}
        </Stack>
      ),
    },
    ...(isMgr ? [{
      field: 'menu', headerName: '', width: 56, sortable: false,
      renderCell: (p) => <IconButton size="small" onClick={(e) => setMenu({ el: e.currentTarget, lot: p.row })}><MoreVertRoundedIcon fontSize="small" /></IconButton>,
    } as GridColDef<Lot>] : []),
  ];

  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2, alignItems: { sm: 'center' } }}>
        <TextField select label="부품" value={partId ?? ''} onChange={(e) => onPart(e.target.value === '' ? undefined : Number(e.target.value))} sx={{ width: { sm: 300 } }}>
          <MenuItem value="">전체</MenuItem>
          {parts.map((p) => <MenuItem key={p.id} value={p.id}>{p.name} ({p.code})</MenuItem>)}
        </TextField>
        <Chip label="소진된 로트 숨기기" color={hideEmpty ? 'primary' : 'default'} variant={hideEmpty ? 'filled' : 'outlined'} onClick={() => setHideEmpty((v) => !v)} />
        <Typography variant="caption" color="text.secondary" sx={{ ml: { sm: 'auto !important' } }}>
          로트 번호를 누르면 이 로트가 들어간 완제품을 추적합니다.
        </Typography>
      </Stack>
      <QueryState isLoading={isLoading} error={error}>
        <Box sx={{ height: 600 }}>
          <DataGrid rows={rows} columns={columns} rowHeight={56}
            initialState={{ sorting: { sortModel: [{ field: 'receivedAt', sort: 'desc' }] } }}
            getRowClassName={(p) => (p.row.status === 'ON_HOLD' ? 'row-hold' : '')}
            sx={{ '& .row-hold': { bgcolor: 'rgba(220,38,38,0.05)' } }}
            localeText={{ noRowsLabel: '로트가 없습니다.' }} />
        </Box>
      </QueryState>
      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {menu?.lot.status === 'AVAILABLE' ? (
          <MenuItem onClick={() => { setDialog({ kind: 'hold', lot: menu.lot }); setMenu(null); }} sx={{ color: 'error.main' }}>격리 (투입 중지)</MenuItem>
        ) : (
          <MenuItem onClick={() => { setDialog({ kind: 'release', lot: menu!.lot }); setMenu(null); }}>격리 해제</MenuItem>
        )}
        <MenuItem onClick={() => { setDialog({ kind: 'adjust', lot: menu!.lot }); setMenu(null); }}>수량 조정 (실사)</MenuItem>
      </Menu>
      <LotActionDialog state={dialog} onClose={() => setDialog(null)} />
    </>
  );
}

export function LotActionDialog({ state, onClose }: { state: { kind: 'hold' | 'adjust' | 'release'; lot: Lot } | null; onClose: () => void }) {
  const notify = useNotify();
  const action = useLotAction();
  const [reason, setReason] = useState('');
  const [actual, setActual] = useState(0);
  useEffect(() => {
    if (state) { setReason(''); setActual(state.lot.remainingQty); }
  }, [state]);
  if (!state) return null;
  const { kind, lot } = state;
  const delta = actual - lot.remainingQty;

  const submit = async () => {
    try {
      if (kind === 'hold') await action.mutateAsync({ lotId: lot.id, action: 'hold', reason });
      else if (kind === 'release') await action.mutateAsync({ lotId: lot.id, action: 'release' });
      else await action.mutateAsync({ lotId: lot.id, action: 'adjust', delta, reason });
      notify.success(kind === 'hold' ? `${lot.lotNo}를 격리했습니다. 이제 생산에 투입되지 않습니다.` : kind === 'release' ? '격리를 해제했습니다.' : '수량을 조정했습니다.');
      onClose();
    } catch (e) { notify.error(e); }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        {kind === 'hold' ? '로트 격리' : kind === 'release' ? '격리 해제' : '수량 조정'}
        <Typography color="text.secondary" fontSize={14}><Code>{lot.lotNo}</Code> · {lot.partName}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        {kind === 'hold' && (
          <Stack spacing={2}>
            <Alert severity="warning">격리하면 선입선출 투입 대상에서 빠집니다. 이미 투입된 완제품은 추적 화면에서 확인하세요.</Alert>
            <TextField label="격리 사유" required value={reason} onChange={(e) => setReason(e.target.value)} fullWidth autoFocus />
          </Stack>
        )}
        {kind === 'release' && <Typography>격리를 해제하면 다시 생산에 투입될 수 있습니다. 사유: {lot.holdReason}</Typography>}
        {kind === 'adjust' && (
          <Stack spacing={2}>
            <TextField label="실제 수량" type="number" value={actual} onChange={(e) => setActual(Math.max(0, Number(e.target.value)))} fullWidth autoFocus
              helperText={`시스템 수량 ${fmtNumber(lot.remainingQty)} → 차이 ${delta > 0 ? '+' : ''}${fmtNumber(delta)}`} />
            <TextField label="사유" required value={reason} onChange={(e) => setReason(e.target.value)} fullWidth placeholder="예: 월말 실사, 파손" />
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button
          variant="contained" color={kind === 'hold' ? 'error' : 'primary'} onClick={submit}
          disabled={action.isPending || (kind !== 'release' && !reason.trim()) || (kind === 'adjust' && delta === 0)}
        >
          {kind === 'hold' ? '격리' : kind === 'release' ? '해제' : '조정'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------- 입출고 이력 ----------------

function MovementsTab() {
  const { data: parts = [] } = useParts();
  const [partId, setPartId] = useState<number | ''>('');
  const [type, setType] = useState<MovementType | ''>('');
  const [paginationModel, setPaginationModel] = useState({ page: 0, pageSize: 25 });
  const { data, isLoading, error, isFetching } = useMovements({
    partId: partId === '' ? undefined : partId, type, page: paginationModel.page, size: paginationModel.pageSize,
  });

  const columns: GridColDef<Movement>[] = [
    { field: 'createdAt', headerName: '일시', width: 150, valueFormatter: (v) => fmtDateTime(v as string) },
    { field: 'type', headerName: '구분', width: 100, renderCell: (p) => <StatusChip value={MOVEMENT_TYPE[p.row.type]} /> },
    { field: 'partName', headerName: '부품', flex: 1, minWidth: 160, valueGetter: (_, r) => `${r.partName} (${r.partCode})` },
    { field: 'lotNo', headerName: '로트', width: 190, renderCell: (p) => <Code>{p.row.lotNo}</Code> },
    {
      field: 'quantity', headerName: '수량', width: 90, type: 'number',
      renderCell: (p) => <Typography fontWeight={800} fontSize={14} color={p.row.quantity > 0 ? 'success.main' : 'error.main'}>{p.row.quantity > 0 ? '+' : ''}{fmtNumber(p.row.quantity)}</Typography>,
    },
    { field: 'lotBalanceAfter', headerName: '로트 잔량', width: 90, type: 'number', valueFormatter: (v) => fmtNumber(v as number) },
    { field: 'refNo', headerName: '참조', width: 170, renderCell: (p) => (p.row.refNo ? <RefLink type={p.row.refType} no={p.row.refNo} /> : '-') },
    { field: 'note', headerName: '메모', flex: 1, minWidth: 140, valueGetter: (_, r) => r.note ?? '' },
    { field: 'createdBy', headerName: '처리자', width: 90 },
  ];

  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField select label="부품" value={partId} onChange={(e) => { setPartId(e.target.value === '' ? '' : Number(e.target.value)); setPaginationModel((m) => ({ ...m, page: 0 })); }} sx={{ width: { sm: 300 } }}>
          <MenuItem value="">전체</MenuItem>
          {parts.map((p) => <MenuItem key={p.id} value={p.id}>{p.name} ({p.code})</MenuItem>)}
        </TextField>
        <TextField select label="구분" value={type} onChange={(e) => { setType(e.target.value as MovementType | ''); setPaginationModel((m) => ({ ...m, page: 0 })); }} sx={{ width: { sm: 160 } }}>
          <MenuItem value="">전체</MenuItem>
          {(Object.keys(MOVEMENT_TYPE) as MovementType[]).map((t) => <MenuItem key={t} value={t}>{MOVEMENT_TYPE[t].label}</MenuItem>)}
        </TextField>
      </Stack>
      <QueryState isLoading={isLoading} error={error}>
        <Box sx={{ height: 640 }}>
          <DataGrid
            rows={data?.content ?? []} columns={columns} rowCount={data?.totalElements ?? 0} loading={isFetching}
            paginationMode="server" paginationModel={paginationModel} onPaginationModelChange={setPaginationModel}
            pageSizeOptions={[25, 50, 100]} disableColumnSorting
            localeText={{ noRowsLabel: '이력이 없습니다.' }}
          />
        </Box>
      </QueryState>
    </>
  );
}

function RefLink({ type, no }: { type: string | null; no: string }) {
  if (type === 'UNIT') return <Link component={RouterLink} to={`/trace?serial=${encodeURIComponent(no)}`}><Code>{no}</Code></Link>;
  return <Code>{no}</Code>;
}

// ---------------- 입고 ----------------

function ReceiptDialog({ open, partId, qty, onClose }: { open: boolean; partId?: number; qty?: number; onClose: () => void }) {
  const notify = useNotify();
  const { data: parts = [] } = useParts();
  const receive = useReceive();
  const [form, setForm] = useState({ partId: '' as number | '', quantity: 0, supplier: '', lotNo: '', note: '' });

  useEffect(() => {
    if (!open) return;
    const part = parts.find((p) => p.id === partId);
    setForm({ partId: partId ?? '', quantity: qty ?? 0, supplier: part?.defaultSupplier ?? '', lotNo: '', note: '' });
  }, [open, partId, qty, parts]);

  const part = parts.find((p) => p.id === form.partId);

  const submit = async () => {
    try {
      const lot = await receive.mutateAsync({
        partId: Number(form.partId), quantity: form.quantity, supplier: form.supplier.trim() || null,
        lotNo: form.lotNo.trim() || null, note: form.note.trim() || null,
      });
      notify.success(`입고 완료: ${lot.lotNo} (${fmtNumber(lot.receivedQty)}${lot.unit})`);
      onClose();
    } catch (e) { notify.error(e); }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>입고 등록</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {qty && part && <Alert severity="info">부족분 {fmtNumber(qty)}{part.unit}을 채우는 수량으로 미리 채웠습니다.</Alert>}
          <TextField select label="부품" required value={form.partId}
            onChange={(e) => { const p = parts.find((x) => x.id === Number(e.target.value)); setForm((f) => ({ ...f, partId: Number(e.target.value), supplier: p?.defaultSupplier ?? f.supplier })); }}>
            {parts.filter((p) => p.active).map((p) => <MenuItem key={p.id} value={p.id}>{p.name} ({p.code})</MenuItem>)}
          </TextField>
          <TextField label="수량" type="number" required value={form.quantity || ''} onChange={(e) => setForm((f) => ({ ...f, quantity: Math.max(0, Number(e.target.value)) }))}
            slotProps={{ input: { endAdornment: part && <InputAdornment position="end">{part.unit}</InputAdornment> } }}
            helperText={part && form.quantity > 0 ? `금액 약 ${(part.unitCost * form.quantity).toLocaleString('ko-KR')}원` : undefined} />
          <TextField label="공급처" value={form.supplier} onChange={(e) => setForm((f) => ({ ...f, supplier: e.target.value }))} />
          <TextField label="로트 번호" value={form.lotNo} onChange={(e) => setForm((f) => ({ ...f, lotNo: e.target.value }))} helperText="비워두면 자동으로 붙입니다 (L-부품코드-날짜-순번)." />
          <TextField label="메모" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" onClick={submit} disabled={form.partId === '' || form.quantity < 1 || receive.isPending}>
          {receive.isPending ? <CircularProgress size={18} color="inherit" /> : '입고'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
