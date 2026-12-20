import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, ButtonBase, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Grid, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip as MuiTooltip, Typography,
} from '@mui/material';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDowntimes, useEquipment, useEquipmentAction, useOee } from '../api/hooks';
import type { DowntimeReason, Equipment, EquipmentOee, TimeBreakdown } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { EmptyState, PageHeader, QueryState, SectionCard, StatusChip } from '../components/common';
import { useNotify } from '../components/Notify';
import { DOWNTIME_REASON, EQUIPMENT_STATUS } from '../labels';
import { fmtDateTime, fmtRelative, fmtShortDate } from '../format';

const RANGES = [7, 14, 30];
const REASONS = Object.keys(DOWNTIME_REASON) as DowntimeReason[];

/** 85% 이상을 흔히 '세계 수준', 60% 안팎을 일반적인 공장 수준으로 본다 */
const oeeColor = (v: number | null) => (v == null ? 'text.disabled' : v >= 85 ? 'success.main' : v >= 60 ? 'warning.main' : 'error.main');
const pct = (v: number | null) => (v == null ? '-' : `${v.toFixed(1)}%`);

/** 시간 분해 막대의 네 구간. 색만으로 구분하지 않도록 범례에 이름과 분을 같이 쓴다. */
const LOSSES: { key: keyof TimeBreakdown; label: string; color: string; what: string }[] = [
  { key: 'downMinutes', label: '비가동', color: '#DC2626', what: '고장·셋업 등으로 멈춘 시간 → 가동률 손실' },
  { key: 'speedLossMinutes', label: '속도 손실', color: '#D97706', what: '표준 시간보다 느렸거나 작업 사이에 쉰 시간 → 성능 손실' },
  { key: 'qualityLossMinutes', label: '품질 손실', color: '#7C3AED', what: '불량품을 만드는 데 쓴 시간 → 품질 손실' },
  { key: 'fullyProductiveMinutes', label: '가치 시간', color: '#16A34A', what: '양품을 표준 속도로 만든 시간 = OEE' },
];

/**
 * 설비·가동률 화면.
 * MES에서 설비를 다루는 가장 기본 지표인 OEE(설비 종합 효율)를 보여준다.
 * OEE = 가동률 × 성능 × 품질. 셋 중 어디서 손해를 보는지 나눠 보는 게 핵심이라
 * 숫자 하나보다 "계획 시간이 어디로 새는지"를 시간 막대로 보여주는 데 힘을 줬다.
 */
export default function EquipmentPage() {
  const [days, setDays] = useState(14);
  const oee = useOee(days);
  const equipment = useEquipment();
  const downtimes = useDowntimes(days);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [stopping, setStopping] = useState<Equipment | null>(null);
  const action = useEquipmentAction();
  const notify = useNotify();

  const list = oee.data?.equipment ?? [];
  const selected = list.find((e) => e.equipmentId === selectedId) ?? list[0];
  const eqById = new Map((equipment.data ?? []).map((e) => [e.id, e]));

  const resume = async (e: Equipment) => {
    try {
      await action.mutateAsync({ id: e.id, action: 'resume' });
      notify.success(`${e.code} 재가동.`);
    } catch (err) { notify.error(err); }
  };

  return (
    <>
      <PageHeader
        title="설비·가동률"
        description="설비가 멈추면 여기서 기록합니다. 멈춘 설비의 공정은 작업대에서 처리할 수 없습니다."
        actions={
          <ToggleButtonGroup size="small" exclusive value={days} onChange={(_, v) => v && setDays(v)}>
            {RANGES.map((d) => <ToggleButton key={d} value={d}>{d}일</ToggleButton>)}
          </ToggleButtonGroup>
        }
      />
      <QueryState isLoading={oee.isLoading || equipment.isLoading} error={oee.error ?? equipment.error}>
        {oee.data && (
          <Stack spacing={3}>
            <OeeExplainer average={oee.data.averageOee} shift={`${oee.data.shiftStart.slice(0, 5)}–${oee.data.shiftEnd.slice(0, 5)}`} />

            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 2 }}>
              {list.map((e) => (
                <EquipmentCard
                  key={e.equipmentId} e={e} live={eqById.get(e.equipmentId)} selected={selected?.equipmentId === e.equipmentId}
                  onSelect={() => setSelectedId(e.equipmentId)}
                  onStop={(eq) => setStopping(eq)} onResume={resume} busy={action.isPending}
                />
              ))}
            </Box>

            {selected && <EquipmentDetail e={selected} days={days} />}

            <SectionCard title={`정지 이력 (${days}일)`} noPadding>
              {downtimes.data && downtimes.data.length === 0 ? <EmptyState title="이 기간에 멈춘 설비가 없습니다." /> : (
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>설비</TableCell>
                        <TableCell>사유</TableCell>
                        <TableCell>메모</TableCell>
                        <TableCell>정지</TableCell>
                        <TableCell>재가동</TableCell>
                        <TableCell align="right">시간</TableCell>
                        <TableCell>기록</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(downtimes.data ?? []).map((d) => (
                        <TableRow key={d.id} hover sx={{ bgcolor: d.endedAt ? undefined : 'rgba(220,38,38,0.05)' }}>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}><b>{d.equipmentCode}</b> {d.equipmentName}</TableCell>
                          <TableCell>{DOWNTIME_REASON[d.reason]}</TableCell>
                          <TableCell sx={{ maxWidth: 260 }}><Typography variant="body2" noWrap>{d.note ?? ''}</Typography></TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(d.startedAt)}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {d.endedAt ? fmtDateTime(d.endedAt) : <Chip size="small" color="error" label="정지 중" />}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{fmtMin(d.minutes)}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {d.reportedBy}{d.resolvedBy ? ` → ${d.resolvedBy}` : ''}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </SectionCard>
          </Stack>
        )}
      </QueryState>
      <StopDialog equipment={stopping} onClose={() => setStopping(null)} />
    </>
  );
}

