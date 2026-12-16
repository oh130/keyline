import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Grid, Stack, Step, StepLabel, Stepper, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { useOrder, useOrderAction } from '../api/hooks';
import type { OrderStatus } from '../api/types';
import {
  Code, ConfirmDialog, PageHeader, ProgressBar, QueryState, SectionCard, StatusChip,
} from '../components/common';
import MaterialCheck from '../components/MaterialCheck';
import UnitTable from '../components/UnitTable';
import WorkOrderFormDialog from '../components/WorkOrderFormDialog';
import { useNotify } from '../components/Notify';
import { ORDER_STATUS, WO_STATUS } from '../labels';
import { dueLabel, fmtDate, fmtDateTime } from '../format';

const FLOW: OrderStatus[] = ['RECEIVED', 'IN_PRODUCTION', 'READY', 'SHIPPED'];

export default function OrderDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const notify = useNotify();
  const { data, isLoading, error } = useOrder(id);
  const action = useOrderAction();
  const [shipOpen, setShipOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [woOpen, setWoOpen] = useState(false);
  const [trackingNo, setTrackingNo] = useState('');

  const back = (
    <Button component={RouterLink} to="/orders" startIcon={<ArrowBackRoundedIcon />} color="inherit" size="small" sx={{ mb: 1 }}>
      주문 목록
    </Button>
  );

  return (
    <QueryState isLoading={isLoading} error={error}>
      {data && (() => {
        const o = data.order;
        const step = o.status === 'CANCELLED' ? -1 : FLOW.indexOf(o.status);
        const due = o.status === 'SHIPPED' || o.status === 'CANCELLED' ? null : dueLabel(o.dueDate);
        const canCancel = o.status === 'RECEIVED' || o.status === 'IN_PRODUCTION';
        return (
          <>
            <PageHeader
              back={back}
              title={
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <span>{o.customerName}</span>
                  <StatusChip value={ORDER_STATUS[o.status]} size="medium" />
                </Stack>
              }
              description={<><Code>{o.orderNo}</Code> · {o.product.name} {o.quantity}대 · 접수 {fmtDateTime(o.createdAt)} ({o.createdBy})</>}
              actions={
                <>
                  {canCancel && <Button color="error" onClick={() => setCancelOpen(true)}>주문 취소</Button>}
                  {o.status === 'READY' && (
                    <Button variant="contained" color="success" startIcon={<LocalShippingRoundedIcon />} onClick={() => setShipOpen(true)}>
                      출하 처리
                    </Button>
                  )}
                </>
              }
            />

            <Card sx={{ mb: 3 }}>
              <CardContent>
                {o.status === 'CANCELLED' ? (
                  <Alert severity="info">취소된 주문입니다.</Alert>
                ) : (
                  <Stepper activeStep={o.status === 'SHIPPED' ? FLOW.length : step} alternativeLabel>
                    {FLOW.map((s) => (
                      <Step key={s}><StepLabel>{ORDER_STATUS[s].label}</StepLabel></Step>
                    ))}
                  </Stepper>
                )}
                <Grid container spacing={2} sx={{ mt: 2 }}>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Typography variant="caption" color="text.secondary">납기</Typography>
                    <Typography fontWeight={700}>
                      {fmtDate(o.dueDate)} {due && <Typography component="span" color={`${due.color === 'default' ? 'text.secondary' : due.color + '.main'}`} fontWeight={700}>({due.text})</Typography>}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Typography variant="caption" color="text.secondary">포장 완료</Typography>
                    <Typography fontWeight={700}>{o.doneQty} / {o.quantity}</Typography>
                  </Grid>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Typography variant="caption" color="text.secondary">작업 지시로 계획된 수량</Typography>
                    <Typography fontWeight={700}>{o.plannedQty} / {o.quantity}</Typography>
                  </Grid>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Typography variant="caption" color="text.secondary">출하</Typography>
                    <Typography fontWeight={700}>{o.shippedAt ? `${fmtDateTime(o.shippedAt)}${o.trackingNo ? ` · ${o.trackingNo}` : ''}` : '-'}</Typography>
                  </Grid>
                </Grid>
                {o.note && <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>{o.note}</Alert>}
              </CardContent>
            </Card>

            <Grid container spacing={3}>
              <Grid size={{ xs: 12, lg: data.unplannedQty > 0 ? 7 : 12 }}>
                <SectionCard title="작업 지시" noPadding>
                  {data.workOrders.length === 0 ? (
                    <Box sx={{ p: 3, color: 'text.secondary' }}>아직 작업 지시가 없습니다.</Box>
                  ) : (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>번호</TableCell>
                          <TableCell>상태</TableCell>
                          <TableCell>담당</TableCell>
                          <TableCell sx={{ width: 220 }}>진행</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {data.workOrders.map((w) => (
                          <TableRow key={w.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/work-orders/${w.id}`)}>
                            <TableCell><Code strong>{w.woNo}</Code></TableCell>
                            <TableCell><StatusChip value={WO_STATUS[w.status]} /></TableCell>
                            <TableCell>{w.assignee?.name ?? <Typography color="text.disabled" variant="body2">미배정</Typography>}</TableCell>
                            <TableCell><ProgressBar progress={w.progress} quantity={w.quantity} /></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </SectionCard>
              </Grid>
              {data.unplannedQty > 0 && (
                <Grid size={{ xs: 12, lg: 5 }}>
                  <SectionCard
                    title={`계획되지 않은 수량 ${data.unplannedQty}대`}
                    subtitle="작업 지시를 만들어야 생산에 들어갑니다."
                    action={<Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setWoOpen(true)}>작업 지시</Button>}
                  >
                    {data.unplannedMaterials && <MaterialCheck check={data.unplannedMaterials} compact />}
                  </SectionCard>
                </Grid>
              )}
              <Grid size={12}>
                <SectionCard title={`유닛 (${data.units.length})`} subtitle="시리얼을 누르면 사용된 부품 로트까지 추적합니다." noPadding>
                  <Box sx={{ overflowX: 'auto' }}><UnitTable units={data.units} showWo /></Box>
                </SectionCard>
              </Grid>
            </Grid>

            <WorkOrderFormDialog
              open={woOpen}
              onClose={() => setWoOpen(false)}
              onCreated={(w) => navigate(`/work-orders/${w.id}`)}
              order={{ id: o.id, orderNo: o.orderNo, productId: o.product.id, productName: o.product.name, maxQty: data.unplannedQty, dueDate: o.dueDate }}
            />
            <ConfirmDialog
              open={shipOpen}
              title="출하 처리"
              message={<>포장된 {o.quantity}대를 출하합니다. 유닛 상태가 모두 <b>출하</b>로 바뀝니다.</>}
              confirmText="출하"
              color="success"
              loading={action.isPending}
              onClose={() => setShipOpen(false)}
              onConfirm={async () => {
                try {
                  await action.mutateAsync({ id: o.id, action: 'ship', trackingNo: trackingNo.trim() || undefined });
                  notify.success('출하 처리했습니다.');
                  setShipOpen(false);
                } catch (e) { notify.error(e); }
              }}
            >
              <TextField label="송장 번호 (선택)" value={trackingNo} onChange={(e) => setTrackingNo(e.target.value)} fullWidth sx={{ mt: 2 }} />
            </ConfirmDialog>
            <ConfirmDialog
              open={cancelOpen}
              title="주문 취소"
              message={<>이 주문과 아직 시작하지 않은 작업 지시를 취소합니다. 이미 조립된 유닛이 있으면 취소할 수 없습니다.<br /><b>되돌릴 수 없습니다.</b></>}
              confirmText="주문 취소"
              color="error"
              loading={action.isPending}
              onClose={() => setCancelOpen(false)}
              onConfirm={async () => {
                try {
                  await action.mutateAsync({ id: o.id, action: 'cancel' });
                  notify.success('주문을 취소했습니다.');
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
