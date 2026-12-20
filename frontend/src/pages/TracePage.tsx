import { useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Grid, Link, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { errorMessage } from '../api/client';
import { useLotTrace, useTraceSearch, useUnitTrace } from '../api/hooks';
import type { Lot, LotTrace, SearchHit, UnitStatus, UnitTrace } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Code, EmptyState, Loading, PageHeader, SectionCard, StatusChip } from '../components/common';
import { DEFECT, LOT_STATUS, PART_CATEGORY, UNIT_STATUS } from '../labels';
import { RouteSteps } from '../components/RouteSteps';
import { fmtDate, fmtDateTime } from '../format';
import { LotActionDialog } from './InventoryPage';

/**
 * 추적 화면: 개요의 핵심 가치 2번 "양방향 추적".
 * - 정방향(시리얼 → 부품 로트): 고객이 불량을 신고했을 때, 그 제품에 어떤 로트가 들어갔는지
 * - 역방향(로트 → 완제품): 불량 로트를 발견했을 때, 그 로트가 들어간 제품과 이미 출하된 고객이 누구인지(리콜 범위)
 */
export default function TracePage() {
  const [params, setParams] = useSearchParams();
  const serial = params.get('serial');
  const lot = params.get('lot');
  const mode: 'unit' | 'lot' = lot ? 'lot' : 'unit';
  const [input, setInput] = useState(serial ?? lot ?? '');
  const search = useTraceSearch(input);

  useEffect(() => setInput(serial ?? lot ?? ''), [serial, lot]);

  const go = (type: 'UNIT' | 'LOT', key: string) =>
    setParams(type === 'UNIT' ? { serial: key } : { lot: key });

  return (
    <>
      <PageHeader title="추적" description="시리얼 번호로 들어간 부품 로트를, 로트 번호로 그 로트가 들어간 완제품과 고객을 찾습니다." />
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
            {(serial || lot) && (
              <Chip
                label={mode === 'unit' ? '정방향: 제품 → 부품 로트' : '역방향: 부품 로트 → 제품'}
                color={mode === 'unit' ? 'primary' : 'secondary'}
              />
            )}
            <Autocomplete<SearchHit, false, false, true>
              freeSolo
              sx={{ flex: 1 }}
              options={search.data ?? []}
              filterOptions={(x) => x}
              getOptionLabel={(o) => (typeof o === 'string' ? o : o.key)}
              inputValue={input}
              onInputChange={(_, v) => setInput(v)}
              onChange={(_, v) => {
                if (!v) return;
                if (typeof v === 'string') {
                  const s = v.trim().toUpperCase();
                  go(s.startsWith('L-') ? 'LOT' : 'UNIT', s);
                } else go(v.type, v.key);
              }}
              renderOption={(props, o) => (
                <li {...props} key={`${o.type}-${o.key}`}>
                  <Chip size="small" label={o.type === 'UNIT' ? '시리얼' : '로트'} color={o.type === 'UNIT' ? 'primary' : 'secondary'} sx={{ mr: 1.5, minWidth: 52 }} />
                  <Code strong>{o.key}</Code>
                  <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>{o.label}</Typography>
                </li>
              )}
              renderInput={(p) => <TextField {...p} placeholder="시리얼(KL65-…) 또는 로트(L-…) 두 글자 이상 입력" />}
            />
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            방향은 입력값으로 자동 결정됩니다. 결과의 로트·시리얼을 누르면 반대 방향으로 이어서 추적합니다.
          </Typography>
        </CardContent>
      </Card>
      {serial ? <UnitView serial={serial} /> : lot ? <LotView lotNo={lot} /> : (
        <Card>
          <EmptyState title="추적할 시리얼이나 로트를 입력하세요." description="예시: 품질 화면의 의심 로트, 또는 작업대에서 본 시리얼" />
        </Card>
      )}
    </>
  );
}

// ------------- 정방향: 시리얼 → 로트 -------------

function UnitView({ serial }: { serial: string }) {
  const { data, isLoading, error } = useUnitTrace(serial);
  if (isLoading) return <Loading />;
  if (error) return <Alert severity="warning">{errorMessage(error)}</Alert>;
  if (!data) return null;
  return <UnitTraceView t={data} />;
}