function OeeExplainer({ average, shift }: { average: number | null; shift: string }) {
  const parts = [
    { name: '가동률', q: '멈추지 않고 돌았나', calc: '(계획 시간 − 정지) ÷ 계획 시간' },
    { name: '성능', q: '표준 속도로 만들었나', calc: '표준 시간 × 생산 수 ÷ 가동 시간' },
    { name: '품질', q: '양품을 만들었나', calc: '양품 수 ÷ 생산 수' },
  ];
  return (
    <Card>
      <CardContent>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'center' } }}>
          <Box sx={{ minWidth: 180 }}>
            <Typography variant="body2" color="text.secondary" fontWeight={600}>전체 평균 OEE</Typography>
            <Typography sx={{ fontSize: 40, fontWeight: 800, color: oeeColor(average), letterSpacing: '-0.02em', lineHeight: 1.2 }}>
              {average == null ? '-' : average.toFixed(1)}
              <Typography component="span" sx={{ fontSize: 18, fontWeight: 700, color: 'text.secondary', ml: 0.4 }}>%</Typography>
            </Typography>
            <Typography variant="caption" color="text.secondary">85% 이상 우수 · 60% 미만 개선 필요</Typography>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight={800} sx={{ mb: 1.2 }}>OEE = 가동률 × 성능 × 품질</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1.2 }}>
              {parts.map((p) => (
                <Box key={p.name} sx={{ p: 1.5, borderRadius: 2, bgcolor: '#F5F7FB' }}>
                  <Typography fontWeight={800} fontSize={14}>{p.name} <Typography component="span" color="text.secondary" fontSize={13}>· {p.q}</Typography></Typography>
                  <Typography variant="caption" color="text.secondary" className="mono">{p.calc}</Typography>
                </Box>
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              계획 시간 = 그날 첫 작업 시작부터 마지막 작업 끝까지 (근무 {shift} 안). 일감이 없어 쉰 시간은 손실로 치지 않습니다.
            </Typography>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

function EquipmentCard({ e, live, selected, onSelect, onStop, onResume, busy }: {
  e: EquipmentOee; live?: Equipment; selected: boolean; onSelect: () => void;
  onStop: (eq: Equipment) => void; onResume: (eq: Equipment) => void; busy: boolean;
}) {
  const status = live?.status ?? e.status;
  const down = status === 'DOWN';
  return (
    <Card sx={{ borderWidth: selected || down ? 2 : 1, borderColor: down ? 'error.main' : selected ? 'primary.main' : 'divider' }}>
      <ButtonBase onClick={onSelect} sx={{ display: 'block', width: '100%', textAlign: 'left', p: 2, pb: 1.5 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography className="mono" fontWeight={800} fontSize={13} color="text.secondary">{e.code}</Typography>
            <Typography fontWeight={800} noWrap>{e.name}</Typography>
          </Box>
          <StatusChip value={EQUIPMENT_STATUS[status]} />
        </Stack>
        <Stack direction="row" spacing={2} sx={{ mt: 1.5, alignItems: 'flex-end' }}>
          <Box>
            <Typography variant="caption" color="text.secondary">OEE</Typography>
            <Typography sx={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1, color: oeeColor(e.oee) }}>
              {e.oee == null ? '-' : e.oee.toFixed(0)}<Typography component="span" sx={{ fontSize: 14, color: 'text.secondary', ml: 0.3 }}>{e.oee == null ? '' : '%'}</Typography>
            </Typography>
          </Box>
          <Stack spacing={0.5} sx={{ flex: 1, pb: 0.4 }}>
            <MiniBar label="가동률" v={e.availability} />
            <MiniBar label="성능" v={e.performance} />
            <MiniBar label="품질" v={e.quality} />
          </Stack>
        </Stack>
      </ButtonBase>
      <Box sx={{ px: 2, pb: 1.5 }}>
        {down && live?.downtime ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" color="error" fontWeight={700} noWrap sx={{ minWidth: 0 }}>
              {DOWNTIME_REASON[live.downtime.reason]} · {fmtRelative(live.downtime.startedAt)}
              {live.downtime.note ? ` · ${live.downtime.note}` : ''}
            </Typography>
            <Button size="small" variant="contained" color="success" onClick={() => onResume(live)} disabled={busy} sx={{ flexShrink: 0 }}>재가동</Button>
          </Stack>
        ) : (
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">생산 {e.count} · 양품 {e.good}</Typography>
            {live && <Button size="small" color="error" onClick={() => onStop(live)}>정지 기록</Button>}
          </Stack>
        )}
      </Box>
    </Card>
  );
}

function MiniBar({ label, v }: { label: string; v: number | null }) {
  return (
    <Stack direction="row" spacing={0.8} sx={{ alignItems: 'center' }}>
      <Typography variant="caption" color="text.secondary" sx={{ width: 38, flexShrink: 0 }}>{label}</Typography>
      <Box sx={{ flex: 1, height: 6, borderRadius: 6, bgcolor: '#EBEEF5', overflow: 'hidden' }}>
        <Box sx={{ height: '100%', width: `${v ?? 0}%`, bgcolor: 'primary.main' }} />
      </Box>
      <Typography variant="caption" fontWeight={700} sx={{ width: 34, textAlign: 'right' }}>{v == null ? '-' : v.toFixed(0)}</Typography>
    </Stack>
  );
}

function EquipmentDetail({ e, days }: { e: EquipmentOee; days: number }) {
  const t = e.time;
  const reasons = (Object.entries(e.downtimeByReason) as [DowntimeReason, number][])
    .filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);
  const maxReason = reasons[0]?.[1] ?? 0;
  return (
    <Grid container spacing={2}>
      <Grid size={12}>
        <SectionCard
          title={`${e.code} ${e.name} · 계획 시간은 어디로 갔나`}
          subtitle={`최근 ${days}일 중 작업이 있던 ${e.plannedDays}일, 계획 시간 ${fmtMin(t.plannedMinutes)}`}
        >
          {t.plannedMinutes === 0 ? <EmptyState title="이 기간에 가동 기록이 없습니다." /> : (
            <>
              <Box sx={{ display: 'flex', gap: '2px', height: 34, borderRadius: 1, overflow: 'hidden', mt: 1 }}>
                {LOSSES.map((l) => {
                  const m = t[l.key];
                  if (m <= 0) return null;
                  return (
                    <MuiTooltip key={l.key} title={`${l.label} ${fmtMin(m)} (${((m / t.plannedMinutes) * 100).toFixed(1)}%)`}>
                      <Box sx={{ width: `${(m / t.plannedMinutes) * 100}%`, bgcolor: l.color, minWidth: 3 }} />
                    </MuiTooltip>
                  );
                })}
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 1.5, mt: 2 }}>
                {LOSSES.map((l) => (
                  <Stack key={l.key} direction="row" spacing={1}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: l.color, mt: 0.7, flexShrink: 0 }} />
                    <Box>
                      <Typography fontWeight={800} fontSize={14}>
                        {l.label} {fmtMin(t[l.key])}
                        <Typography component="span" color="text.secondary" fontSize={13}> · {((t[l.key] / t.plannedMinutes) * 100).toFixed(1)}%</Typography>
                      </Typography>
                      <Typography variant="caption" color="text.secondary">{l.what}</Typography>
                    </Box>
                  </Stack>
                ))}
              </Box>
            </>
          )}
        </SectionCard>
      </Grid>
      <Grid size={{ xs: 12, lg: 8 }}>
        <SectionCard title="일별 OEE" subtitle="막대에 올리면 그날의 가동률·성능·품질. 빈 칸은 작업이 없던 날">
          <Box sx={{ height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={e.daily} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E8F0" />
                <XAxis dataKey="date" tickFormatter={fmtShortDate} tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 12 }} unit="%" />
                <ReferenceLine y={85} stroke="#16A34A" strokeDasharray="4 4" label={{ value: '85%', position: 'insideTopRight', fontSize: 11, fill: '#16A34A' }} />
                <Tooltip content={<DayTooltip />} cursor={{ fill: 'rgba(47,91,234,0.06)' }} />
                <Bar dataKey="oee" name="OEE" fill="#2F5BEA" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </SectionCard>
      </Grid>
      <Grid size={{ xs: 12, lg: 4 }}>
        <SectionCard title="정지 사유" subtitle="가동률을 깎은 시간">
          {reasons.length === 0 ? <EmptyState title="멈춘 적이 없습니다." /> : (
            <Stack spacing={1.4} sx={{ mt: 1 }}>
              {reasons.map(([r, m]) => (
                <Box key={r}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.4 }}>
                    <Typography variant="body2" fontWeight={700}>{DOWNTIME_REASON[r]}</Typography>
                    <Typography variant="body2" fontWeight={700}>{fmtMin(m)}</Typography>
                  </Stack>
                  <Box sx={{ height: 10, borderRadius: 10, bgcolor: '#EBEEF5', overflow: 'hidden' }}>
                    <Box sx={{ height: '100%', width: `${(m / maxReason) * 100}%`, bgcolor: '#DC2626' }} />
                  </Box>
                </Box>
              ))}
            </Stack>
          )}
        </SectionCard>
      </Grid>
    </Grid>
  );
}

