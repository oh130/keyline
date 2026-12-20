import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Grid, InputAdornment, List, ListItemButton, ListItemText,
  Stack, Tab, Tabs, TextField, Typography,
} from '@mui/material';
import QrCodeScannerRoundedIcon from '@mui/icons-material/QrCodeScannerRounded';
import BuildRoundedIcon from '@mui/icons-material/BuildRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import SettingsSuggestRoundedIcon from '@mui/icons-material/SettingsSuggestRounded';
import { errorMessage } from '../api/client';
import { useAssemble, useUnit, useUnitAction, useUnitQueue, useWorkOrders } from '../api/hooks';
import type { Unit, WorkOrderSummary } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Code, EmptyState, PageHeader, ProgressBar, StatusChip } from '../components/common';
import { FailedUnitDialog, InspectDialog } from '../components/UnitActionDialog';
import { useNotify } from '../components/Notify';
import { DEFECT, UNIT_STATUS } from '../labels';
import { RouteSteps } from '../components/RouteSteps';
import { fmtRelative } from '../format';

/**
 * 대기열은 유닛의 "지금 공정" 종류로 나눈다. 같은 '검사'라도 제품마다 공정 이름(기능 검사, 외관 검사)이 달라서
 * 목록 한 줄마다 공정 이름과 설비를 같이 보여준다.
 */
type QueueKey = 'PROCESS' | 'INSPECTION' | 'PACKING' | 'FAILED';
const QUEUES: { key: QueueKey; label: string; icon: JSX.Element; action: string }[] = [
  { key: 'PROCESS', label: '작업', icon: <SettingsSuggestRoundedIcon fontSize="small" />, action: '완료' },
  { key: 'INSPECTION', label: '검사', icon: <FactCheckRoundedIcon fontSize="small" />, action: '검사' },
  { key: 'PACKING', label: '포장', icon: <Inventory2RoundedIcon fontSize="small" />, action: '포장' },
  { key: 'FAILED', label: '불합격', icon: <ReportProblemRoundedIcon fontSize="small" />, action: '처리' },
];

function queueOf(u: Unit): QueueKey | null {
  if (u.status === 'FAILED') return 'FAILED';
  const t = u.currentStep?.type;
  return t === 'PROCESS' || t === 'INSPECTION' || t === 'PACKING' ? t : null;
}

/**
 * 작업대: 작업자가 하루 종일 띄워 두는 화면.
 * 1) 시리얼을 스캔(입력)하면 그 유닛의 상태에 맞는 다음 동작 하나만 크게 보여준다.
 * 2) 오른쪽은 공정별 대기열이라 스캐너 없이도 눌러서 처리할 수 있다.
 * 3) 아래는 내게 배정된 작업 지시와 "1대 조립 완료" 버튼.
 */
