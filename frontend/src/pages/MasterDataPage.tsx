import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, Autocomplete, Box, Button, Card, CardActionArea, CardContent, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, InputAdornment, MenuItem, Stack, Switch, Tab, Table,
  TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import {
  useEquipment, useParts, useProduct, useProducts, useSaveBom, useSavePart, useSaveProduct, useSaveRouting, type PartInput,
  type ProductInput, type RoutingStepInput,
} from '../api/hooks';
import type { Part, PartCategory, Product, ProductDetail, StepType } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Code, EmptyState, Loading, PageHeader, QueryState } from '../components/common';
import { useNotify } from '../components/Notify';
import { PART_CATEGORY, STEP_TYPE } from '../labels';
import { fmtSec } from '../components/RouteSteps';
import { fmtNumber, fmtWon } from '../format';

/** 기준정보: 부품, 제품, BOM, 라우팅. 수정은 관리자만 하고 나머지 역할은 조회만 한다. */
export default function MasterDataPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'parts' ? 'parts' : 'products';
  const { hasRole } = useAuth();
  const isAdmin = hasRole('ADMIN');
  return (
    <>
      <PageHeader
        title="기준정보"
        description={isAdmin ? '제품마다 무엇으로 만드는지(BOM)와 어떤 순서로 만드는지(라우팅)를 정합니다.' : '조회 전용입니다. 수정은 관리자만 할 수 있습니다.'}
      />
      <Tabs value={tab} onChange={(_, v) => setParams({ tab: v })} sx={{ mb: 2 }}>
        <Tab value="products" label="제품 · BOM · 라우팅" />
        <Tab value="parts" label="부품" />
      </Tabs>
      {tab === 'products' ? <ProductsTab isAdmin={isAdmin} /> : <PartsTab isAdmin={isAdmin} />}
    </>
  );
}

// ---------------- 부품 ----------------


function PartsTab({ isAdmin }: { isAdmin: boolean }) {
  const { data = [], isLoading, error } = useParts();
  const [editing, setEditing] = useState<Part | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
  }, [data, search]);

  const columns: GridColDef<Part>[] = [
    { field: 'code', headerName: '코드', width: 130, renderCell: (p) => <Code strong>{p.value}</Code> },
    { field: 'name', headerName: '이름', flex: 1, minWidth: 200 },
    { field: 'category', headerName: '분류', width: 110, valueGetter: (_, r) => PART_CATEGORY[r.category] },
    { field: 'unit', headerName: '단위', width: 70 },
    { field: 'safetyStock', headerName: '안전재고', width: 100, type: 'number', valueFormatter: (v) => fmtNumber(v as number) },
    { field: 'unitCost', headerName: '단가', width: 100, type: 'number', valueFormatter: (v) => fmtWon(v as number) },
    { field: 'defaultSupplier', headerName: '기본 공급처', width: 130, valueGetter: (_, r) => r.defaultSupplier ?? '-' },
    { field: 'active', headerName: '사용', width: 80, renderCell: (p) => (p.row.active ? <Chip size="small" label="사용" color="success" variant="outlined" /> : <Chip size="small" label="중지" />) },
    ...(isAdmin ? [{
      field: 'edit', headerName: '', width: 60, sortable: false,
      renderCell: (p) => <IconButton size="small" onClick={() => setEditing(p.row)}><EditRoundedIcon fontSize="small" /></IconButton>,
    } as GridColDef<Part>] : []),
  ];

  return (
    <Card>
      <Stack direction="row" spacing={1.5} sx={{ p: 2, alignItems: 'center' }}>
        <TextField placeholder="코드·이름 검색" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ width: 260 }} />
        <Box sx={{ flex: 1 }} />
        {isAdmin && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEditing('new')}>부품 등록</Button>}
      </Stack>
      <QueryState isLoading={isLoading} error={error}>
        <Box sx={{ height: 600 }}>
          <DataGrid rows={rows} columns={columns} rowHeight={48} localeText={{ noRowsLabel: '부품이 없습니다.' }} />
        </Box>
      </QueryState>
      <PartDialog part={editing} onClose={() => setEditing(null)} />
    </Card>
  );
}