interface DayTooltipProps {
  active?: boolean;
  payload?: { payload: EquipmentOee['daily'][number] }[];
}

function DayTooltip({ active, payload }: DayTooltipProps) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, p: 1.2, boxShadow: 2, minWidth: 150 }}>
      <Typography fontWeight={800} fontSize={13}>{fmtShortDate(d.date)}</Typography>
      {d.oee == null ? (
        <Typography variant="caption" color="text.secondary">작업 없음</Typography>
      ) : (
        <>
          <Typography fontSize={13}>OEE <b>{pct(d.oee)}</b></Typography>
          <Typography variant="caption" color="text.secondary" component="div">
            가동률 {pct(d.availability)} · 성능 {pct(d.performance)} · 품질 {pct(d.quality)}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="div">
            생산 {d.count}{d.downMinutes > 0 ? ` · 정지 ${fmtMin(d.downMinutes)}` : ''}
          </Typography>
        </>
      )}
    </Box>
  );
}

function StopDialog({ equipment, onClose }: { equipment: Equipment | null; onClose: () => void }) {
  const notify = useNotify();
  const action = useEquipmentAction();
  const { user } = useAuth();
  const [reason, setReason] = useState<DowntimeReason | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => { if (equipment) { setReason(null); setNote(''); } }, [equipment]);

  const submit = async () => {
    if (!equipment || !reason) return;
    try {
      await action.mutateAsync({ id: equipment.id, action: 'stop', reason, note: note.trim() || null });
      notify.success(`${equipment.code} 정지 기록.`);
      onClose();
    } catch (e) { notify.error(e); }
  };

  return (
    <Dialog open={!!equipment} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        설비 정지 기록
        {equipment && <Typography color="text.secondary" fontSize={14}>{equipment.code} {equipment.name}</Typography>}
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>사유 <Typography component="span" color="error">*</Typography></Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1, mb: 2 }}>
          {REASONS.map((r) => (
            <Button key={r} variant={reason === r ? 'contained' : 'outlined'} color={reason === r ? 'error' : 'inherit'} onClick={() => setReason(r)}>
              {DOWNTIME_REASON[r]}
            </Button>
          ))}
        </Box>
        <TextField label="메모 (선택)" value={note} onChange={(e) => setNote(e.target.value)} fullWidth multiline minRows={2} />
        <Alert severity="info" sx={{ mt: 2 }}>
          지금 시각부터 정지로 기록됩니다{user ? ` (기록자 ${user.name})` : ''}. 다시 돌리면 '재가동'을 누르세요.
        </Alert>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" color="error" onClick={submit} disabled={!reason || action.isPending}>
          {action.isPending ? <CircularProgress size={18} color="inherit" /> : '정지'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function fmtMin(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}분`;
  return r === 0 ? `${h}시간` : `${h}시간 ${r}분`;
}