export default function WorkstationPage() {
  const { user, hasRole } = useAuth();
  const isMgr = hasRole('ADMIN', 'MANAGER');
  const notify = useNotify();
  const navigate = useNavigate();
  const [scan, setScan] = useState('');
  const [serial, setSerial] = useState<string | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);
  const scanned = useUnit(serial);
  const [queue, setQueue] = useState<QueueKey>('INSPECTION');
  const queues = useUnitQueue(['IN_PROCESS', 'FAILED']);
  const { data: wos = [] } = useWorkOrders();
  const unitAction = useUnitAction();
  const assemble = useAssemble();
  const [inspecting, setInspecting] = useState<Unit | null>(null);
  const [handlingFailed, setHandlingFailed] = useState<Unit | null>(null);

  const grouped = useMemo(() => {
    const g: Record<QueueKey, Unit[]> = { PROCESS: [], INSPECTION: [], PACKING: [], FAILED: [] };
    (queues.data ?? []).forEach((u) => { const k = queueOf(u); if (k) g[k].push(u); });
    return g;
  }, [queues.data]);

  const myWos = wos.filter((w) => (w.status === 'RELEASED' || w.status === 'IN_PROGRESS') && (isMgr || w.assignee?.id === user?.id));

  const refocus = () => setTimeout(() => scanRef.current?.focus(), 50);

  // 작업·포장은 누르면 바로 기록, 검사는 결과 입력 창, 불합격은 재작업/폐기 창
  const finish = async (u: Unit, kind: 'process' | 'pack') => {
    try {
      const after = await unitAction.mutateAsync({ serial: u.serialNo, action: { kind } });
      notify.success(kind === 'pack'
        ? `${u.serialNo} 포장 완료.`
        : `${u.serialNo} ${u.currentStep?.name} 완료. 다음: ${after.currentStep?.name ?? '-'}`);
      refocus();
    } catch (e) { notify.error(e); }
  };

  const act = (u: Unit) => {
    if (u.status === 'FAILED') return setHandlingFailed(u);
    const t = u.currentStep?.type;
    if (t === 'INSPECTION') setInspecting(u);
    else if (t === 'PROCESS') finish(u, 'process');
    else if (t === 'PACKING') finish(u, 'pack');
  };

  const doAssemble = async (w: WorkOrderSummary) => {
    try {
      const u = await assemble.mutateAsync(w.id);
      notify.success(`${u.serialNo} 조립 완료. 다음: ${u.currentStep?.name ?? '-'}`);
      setSerial(u.serialNo);
      setScan(u.serialNo);
    } catch (e) { notify.error(e); }
  };

  return (
    <>
      <PageHeader title="작업대" description={`${user?.name}님, 시리얼을 스캔하거나 대기열에서 골라 다음 공정을 기록하세요.`} />
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Box
                component="form"
                onSubmit={(e) => { e.preventDefault(); const s = scan.trim().toUpperCase(); if (s) { setSerial(s); setScan(s); } }}
              >
                <TextField
                  inputRef={scanRef}
                  autoFocus fullWidth placeholder="시리얼 번호 스캔 또는 입력 후 Enter (예: KL65-…)"
                  value={scan} onChange={(e) => setScan(e.target.value)}
                  slotProps={{
                    input: {
                      startAdornment: <InputAdornment position="start"><QrCodeScannerRoundedIcon /></InputAdornment>,
                      sx: { fontSize: 20, fontWeight: 700, letterSpacing: '0.02em', py: 0.5 },
                    },
                  }}
                />
              </Box>
              <Box sx={{ mt: 2, minHeight: 150 }}>
                {!serial ? (
                  <Typography color="text.secondary" sx={{ textAlign: 'center', py: 5 }}>
                    스캔한 유닛이 여기에 나타납니다.
                  </Typography>
                ) : scanned.isLoading ? (
                  <Box sx={{ py: 5, display: 'grid', placeItems: 'center' }}><CircularProgress size={26} /></Box>
                ) : scanned.error ? (
                  <Alert severity="warning">{errorMessage(scanned.error)}</Alert>
                ) : scanned.data && (
                  <ScannedUnit u={scanned.data} onAct={act} busy={unitAction.isPending} onTrace={() => navigate(`/trace?serial=${encodeURIComponent(scanned.data!.serialNo)}`)} />
                )}
              </Box>
            </CardContent>
          </Card>

          <Typography variant="h6" sx={{ mb: 1.5 }}>{isMgr ? '진행 중인 작업 지시' : '내 작업 지시'}</Typography>
          {myWos.length === 0 ? (
            <Card><EmptyState title="조립할 작업 지시가 없습니다." description={isMgr ? '작업 지시를 승인하면 여기에 나타납니다.' : '생산 담당이 배정하면 여기에 나타납니다.'} /></Card>
          ) : (
            <Stack spacing={1.5}>
              {myWos.map((w) => {
                // progress.built는 폐기를 뺀 조립 대수 (서버의 remainingToBuild와 같은 기준)
                const remaining = w.quantity - w.progress.built;
                return (
                  <Card key={w.id}>
                    <CardContent sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
                      <Box sx={{ flex: 1, minWidth: 200, cursor: 'pointer' }} onClick={() => navigate(`/work-orders/${w.id}`)}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Code strong>{w.woNo}</Code>
                          {isMgr && <Typography variant="caption" color="text.secondary">{w.assignee?.name ?? '미배정'}</Typography>}
                        </Stack>
                        <Typography fontWeight={700} sx={{ my: 0.5 }}>{w.product.name} × {w.quantity}</Typography>
                        <ProgressBar progress={w.progress} quantity={w.quantity} />
                      </Box>
                      <Button
                        variant="contained" size="large" startIcon={<BuildRoundedIcon />}
                        disabled={remaining <= 0 || assemble.isPending}
                        onClick={() => doAssemble(w)}
                        sx={{ whiteSpace: 'nowrap', px: 3 }}
                      >
                        {remaining > 0 ? `1대 조립 (남은 ${remaining})` : '조립 끝'}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </Stack>
          )}
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
            <Tabs value={queue} onChange={(_, v) => setQueue(v)} variant="fullWidth" sx={{ borderBottom: 1, borderColor: 'divider' }}>
              {QUEUES.map((q) => (
                <Tab
                  key={q.key} value={q.key} iconPosition="start" icon={q.icon}
                  label={
                    <Stack direction="row" spacing={0.6} sx={{ alignItems: 'center' }}>
                      <span>{q.label}</span>
                      <Chip size="small" label={grouped[q.key].length} color={q.key === 'FAILED' && grouped.FAILED.length ? 'error' : 'default'} sx={{ height: 18, fontSize: 11 }} />
                    </Stack>
                  }
                  sx={{ minHeight: 56 }}
                />
              ))}
            </Tabs>
            <Box sx={{ maxHeight: 560, overflowY: 'auto' }}>
              {queues.isLoading ? (
                <Box sx={{ py: 6, display: 'grid', placeItems: 'center' }}><CircularProgress size={24} /></Box>
              ) : grouped[queue].length === 0 ? (
                <EmptyState title="대기 중인 유닛이 없습니다." />
              ) : (
                <List disablePadding>
                  {grouped[queue].map((u) => {
                    const down = u.status !== 'FAILED' && !!u.currentStep?.equipmentDown;
                    return (
                    <ListItemButton key={u.id} onClick={() => act(u)} disabled={down} divider sx={{ py: 1.2 }}>
                      <ListItemText
                        primary={
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Code strong>{u.serialNo}</Code>
                            {u.currentStep && (
                              <Typography variant="caption" color={down ? 'error' : 'text.secondary'} fontWeight={700}>
                                {u.currentStep.name} · {u.currentStep.equipmentCode}{down ? ' 정지' : ''}
                              </Typography>
                            )}
                          </Stack>
                        }
                        secondary={
                          <>
                            {u.product.name} · {u.woNo} · {fmtRelative(u.assembledAt)}
                            {u.lastDefect && <Typography component="span" variant="caption" color="error" sx={{ display: 'block' }}>{DEFECT[u.lastDefect].label}{u.lastInspectionNote ? ` — ${u.lastInspectionNote}` : ''}</Typography>}
                          </>
                        }
                      />
                      <Button size="small" variant="outlined" sx={{ ml: 1, flexShrink: 0 }}>{QUEUES.find((q) => q.key === queue)!.action}</Button>
                    </ListItemButton>
                    );
                  })}
                </List>
              )}
            </Box>
          </Card>
        </Grid>
      </Grid>

      <InspectDialog unit={inspecting} onClose={() => { setInspecting(null); refocus(); }} />
      <FailedUnitDialog unit={handlingFailed} canScrap={isMgr} onClose={() => { setHandlingFailed(null); refocus(); }} />
    </>
  );
}

function nextAction(u: Unit): { text: string; color: 'primary' | 'success' | 'error' } | null {
  if (u.status === 'FAILED') return { text: '재작업 / 폐기', color: 'error' };
  const step = u.currentStep;
  if (!step) return null;
  if (step.type === 'INSPECTION') return { text: `${step.name} 결과 입력`, color: 'primary' };
  if (step.type === 'PACKING') return { text: '포장 완료', color: 'success' };
  return { text: `${step.name} 완료`, color: 'primary' };
}

function ScannedUnit({ u, onAct, busy, onTrace }: { u: Unit; onAct: (u: Unit) => void; busy: boolean; onTrace: () => void }) {
  const next = nextAction(u);
  const down = u.status !== 'FAILED' && !!u.currentStep?.equipmentDown;
  return (
    <Box sx={{ p: 2.5, borderRadius: 3, border: 2, borderColor: down ? 'error.main' : next ? `${next.color}.main` : 'divider', bgcolor: '#FAFBFE' }}>
      <Stack direction={{ xs: 'column', xl: 'row' }} spacing={2} sx={{ alignItems: { xl: 'center' }, justifyContent: 'space-between' }}>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography className="mono" fontWeight={800} fontSize={22}>{u.serialNo}</Typography>
            <StatusChip value={UNIT_STATUS[u.status]} size="medium" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {u.product.name} · {u.woNo}{u.orderNo ? ` · ${u.orderNo}` : ''} · 조립 {u.assembledBy} {fmtRelative(u.assembledAt)}
          </Typography>
          {u.lastDefect && (
            <Typography color="error" fontWeight={600} sx={{ mt: 0.5 }}>
              {DEFECT[u.lastDefect].label}{u.lastInspectionNote ? ` — ${u.lastInspectionNote}` : ''}
            </Typography>
          )}
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, justifyContent: 'flex-end', '& .MuiButton-root': { whiteSpace: 'nowrap' } }}>
          <Button onClick={onTrace} color="inherit">부품 추적</Button>
          {next ? (
            <Button variant="contained" size="large" color={down ? 'error' : next.color} onClick={() => onAct(u)} disabled={busy || down}>
              {down ? `${u.currentStep!.equipmentCode} 정지 중` : next.text}
            </Button>
          ) : (
            <Typography color="text.secondary" sx={{ alignSelf: 'center' }}>더 할 공정이 없습니다.</Typography>
          )}
        </Stack>
      </Stack>
      {u.route.length > 0 && (
        <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
          <RouteSteps route={u.route} failed={u.status === 'FAILED'} />
        </Box>
      )}
    </Box>
  );
}