function UnitTraceView({ t }: { t: UnitTrace }) {
  const u = t.unit;
  const held = t.materials.filter((m) => m.lotStatus === 'ON_HOLD');
  return (
    <Grid container spacing={3}>
      <Grid size={12}>
        <Card>
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'center' } }}>
              <Box sx={{ flex: 1 }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Typography className="mono" fontWeight={800} fontSize={24}>{u.serialNo}</Typography>
                  <StatusChip value={UNIT_STATUS[u.status]} size="medium" />
                  {u.reworkCount > 0 && <Chip label={`재작업 ${u.reworkCount}회`} color="warning" variant="outlined" size="small" />}
                </Stack>
                <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                  {u.product.name} · <Link component={RouterLink} to={`/work-orders/${u.workOrderId}`}>{u.woNo}</Link> · 조립 {fmtDateTime(u.assembledAt)} ({u.assembledBy})
                </Typography>
              </Box>
              <Box sx={{ minWidth: 240 }}>
                <Typography variant="caption" color="text.secondary">고객</Typography>
                {t.order ? (
                  <>
                    <Typography fontWeight={700}>{t.order.customerName}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t.order.orderNo}{t.order.shippedAt ? ` · ${fmtDate(t.order.shippedAt)} 출하` : ' · 미출하'}{t.order.trackingNo ? ` · ${t.order.trackingNo}` : ''}
                    </Typography>
                  </>
                ) : <Typography color="text.secondary">재고 생산 (주문 없음)</Typography>}
              </Box>
            </Stack>
            {u.route.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <RouteSteps route={u.route} failed={u.status === 'FAILED'} />
              </Box>
            )}
            {held.length > 0 && (
              <Alert severity="error" icon={<WarningAmberRoundedIcon />} sx={{ mt: 2 }}>
                이 제품에 격리된 로트 {held.length}개가 들어갔습니다: {held.map((m) => m.lotNo).join(', ')}
              </Alert>
            )}
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, lg: 8 }}>
        <SectionCard title={`투입된 부품 로트 (${t.materials.length})`} subtitle="로트를 누르면 같은 로트가 들어간 다른 제품을 찾습니다." noPadding>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>부품</TableCell>
                  <TableCell>로트</TableCell>
                  <TableCell>공급처</TableCell>
                  <TableCell>입고일</TableCell>
                  <TableCell align="right">수량</TableCell>
                  <TableCell>로트 상태</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {t.materials.map((m) => (
                  <TableRow key={`${m.lotId}`} hover sx={{ bgcolor: m.lotStatus === 'ON_HOLD' ? 'rgba(220,38,38,0.05)' : undefined }}>
                    <TableCell>
                      <Typography fontWeight={700} fontSize={14}>{m.partName}</Typography>
                      <Typography variant="caption" color="text.secondary">{PART_CATEGORY[m.category]}</Typography>
                    </TableCell>
                    <TableCell>
                      <Button component={RouterLink} to={`/trace?lot=${encodeURIComponent(m.lotNo)}`} size="small" endIcon={<ArrowForwardRoundedIcon />} sx={{ fontFamily: 'JetBrains Mono, monospace' }}>
                        {m.lotNo}
                      </Button>
                    </TableCell>
                    <TableCell>{m.supplier ?? '-'}</TableCell>
                    <TableCell>{fmtDate(m.receivedAt)}</TableCell>
                    <TableCell align="right">{m.quantity}</TableCell>
                    <TableCell>
                      <StatusChip value={LOT_STATUS[m.lotStatus]} />
                      {m.holdReason && <Typography variant="caption" color="error" sx={{ display: 'block' }}>{m.holdReason}</Typography>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </SectionCard>
      </Grid>
      <Grid size={{ xs: 12, lg: 4 }}>
        <SectionCard title="공정 이력" subtitle="공정마다 언제, 어느 설비에서, 누가 했는지">
          <Timeline items={[
            ...t.operations.map((o) => {
              const insp = o.stepType === 'INSPECTION'
                ? t.inspections.find((i) => i.inspectedAt === o.completedAt && i.stepName === o.stepName)
                : undefined;
              const failed = !o.ok;
              return {
                at: o.completedAt, by: `${o.operator} · ${o.equipmentCode}`,
                color: failed ? 'error.main' : o.stepType === 'PACKING' ? 'warning.main' : o.stepType === 'INSPECTION' ? 'success.main' : 'primary.main',
                title: o.stepType === 'INSPECTION'
                  ? `${o.stepName} ${failed ? `불합격${insp?.defectType ? ` · ${DEFECT[insp.defectType].label}` : ''}` : '합격'}`
                  : `${o.stepName} 완료`,
                note: insp?.note,
              };
            }),
            ...(u.shippedAt ? [{ at: u.shippedAt, title: '출하', by: '', color: 'success.main' }] : []),
          ].sort((a, b) => a.at.localeCompare(b.at))} />
        </SectionCard>
      </Grid>
    </Grid>
  );
}

function Timeline({ items }: { items: { at: string; title: string; by: string; color: string; note?: string | null }[] }) {
  return (
    <Box>
      {items.map((it, i) => (
        <Stack key={i} direction="row" spacing={1.5}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: it.color, mt: 0.6 }} />
            {i < items.length - 1 && <Box sx={{ width: 2, flex: 1, bgcolor: 'divider', my: 0.5 }} />}
          </Box>
          <Box sx={{ pb: 2 }}>
            <Typography fontWeight={700} fontSize={14}>{it.title}</Typography>
            <Typography variant="caption" color="text.secondary">{fmtDateTime(it.at)}{it.by ? ` · ${it.by}` : ''}</Typography>
            {it.note && <Typography variant="body2" color="text.secondary">{it.note}</Typography>}
          </Box>
        </Stack>
      ))}
    </Box>
  );
}

