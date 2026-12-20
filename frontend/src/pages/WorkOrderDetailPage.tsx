import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, CircularProgress, Grid, Link, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import BuildRoundedIcon from '@mui/icons-material/BuildRounded';
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded';
import { ApiError } from '../api/client';
import { useAssemble, useAssignWorkOrder, useWorkers, useWorkOrder, useWorkOrderAction } from '../api/hooks';
import type { CheckResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Code, ConfirmDialog, PageHeader, ProgressBar, QueryState, SectionCard, StatusChip } from '../components/common';
import MaterialCheck from '../components/MaterialCheck';
import UnitTable from '../components/UnitTable';
import { useNotify } from '../components/Notify';
import { WO_STATUS } from '../labels';
import { fmtDate, fmtDateTime } from '../format';

export default function WorkOrderDetailPage() {
  const id = Number(useParams().id);
  const notify = useNotify();
  const { hasRole } = useAuth();
  const isMgr = hasRole('ADMIN', 'MANAGER');
  const { data, isLoading, error } = useWorkOrder(id);
  const { data: workers = [] } = useWorkers(isMgr);
  const action = useWorkOrderAction();
  const assign = useAssignWorkOrder();
  const assemble = useAssemble();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [shortage, setShortage] = useState<CheckResult | null>(null);
  const [lastSerial, setLastSerial] = useState<string | null>(null);

  const release = async () => {
    setShortage(null);
    try {
      await action.mutateAsync({ id, action: 'release' });
      notify.success('승인했습니다. 이제 조립할 수 있습니다.');
    } catch (e) {
      // 서버가 승인을 막은 이유(부족 부품 목록)를 details로 돌려주므로 그대로 보여준다
      if (e instanceof ApiError && e.code === 'MATERIAL_SHORTAGE') setShortage(e.details as CheckResult);
      notify.error(e);
    }
  };

  const doAssemble = async () => {
    try {
      const u = await assemble.mutateAsync(id);
      setLastSerial(u.serialNo);
      notify.success(`${u.serialNo} 조립 완료. 부품이 선입선출로 차감됐습니다.`);
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <QueryState isLoading={isLoading} error={error}>
      {data && (() => {
        const w = data.workOrder;
        const open = w.status === 'RELEASED' || w.status === 'IN_PROGRESS';
        return (
          <>
            <PageHeader
              back={
                <Button component={RouterLink} to="/work-orders" startIcon={<ArrowBackRoundedIcon />} color="inherit" size="small" sx={{ mb: 1 }}>
                  작업 지시 목록
                </Button>
              }
              title={
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <span>{w.product.name} × {w.quantity}</span>
                  <StatusChip value={WO_STATUS[w.status]} size="medium" />
                </Stack>
              }
              description={
                <>
                  <Code>{w.woNo}</Code> ·{' '}
                  {w.orderId ? (
                    isMgr ? <Link component={RouterLink} to={`/orders/${w.orderId}`}>{w.orderNo} {w.customerName}</Link> : <>{w.orderNo} {w.customerName}</>
                  ) : '재고 생산'}
                  {' '}· 생성 {fmtDateTime(w.createdAt)} ({w.createdBy})
                </>
              }
              actions={
                isMgr && (
                  <>
                    {(w.status === 'DRAFT' || (open && w.progress.built === 0)) && (
                      <Button color="error" onClick={() => setCancelOpen(true)}>취소</Button>
                    )}
                    {w.status === 'DRAFT' && (
                      <Button variant="contained" startIcon={<TaskAltRoundedIcon />} onClick={release} disabled={action.isPending}>
                        승인
                      </Button>
                    )}
                  </>
                )
              }
            />

            <Grid container spacing={3}>
              <Grid size={{ xs: 12, md: 8 }}>
                <Card sx={{ height: '100%' }}>
                  <CardContent>
                    <Grid container spacing={2}>
                      <Info label="목표일" value={fmtDate(w.dueDate)} />
                      <Info label="승인" value={fmtDateTime(w.releasedAt)} />
                      <Info label="완료" value={fmtDateTime(w.completedAt)} />
                      <Grid size={{ xs: 6, md: 3 }}>
                        <Typography variant="caption" color="text.secondary">담당 작업자</Typography>
                        {isMgr && w.status !== 'COMPLETED' && w.status !== 'CANCELLED' ? (
                          <TextField
                            select size="small" fullWidth value={w.assignee?.id ?? ''}
                            onChange={async (e) => {
                              try {
                                await assign.mutateAsync({ id, assigneeId: e.target.value === '' ? null : Number(e.target.value) });
                                notify.success('담당자를 바꿨습니다.');
                              } catch (err) { notify.error(err); }
                            }}
                          >
                            <MenuItem value="">미배정</MenuItem>
                            {workers.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
                          </TextField>
                        ) : (
                          <Typography fontWeight={700}>{w.assignee?.name ?? '미배정'}</Typography>
                        )}
                      </Grid>
                    </Grid>
                    <Box sx={{ mt: 3 }}>
                      <ProgressBar progress={w.progress} quantity={w.quantity} height={12} />
                    </Box>
                    <Stack direction="row" spacing={3} sx={{ mt: 2, flexWrap: 'wrap', rowGap: 1 }}>
                      <Stat label="조립" value={w.progress.built} />
                      <Stat label="공정 중" value={w.progress.inProcess} />
                      <Stat label="불합격" value={w.progress.failed} color="error.main" />
                      <Stat label="포장 완료" value={w.progress.done} color="success.main" />
                      <Stat label="폐기" value={w.progress.scrapped} />
                    </Stack>
                    {w.note && <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>{w.note}</Alert>}
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <Card sx={{ height: '100%', bgcolor: open ? 'primary.main' : undefined, color: open ? '#fff' : undefined }}>
                  <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <Typography fontWeight={800} fontSize={18}>
                      {data.firstStep ? `${data.firstStep.name} · ${data.firstStep.equipmentCode}` : '조립'}
                    </Typography>
                    {open ? (
                      <>
                        <Typography sx={{ opacity: 0.85, mt: 0.5 }}>
                          남은 수량 <b>{data.remainingToBuild}</b>대. 한 대를 조립 완료로 기록하면 시리얼이 붙고 BOM만큼 부품이 오래된 로트부터 차감됩니다.
                        </Typography>
                        <Box sx={{ flex: 1 }} />
                        {data.firstStep?.equipmentDown && (
                          <Alert severity="error" sx={{ mt: 2 }}>{data.firstStep.equipmentName}이(가) 멈춰 있어 조립을 기록할 수 없습니다.</Alert>
                        )}
                        {lastSerial && <Typography sx={{ mt: 2, opacity: 0.9 }}>방금 조립: <Code strong>{lastSerial}</Code></Typography>}
                        <Button
                          variant="contained" size="large" color="inherit"
                          startIcon={assemble.isPending ? <CircularProgress size={18} /> : <BuildRoundedIcon />}
                          sx={{ mt: 2, color: 'primary.main', bgcolor: '#fff', '&:hover': { bgcolor: '#F1F4FF' } }}
                          disabled={assemble.isPending || data.remainingToBuild <= 0 || !!data.firstStep?.equipmentDown}
                          onClick={doAssemble}
                        >
                          {data.remainingToBuild > 0 ? '1대 조립 완료' : '모두 조립함'}
                        </Button>
                      </>
                    ) : (
                      <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                        {w.status === 'DRAFT' ? '승인되면 조립할 수 있습니다.' : '이 작업 지시는 끝났습니다.'}
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              </Grid>

              {(w.status === 'DRAFT' || open) && (
                <Grid size={12}>
                  <SectionCard
                    title={w.status === 'DRAFT' ? '승인 전 자재 확인' : '남은 수량 기준 자재'}
                    subtitle={w.status === 'DRAFT' ? '다른 작업 지시가 예약한 몫을 빼고 계산합니다.' : '이 작업 지시의 예약분은 이미 확보되어 있습니다.'}
                  >
                    {shortage && (
                      <Alert severity="error" sx={{ mb: 2 }}>승인하려 했지만 자재가 부족해 막혔습니다. 아래 부품을 먼저 입고하세요.</Alert>
                    )}
                    <MaterialCheck check={shortage ?? data.materials} showReceiveLinks={isMgr} />
                  </SectionCard>
                </Grid>
              )}

              <Grid size={12}>
                <SectionCard title={`유닛 (${data.units.length})`} noPadding>
                  <Box sx={{ overflowX: 'auto' }}><UnitTable units={data.units} /></Box>
                </SectionCard>
              </Grid>
            </Grid>

            <ConfirmDialog
              open={cancelOpen}
              title="작업 지시 취소"
              message="취소하면 예약된 자재가 풀립니다. 이미 조립한 유닛이 있으면 취소할 수 없습니다."
              confirmText="작업 지시 취소"
              color="error"
              loading={action.isPending}
              onClose={() => setCancelOpen(false)}
              onConfirm={async () => {
                try {
                  await action.mutateAsync({ id, action: 'cancel' });
                  notify.success('작업 지시를 취소했습니다.');
                  setCancelOpen(false);
                } catch (e) { notify.error(e); }
              }}
            />
          </>
        );
      })()}
    </QueryState>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <Grid size={{ xs: 6, md: 3 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography fontWeight={700}>{value}</Typography>
    </Grid>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography fontWeight={800} fontSize={20} color={color}>{value}</Typography>
    </Box>
  );
}