const EMPTY_PART: PartInput = { code: '', name: '', category: 'SWITCH', unit: 'ea', safetyStock: 0, unitCost: 0, defaultSupplier: '', active: true };

function PartDialog({ part, onClose }: { part: Part | 'new' | null; onClose: () => void }) {
  const notify = useNotify();
  const save = useSavePart();
  const [f, setF] = useState<PartInput>(EMPTY_PART);
  const isNew = part === 'new';
  useEffect(() => {
    if (part === 'new') setF(EMPTY_PART);
    else if (part) setF({ ...part, defaultSupplier: part.defaultSupplier ?? '' });
  }, [part]);

  const submit = async () => {
    try {
      await save.mutateAsync({ id: isNew ? undefined : (part as Part).id, input: { ...f, code: f.code.trim().toUpperCase(), defaultSupplier: f.defaultSupplier?.trim() || null } });
      notify.success(isNew ? '부품을 등록했습니다.' : '부품을 수정했습니다.');
      onClose();
    } catch (e) { notify.error(e); }
  };

  return (
    <Dialog open={!!part} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{isNew ? '부품 등록' : '부품 수정'}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2}>
          <Grid size={5}><TextField label="코드" required fullWidth value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} disabled={!isNew} helperText={isNew ? '예: SW-RED' : '코드는 바꿀 수 없습니다'} /></Grid>
          <Grid size={7}><TextField label="이름" required fullWidth value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Grid>
          <Grid size={6}>
            <TextField select label="분류" fullWidth value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as PartCategory })}>
              {(Object.keys(PART_CATEGORY) as PartCategory[]).map((c) => <MenuItem key={c} value={c}>{PART_CATEGORY[c]}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={6}><TextField label="단위" fullWidth value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Grid>
          <Grid size={6}><TextField label="안전재고" type="number" fullWidth value={f.safetyStock} onChange={(e) => setF({ ...f, safetyStock: Math.max(0, Number(e.target.value)) })} helperText="여유 수량이 이보다 적으면 경고" /></Grid>
          <Grid size={6}>
            <TextField label="단가" type="number" fullWidth value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: Math.max(0, Number(e.target.value)) })}
              slotProps={{ input: { endAdornment: <InputAdornment position="end">원</InputAdornment> } }} />
          </Grid>
          <Grid size={12}><TextField label="기본 공급처" fullWidth value={f.defaultSupplier ?? ''} onChange={(e) => setF({ ...f, defaultSupplier: e.target.value })} /></Grid>
          <Grid size={12}><FormControlLabel control={<Switch checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />} label="사용 중" /></Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" onClick={submit} disabled={!f.code.trim() || !f.name.trim() || save.isPending}>저장</Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------- 제품 · BOM ----------------