// ------------- 역방향: 로트 → 완제품 -------------

function LotView({ lotNo }: { lotNo: string }) {
  const { data, isLoading, error } = useLotTrace(lotNo);
  if (isLoading) return <Loading />;
  if (error) return <Alert severity="warning">{errorMessage(error)}</Alert>;
  if (!data) return null;
  return <LotTraceView t={data} />;
}

const STATUS_ORDER: UnitStatus[] = ['IN_PROCESS', 'FAILED', 'PACKED', 'SHIPPED', 'SCRAPPED'];

function LotTraceView({ t }: { t: LotTrace }) {
  const { hasRole } = useAuth();
  const isMgr = hasRole('ADMIN', 'MANAGER');
  const [hold, setHold] = useState<Lot | null>(null);
  const [filter, setFilter] = useState<UnitStatus | 'ALL'>('ALL');
  const l = t.lot;
  const shipped = t.statusCounts.SHIPPED ?? 0;
  const inHouse = t.units.filter((u) => u.status !== 'SHIPPED' && u.status !== 'SCRAPPED').length;
  // 재작업 후 합격한 유닛도 불량 이력은 남아야 하므로, 현재 상태가 아니라 검사 불합격 기록 건수로 센다
  const failed = Object.values(t.defects).reduce((s, n) => s + (n ?? 0), 0);
  const rows = filter === 'ALL' ? t.units : t.units.filter((u) => u.status === filter);
  const defects = Object.entries(t.defects).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));

  return (
    <Grid container spacing={3}>
      <Grid size={12}>
        <Card>
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'center' } }}>
              <Box sx={{ flex: 1 }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Typography className="mono" fontWeight={800} fontSize={24}>{l.lotNo}</Typography>
                  <StatusChip value={LOT_STATUS[l.status]} size="medium" />
                </Stack>
                <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                  {l.partName} ({l.partCode}) · {l.supplier ?? '공급처 미기재'} · {fmtDate(l.receivedAt)} 입고 {l.receivedQty}{l.unit} · 잔량 {l.remainingQty}{l.unit}
                </Typography>
                {l.holdReason && <Typography color="error" sx={{ mt: 0.5 }}>격리 사유: {l.holdReason}</Typography>}
              </Box>
              {isMgr && l.status === 'AVAILABLE' && (
                <Button variant="contained" color="error" onClick={() => setHold(l)}>이 로트 격리</Button>
              )}
            </Stack>
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 6, md: 3 }}><Summary label="투입된 완제품" value={t.units.length} hint={`부품 ${t.consumedQty}${l.unit} 사용`} /></Grid>
      <Grid size={{ xs: 6, md: 3 }}><Summary label="이미 출하됨" value={shipped} hint={t.shippedCustomers.length ? `고객 ${t.shippedCustomers.length}곳` : undefined} danger={shipped > 0 && failed > 0} /></Grid>
      <Grid size={{ xs: 6, md: 3 }}><Summary label="사내 보관 중" value={inHouse} hint="출하 전 점검 가능" /></Grid>
      <Grid size={{ xs: 6, md: 3 }}><Summary label="검사 불합격 기록" value={failed} danger={failed > 0} hint={defects.map(([d, c]) => `${DEFECT[d as keyof typeof DEFECT].label} ${c}`).join(', ') || undefined} /></Grid>

      {shipped > 0 && failed > 0 && (
        <Grid size={12}>
          <Alert severity="warning">
            <b>리콜 검토 대상 고객:</b> {t.shippedCustomers.join(', ')}. 이 로트가 들어간 제품이 이미 출하됐고, 같은 로트에서 불량이 나왔습니다.
          </Alert>
        </Grid>
      )}

      <Grid size={12}>
        <SectionCard
          title="이 로트가 들어간 완제품"
          noPadding
          action={
            <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
              <Chip size="small" label={`전체 ${t.units.length}`} color={filter === 'ALL' ? 'primary' : 'default'} onClick={() => setFilter('ALL')} />
              {STATUS_ORDER.filter((s) => t.statusCounts[s]).map((s) => (
                <Chip key={s} size="small" label={`${UNIT_STATUS[s].label} ${t.statusCounts[s]}`} color={filter === s ? 'primary' : 'default'} onClick={() => setFilter(s)} />
              ))}
            </Stack>
          }
        >
          {rows.length === 0 ? <EmptyState title="아직 이 로트가 투입된 제품이 없습니다." /> : (
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>시리얼</TableCell>
                    <TableCell>제품</TableCell>
                    <TableCell>상태</TableCell>
                    <TableCell>불량</TableCell>
                    <TableCell>고객 / 주문</TableCell>
                    <TableCell>조립</TableCell>
                    <TableCell>출하</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((u) => (
                    <TableRow key={u.unitId} hover>
                      <TableCell>
                        <Button component={RouterLink} to={`/trace?serial=${encodeURIComponent(u.serialNo)}`} size="small" startIcon={<ArrowBackRoundedIcon />} sx={{ fontFamily: 'JetBrains Mono, monospace' }}>
                          {u.serialNo}
                        </Button>
                      </TableCell>
                      <TableCell>{u.productName}</TableCell>
                      <TableCell><StatusChip value={UNIT_STATUS[u.status]} /></TableCell>
                      <TableCell>{u.lastDefect ? <Typography variant="body2" color="error">{DEFECT[u.lastDefect].label}</Typography> : '-'}</TableCell>
                      <TableCell>{u.order ? `${u.order.customerName} · ${u.order.orderNo}` : '재고 생산'}</TableCell>
                      <TableCell>{fmtDate(u.assembledAt)}</TableCell>
                      <TableCell>{fmtDate(u.shippedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </SectionCard>
      </Grid>
      <LotActionDialog state={hold ? { kind: 'hold', lot: hold } : null} onClose={() => setHold(null)} />
    </Grid>
  );
}

function Summary({ label, value, hint, danger }: { label: string; value: number; hint?: string; danger?: boolean }) {
  return (
    <Card sx={{ height: '100%', borderColor: danger ? 'error.main' : undefined }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary" fontWeight={600}>{label}</Typography>
        <Typography fontSize={28} fontWeight={800} color={danger ? 'error.main' : undefined}>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </CardContent>
    </Card>
  );
}
