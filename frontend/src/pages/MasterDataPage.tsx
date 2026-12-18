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
import { useParts, useProduct, useProducts, useSaveBom, useSavePart, useSaveProduct, type PartInput, type ProductInput } from '../api/hooks';
import type { Part, PartCategory, Product } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Code, EmptyState, Loading, PageHeader, QueryState } from '../components/common';
import { useNotify } from '../components/Notify';
import { PART_CATEGORY } from '../labels';
import { fmtNumber, fmtWon } from '../format';

/** 기준정보: 부품, 제품, BOM. 수정은 관리자만 하고 나머지 역할은 조회만 한다. */
export default function MasterDataPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'parts' ? 'parts' : 'products';
  const { hasRole } = useAuth();
  const isAdmin = hasRole('ADMIN');
  return (
    <>
      <PageHeader
        title="기준정보"
        description={isAdmin ? '부품과 제품, 제품 한 대에 들어가는 부품 구성표(BOM)를 관리합니다.' : '조회 전용입니다. 수정은 관리자만 할 수 있습니다.'}
      />
      <Tabs value={tab} onChange={(_, v) => setParams({ tab: v })} sx={{ mb: 2 }}>
        <Tab value="products" label="제품 · BOM" />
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
                      판매가 {fmtWon(p.price)} · 자재 원가 {fmtWon(p.materialCost)} · 부품 {p.bomLineCount}종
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
          {selected != null ? <BomPanel productId={selected} isAdmin={isAdmin} onEdit={(p) => setEditing(p)} /> : <Card><EmptyState title="제품을 고르세요." /></Card>}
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