function ProductsTab({ isAdmin }: { isAdmin: boolean }) {
  const { data = [], isLoading, error } = useProducts();
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  useEffect(() => {
    if (selected == null && data.length) setSelected(data[0].id);
  }, [data, selected]);

  return (
    <QueryState isLoading={isLoading} error={error}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Stack spacing={1.5}>
            {data.map((p) => (
              <Card key={p.id} sx={{ borderColor: selected === p.id ? 'primary.main' : undefined, borderWidth: selected === p.id ? 2 : 1 }}>
                <CardActionArea onClick={() => setSelected(p.id)}>
                  <CardContent>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Code strong>{p.code}</Code>
                      {!p.active && <Chip size="small" label="판매 중지" />}
                    </Stack>
                    <Typography fontWeight={800} sx={{ mt: 0.5 }}>{p.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      판매가 {fmtWon(p.price)} · 자재 원가 {fmtWon(p.materialCost)}<br />부품 {p.bomLineCount}종 · 공정 {p.routingStepCount}단계
                    </Typography>
                    {p.price > 0 && (
                      <Typography variant="caption" color="success.main" fontWeight={700}>
                        자재 기준 마진 {(((p.price - p.materialCost) / p.price) * 100).toFixed(0)}%
                      </Typography>
                    )}
                  </CardContent>
                </CardActionArea>
              </Card>
            ))}
            {isAdmin && <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={() => setEditing('new')}>제품 등록</Button>}
          </Stack>
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          {selected != null ? (
            <Stack spacing={3}>
              <BomPanel productId={selected} isAdmin={isAdmin} onEdit={(p) => setEditing(p)} />
              <RoutingPanel productId={selected} isAdmin={isAdmin} />
            </Stack>
          ) : <Card><EmptyState title="제품을 고르세요." /></Card>}
        </Grid>
      </Grid>
      <ProductDialog product={editing} onClose={() => setEditing(null)} onCreated={(p) => setSelected(p.id)} />
    </QueryState>
  );
}

function BomPanel({ productId, isAdmin, onEdit }: { productId: number; isAdmin: boolean; onEdit: (p: Product) => void }) {
  const notify = useNotify();
  const { data, isLoading } = useProduct(productId);
  const { data: parts = [] } = useParts();
  const save = useSaveBom();
  const [editing, setEditing] = useState(false);
  const [lines, setLines] = useState<{ partId: number; quantity: number }[]>([]);
  const [adding, setAdding] = useState<Part | null>(null);

  useEffect(() => {
    if (data) setLines(data.bom.map((b) => ({ partId: b.partId, quantity: b.quantity })));
    setEditing(false);
  }, [data]);

  if (isLoading || !data) return <Card><Loading /></Card>;
  const partMap = new Map(parts.map((p) => [p.id, p]));
  const cost = lines.reduce((s, l) => s + (partMap.get(l.partId)?.unitCost ?? 0) * l.quantity, 0);

  const submit = async () => {
    try {
      await save.mutateAsync({ productId, lines });
      notify.success('BOM을 저장했습니다.');
      setEditing(false);
    } catch (e) { notify.error(e); }
  };

  return (
    <Card>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6">{data.product.name}</Typography>
            <Typography color="text.secondary" variant="body2">{data.product.description ?? '설명 없음'}</Typography>
            <Typography variant="subtitle2" sx={{ mt: 2 }}>BOM · 한 대에 들어가는 부품</Typography>
          </Box>
          {isAdmin && !editing && (
            <>
              <Button size="small" onClick={() => onEdit(data.product)}>제품 정보 수정</Button>
              <Button size="small" variant="contained" disabled={data.bomLocked} startIcon={data.bomLocked ? <LockRoundedIcon /> : <EditRoundedIcon />} onClick={() => setEditing(true)}>
                BOM 편집
              </Button>
            </>
          )}
        </Stack>
        {data.bomLocked && isAdmin && (
          <Alert severity="info" sx={{ mt: 2 }}>
            진행 중인 작업 지시가 이 BOM 기준으로 자재를 예약해 두었기 때문에, 작업 지시가 끝날 때까지 BOM을 바꿀 수 없습니다.
          </Alert>
        )}
      </CardContent>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>부품</TableCell>
              <TableCell>분류</TableCell>
              <TableCell align="right" sx={{ width: 120 }}>대당 수량</TableCell>
              <TableCell align="right">단가</TableCell>
              <TableCell align="right">금액</TableCell>
              {editing && <TableCell sx={{ width: 48 }} />}
            </TableRow>
          </TableHead>
          <TableBody>
            {lines.map((l, i) => {
              const p = partMap.get(l.partId);
              return (
                <TableRow key={l.partId}>
                  <TableCell>
                    <Typography fontWeight={700} fontSize={14}>{p?.name}</Typography>
                    <Typography variant="caption" color="text.secondary" className="mono">{p?.code}</Typography>
                  </TableCell>
                  <TableCell>{p ? PART_CATEGORY[p.category] : ''}</TableCell>
                  <TableCell align="right">
                    {editing ? (
                      <TextField size="small" type="number" value={l.quantity} sx={{ width: 90 }}
                        onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x)))} />
                    ) : `${l.quantity} ${p?.unit ?? ''}`}
                  </TableCell>
                  <TableCell align="right">{fmtWon(p?.unitCost)}</TableCell>
                  <TableCell align="right">{fmtWon((p?.unitCost ?? 0) * l.quantity)}</TableCell>
                  {editing && (
                    <TableCell>
                      <IconButton size="small" onClick={() => setLines(lines.filter((_, j) => j !== i))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
            <TableRow>
              <TableCell colSpan={4} sx={{ fontWeight: 800 }}>대당 자재 원가</TableCell>
              <TableCell align="right" sx={{ fontWeight: 800 }}>{fmtWon(cost)}</TableCell>
              {editing && <TableCell />}
            </TableRow>
          </TableBody>
        </Table>
      </Box>
      {editing && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ p: 2, alignItems: { sm: 'center' } }}>
          <Autocomplete
            sx={{ flex: 1 }}
            options={parts.filter((p) => p.active && !lines.some((l) => l.partId === p.id))}
            getOptionLabel={(p) => `${p.name} (${p.code})`}
            groupBy={(p) => PART_CATEGORY[p.category]}
            value={adding}
            onChange={(_, v) => setAdding(v)}
            renderInput={(p) => <TextField {...p} placeholder="부품 추가" size="small" />}
          />
          <Button variant="outlined" disabled={!adding} onClick={() => { if (adding) { setLines([...lines, { partId: adding.id, quantity: 1 }]); setAdding(null); } }}>추가</Button>
          <Box sx={{ flex: { sm: 0.2 } }} />
          <Button color="inherit" onClick={() => { setLines(data.bom.map((b) => ({ partId: b.partId, quantity: b.quantity }))); setEditing(false); }}>취소</Button>
          <Button variant="contained" onClick={submit} disabled={save.isPending || lines.length === 0}>
            {save.isPending ? <CircularProgress size={18} color="inherit" /> : 'BOM 저장'}
          </Button>
        </Stack>
      )}
    </Card>
  );
}

const EMPTY_PRODUCT: ProductInput = { code: '', name: '', description: '', price: 0, active: true };

const STEP_TYPES = Object.keys(STEP_TYPE) as StepType[];
const toInputs = (d: ProductDetail): RoutingStepInput[] =>
  d.routing.map((r) => ({ name: r.name, type: r.type, equipmentId: r.equipmentId, standardSeconds: r.standardSeconds }));

/** 서버와 같은 규칙을 미리 보여줘서, 저장을 눌러 보기 전에 뭐가 틀렸는지 알 수 있게 한다 */
function routingProblem(steps: RoutingStepInput[]): string | null {
  if (steps.length < 2) return '공정은 2개 이상이어야 합니다.';
  if (steps[0].type !== 'ASSEMBLY') return '첫 공정은 조립이어야 합니다. (부품 투입과 시리얼 발급이 여기서 일어납니다)';
  if (steps[steps.length - 1].type !== 'PACKING') return '마지막 공정은 포장이어야 합니다.';
  if (steps.filter((s) => s.type === 'ASSEMBLY').length > 1 || steps.filter((s) => s.type === 'PACKING').length > 1) {
    return '조립과 포장은 한 번씩만 넣을 수 있습니다.';
  }
  if (steps.some((s) => !s.name.trim())) return '공정 이름을 입력하세요.';
  return null;
}

/**
 * 라우팅: 제품 한 대가 거치는 공정 순서와, 각 공정을 하는 설비, 표준 시간.
 * 표준 시간은 OEE의 '성능'을 계산하는 기준이 된다.
 */
function RoutingPanel({ productId, isAdmin }: { productId: number; isAdmin: boolean }) {
  const notify = useNotify();
  const { data } = useProduct(productId);
  const { data: equipment = [] } = useEquipment();
  const save = useSaveRouting();
  const [editing, setEditing] = useState(false);
  const [steps, setSteps] = useState<RoutingStepInput[]>([]);

  useEffect(() => {
    if (data) setSteps(toInputs(data));
    setEditing(false);
  }, [data]);

  if (!data) return null;
  const eqMap = new Map(equipment.map((e) => [e.id, e]));
  const total = steps.reduce((sum, s) => sum + s.standardSeconds, 0);
  const problem = editing ? routingProblem(steps) : null;
  const set = (i: number, patch: Partial<RoutingStepInput>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...steps];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setSteps(next);
  };

  const submit = async () => {
    try {
      await save.mutateAsync({ productId, steps: steps.map((s) => ({ ...s, name: s.name.trim() })) });
      notify.success('라우팅을 저장했습니다.');
      setEditing(false);
    } catch (e) { notify.error(e); }
  };

  return (
    <Card>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="subtitle2">라우팅 · 만드는 순서</Typography>
            <Typography variant="body2" color="text.secondary">공정마다 설비와 표준 시간을 정합니다. 작업대는 이 순서대로만 진행됩니다.</Typography>
          </Box>
          {isAdmin && !editing && (
            <Button size="small" variant="contained" disabled={data.routingLocked} startIcon={data.routingLocked ? <LockRoundedIcon /> : <EditRoundedIcon />} onClick={() => setEditing(true)}>
              라우팅 편집
            </Button>
          )}
        </Stack>
        {data.routingLocked && isAdmin && (
          <Alert severity="info" sx={{ mt: 2 }}>공정 중인 유닛이 있어서 지금은 바꿀 수 없습니다. 모두 포장되거나 폐기되면 바꿀 수 있습니다.</Alert>
        )}
      </CardContent>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: 56 }}>순번</TableCell>
              <TableCell>공정</TableCell>
              <TableCell>종류</TableCell>
              <TableCell>설비</TableCell>
              <TableCell align="right">표준 시간</TableCell>
              {editing && <TableCell sx={{ width: 120 }} />}
            </TableRow>
          </TableHead>
          <TableBody>
            {steps.map((s, i) => {
              const eq = eqMap.get(s.equipmentId);
              return (
                <TableRow key={i}>
                  <TableCell className="mono">{(i + 1) * 10}</TableCell>
                  <TableCell>
                    {editing ? <TextField size="small" value={s.name} onChange={(e) => set(i, { name: e.target.value })} sx={{ width: 140 }} />
                      : <Typography fontWeight={700} fontSize={14}>{s.name}</Typography>}
                  </TableCell>
                  <TableCell>
                    {editing ? (
                      <TextField select size="small" value={s.type} onChange={(e) => set(i, { type: e.target.value as StepType })} sx={{ width: 100 }}>
                        {STEP_TYPES.map((t) => <MenuItem key={t} value={t}>{STEP_TYPE[t].label}</MenuItem>)}
                      </TextField>
                    ) : (
                      <Typography variant="body2" title={STEP_TYPE[s.type].hint}>{STEP_TYPE[s.type].label}</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {editing ? (
                      <TextField select size="small" value={s.equipmentId} onChange={(e) => set(i, { equipmentId: Number(e.target.value) })} sx={{ width: 190 }}>
                        {equipment.filter((e) => e.active || e.id === s.equipmentId).map((e) => <MenuItem key={e.id} value={e.id}>{e.code} {e.name}</MenuItem>)}
                      </TextField>
                    ) : (
                      <Typography variant="body2"><b className="mono">{eq?.code}</b> {eq?.name}</Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    {editing ? (
                      <TextField size="small" type="number" value={s.standardSeconds} sx={{ width: 110 }}
                        onChange={(e) => set(i, { standardSeconds: Math.max(1, Math.min(86400, Number(e.target.value))) })}
                        slotProps={{ input: { endAdornment: <InputAdornment position="end">초</InputAdornment> } }} />
                    ) : fmtSec(s.standardSeconds)}
                  </TableCell>
                  {editing && (
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <IconButton size="small" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUpwardRoundedIcon fontSize="small" /></IconButton>
                      <IconButton size="small" disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDownwardRoundedIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => setSteps(steps.filter((_, j) => j !== i))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
            <TableRow>
              <TableCell colSpan={4} sx={{ fontWeight: 800 }}>대당 표준 시간</TableCell>
              <TableCell align="right" sx={{ fontWeight: 800 }}>{fmtSec(total)}</TableCell>
              {editing && <TableCell />}
            </TableRow>
          </TableBody>
        </Table>
      </Box>
      {editing && (
        <Box sx={{ p: 2 }}>
          {problem && <Alert severity="warning" sx={{ mb: 1.5 }}>{problem}</Alert>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
            <Button
              variant="outlined" startIcon={<AddRoundedIcon />} disabled={steps.length >= 10 || equipment.length === 0}
              onClick={() => {
                const next = [...steps];
                // 새 공정은 포장 앞에 끼워 넣는다 (포장은 마지막 고정)
                const at = next.length && next[next.length - 1].type === 'PACKING' ? next.length - 1 : next.length;
                next.splice(at, 0, { name: '', type: 'INSPECTION', equipmentId: equipment[0].id, standardSeconds: 300 });
                setSteps(next);
              }}
            >
              공정 추가
            </Button>
            <Box sx={{ flex: 1 }} />
            <Button color="inherit" onClick={() => { setSteps(toInputs(data)); setEditing(false); }}>취소</Button>
            <Button variant="contained" onClick={submit} disabled={save.isPending || !!problem}>
              {save.isPending ? <CircularProgress size={18} color="inherit" /> : '라우팅 저장'}
            </Button>
          </Stack>
        </Box>
      )}
    </Card>
  );
}

function ProductDialog({ product, onClose, onCreated }: { product: Product | 'new' | null; onClose: () => void; onCreated: (p: Product) => void }) {
  const notify = useNotify();
  const save = useSaveProduct();
  const [f, setF] = useState<ProductInput>(EMPTY_PRODUCT);
  const isNew = product === 'new';
  useEffect(() => {
    if (product === 'new') setF(EMPTY_PRODUCT);
    else if (product) setF({ code: product.code, name: product.name, description: product.description ?? '', price: product.price, active: product.active });
  }, [product]);

  const submit = async () => {
    try {
      const p = await save.mutateAsync({ id: isNew ? undefined : (product as Product).id, input: { ...f, code: f.code.trim().toUpperCase(), description: f.description?.trim() || null } });
      notify.success(isNew ? '제품을 등록했습니다. 이제 BOM을 입력하세요.' : '제품을 수정했습니다.');
      if (isNew) onCreated(p);
      onClose();
    } catch (e) { notify.error(e); }
  };

  return (
    <Dialog open={!!product} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{isNew ? '제품 등록' : '제품 수정'}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2}>
          <Grid size={5}><TextField label="코드" required fullWidth value={f.code} disabled={!isNew} onChange={(e) => setF({ ...f, code: e.target.value })} helperText="시리얼 앞부분에 쓰입니다" /></Grid>
          <Grid size={7}><TextField label="이름" required fullWidth value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Grid>
          <Grid size={12}><TextField label="설명" fullWidth multiline minRows={2} value={f.description ?? ''} onChange={(e) => setF({ ...f, description: e.target.value })} /></Grid>
          <Grid size={6}>
            <TextField label="판매가" type="number" fullWidth value={f.price} onChange={(e) => setF({ ...f, price: Math.max(0, Number(e.target.value)) })}
              slotProps={{ input: { endAdornment: <InputAdornment position="end">원</InputAdornment> } }} />
          </Grid>
          <Grid size={6}><FormControlLabel control={<Switch checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />} label="판매 중" /></Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" onClick={submit} disabled={!f.code.trim() || !f.name.trim() || save.isPending}>저장</Button>
      </DialogActions>
    </Dialog>
  );
}
