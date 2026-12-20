import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, Grid, List, ListItemButton, ListItemText, Stack, Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';
import PendingActionsRoundedIcon from '@mui/icons-material/PendingActionsRounded';
import {
  Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts';
import { useDashboard } from '../api/hooks';
import type { OrderStatus } from '../api/types';
import { KpiCard, PageHeader, QueryState, SectionCard, StatusChip } from '../components/common';
import { DEFECT, ORDER_STATUS, STEP_TYPE, STOCK_STATE } from '../labels';
import { dueLabel, fmtDate, fmtNumber, fmtShortDate } from '../format';
import { useAuth } from '../auth/AuthContext';

const PIPELINE: OrderStatus[] = ['RECEIVED', 'IN_PRODUCTION', 'READY', 'SHIPPED'];

export default function DashboardPage() {
  const { data, isLoading, error } = useDashboard();
  const navigate = useNavigate();
  const theme = useTheme();
  const { user } = useAuth();

  return (
    <>
      <PageHeader
        title={`안녕하세요, ${user?.name}님`}
        description="오늘의 주문·생산·재고 현황입니다."
        actions={<Button variant="contained" onClick={() => navigate('/orders?new=1')}>주문 등록</Button>}
      />
      <QueryState isLoading={isLoading} error={error} skeleton={8}>
        {data && (
          <Stack spacing={2.5}>
            {(data.kpis.shortParts > 0 || data.kpis.overdueOrders > 0) && (
              <Alert severity="error" variant="outlined" sx={{ bgcolor: 'background.paper' }}>
                {data.kpis.overdueOrders > 0 && <>납기가 지난 주문이 <b>{data.kpis.overdueOrders}건</b> 있습니다. </>}
                {data.kpis.shortParts > 0 && <>승인된 작업을 끝내기에도 모자란 부품이 <b>{data.kpis.shortParts}종</b> 있습니다.</>}
              </Alert>
            )}
            {data.kpis.downEquipment > 0 && (
              <Alert
                severity="warning" variant="outlined" sx={{ bgcolor: 'background.paper' }}
                action={<Button color="inherit" size="small" onClick={() => navigate('/equipment')}>설비 보기</Button>}
              >
                멈춘 설비가 <b>{data.kpis.downEquipment}대</b> 있습니다. 그 공정은 작업을 기록할 수 없습니다.
              </Alert>
            )}

            <Grid container spacing={2}>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiCard label="진행 중 주문" value={data.kpis.openOrders} unit="건" icon={<PendingActionsRoundedIcon />}
                  hint={`출하 대기 ${data.kpis.readyToShip}건`} onClick={() => navigate('/orders')} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiCard label="공정 중 유닛" value={data.kpis.wipUnits} unit="대"
                  hint={`불합격 ${data.kpis.failedUnits} · 정지 설비 ${data.kpis.downEquipment}`}
                  color={theme.palette.primary.main} onClick={() => navigate('/workstation')} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiCard label="직행률 (30일)" value={data.kpis.firstPassYield} unit="%" icon={<VerifiedRoundedIcon />}
                  hint="첫 검사에서 바로 합격한 비율"
                  color={data.kpis.firstPassYield < 80 ? theme.palette.error.main : theme.palette.success.main}
                  onClick={() => navigate('/quality')} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiCard label="재고 경고 부품" value={data.kpis.lowStockParts + data.kpis.shortParts} unit="종" icon={<WarningAmberRoundedIcon />}
                  hint={`부족 ${data.kpis.shortParts} · 안전재고 미만 ${data.kpis.lowStockParts}`}
                  color={data.kpis.shortParts > 0 ? theme.palette.error.main : theme.palette.warning.main}
                  onClick={() => navigate('/inventory')} />
              </Grid>
            </Grid>

            {/* 주문 흐름 */}
            <SectionCard title="주문 흐름" subtitle="상태별 주문 수 (클릭하면 해당 주문 목록)">
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: 'stretch' }}>
                {PIPELINE.map((s, i) => (
                  <Stack key={s} direction={{ xs: 'column', sm: 'row' }} sx={{ flex: 1, alignItems: 'center' }} spacing={1}>
                    <Box
                      onClick={() => navigate(`/orders?status=${s}`)}
                      sx={{
                        flex: 1, width: '100%', p: 2, borderRadius: 3, cursor: 'pointer', border: 1, borderColor: 'divider',
                        bgcolor: s === 'READY' && data.orderPipeline[s] > 0 ? 'rgba(217,119,6,0.07)' : '#FAFBFE',
                        '&:hover': { borderColor: 'primary.main' },
                      }}
                    >
                      <StatusChip value={ORDER_STATUS[s]} />
                      <Typography sx={{ fontSize: 28, fontWeight: 800, mt: 1 }}>{data.orderPipeline[s] ?? 0}</Typography>
                    </Box>
                    {i < PIPELINE.length - 1 && (
                      <ArrowForwardRoundedIcon color="disabled" sx={{ transform: { xs: 'rotate(90deg)', sm: 'none' } }} />
                    )}
                  </Stack>
                ))}
              </Stack>
            </SectionCard>

            {/* 공정별 재공 */}
            <SectionCard title="공정별 대기" subtitle="지금 각 공정 앞에 쌓인 유닛 수. 숫자가 큰 곳이 병목입니다.">
              {data.wip.length === 0 ? (
                <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>공정 중인 유닛이 없습니다.</Typography>
              ) : (
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1.2 }}>
                  {data.wip.map((w) => {
                    const max = Math.max(...data.wip.map((x) => x.waiting + x.failed));
                    const top = max > 0 && w.waiting + w.failed === max;
                    return (
                      <Box
                        key={`${w.stepName}-${w.equipmentCode}`}
                        onClick={() => navigate(w.equipmentDown ? '/equipment' : '/workstation')}
                        sx={{
                          p: 1.6, borderRadius: 3, cursor: 'pointer', border: w.equipmentDown || top ? 2 : 1,
                          borderColor: w.equipmentDown ? 'error.main' : top ? 'warning.main' : 'divider', bgcolor: '#FAFBFE',
                          '&:hover': { borderColor: 'primary.main' },
                        }}
                      >
                        <Typography variant="caption" color="text.secondary">{STEP_TYPE[w.stepType].label}</Typography>
                        <Typography fontWeight={800} noWrap>{w.stepName}</Typography>
                        <Typography sx={{ fontSize: 28, fontWeight: 800, lineHeight: 1.2, mt: 0.5 }}>
                          {w.waiting}<Typography component="span" sx={{ fontSize: 14, color: 'text.secondary', ml: 0.4 }}>대</Typography>
                        </Typography>
                        <Typography variant="caption" color={w.equipmentDown ? 'error' : 'text.secondary'} fontWeight={w.equipmentDown ? 700 : 400}>
                          {w.equipmentCode}{w.equipmentDown ? ' 정지' : ''}{w.failed > 0 ? ` · 불합격 ${w.failed}` : ''}
                        </Typography>
                      </Box>
                    );
                  })}
                </Box>
              )}
            </SectionCard>

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, lg: 8 }}>
                <SectionCard title="최근 14일 생산 실적" subtitle="막대: 조립·포장·출하 대수 / 선: 검사 불합격 건수">
                  <Box sx={{ height: 300 }}>
                    <ResponsiveContainer>
                      <ComposedChart data={data.daily} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E8F0" />
                        <XAxis dataKey="date" tickFormatter={fmtShortDate} tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                        <RTooltip labelFormatter={(v) => fmtDate(String(v))} />
                        <Legend wrapperStyle={{ fontSize: 13 }} />
                        <Bar dataKey="assembled" name="조립" fill="#9DB3F7" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="packed" name="포장" fill={theme.palette.primary.main} radius={[4, 4, 0, 0]} />
                        <Bar dataKey="shipped" name="출하" fill={theme.palette.success.main} radius={[4, 4, 0, 0]} />
                        <Line type="monotone" dataKey="failed" name="불합격" stroke={theme.palette.error.main} strokeWidth={2.5} dot={{ r: 3 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </Box>
                </SectionCard>
              </Grid>
              <Grid size={{ xs: 12, lg: 4 }}>
                <SectionCard
                  title="반복되는 불량 (30일)"
                  subtitle="불량 유형별 건수"
                  action={<Button size="small" onClick={() => navigate('/quality')}>품질 분석</Button>}
                >
                  {data.pareto.length === 0 ? (
                    <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>불량 기록이 없습니다.</Typography>
                  ) : (
                    <Stack spacing={1.4} sx={{ mt: 1 }}>
                      {data.pareto.slice(0, 5).map((p, i) => {
                        const max = data.pareto[0].count;
                        return (
                          <Box key={p.defectType}>
                            <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.4 }}>
                              <Typography variant="body2" fontWeight={i === 0 ? 800 : 600}>{DEFECT[p.defectType].label}</Typography>
                              <Typography variant="body2" fontWeight={700}>{p.count}건</Typography>
                            </Stack>
                            <Box sx={{ height: 10, borderRadius: 10, bgcolor: '#EBEEF5', overflow: 'hidden' }}>
                              <Box sx={{ height: '100%', width: `${(p.count / max) * 100}%`, bgcolor: i === 0 ? 'error.main' : 'warning.main', opacity: i === 0 ? 1 : 0.6 }} />
                            </Box>
                          </Box>
                        );
                      })}
                      {data.pareto[0] && data.pareto[0].cumulativePercent >= 50 && (
                        <Alert severity="warning" sx={{ mt: 1 }}>
                          <b>{DEFECT[data.pareto[0].defectType].label}</b>이(가) 전체 불량의 {data.pareto[0].cumulativePercent}%입니다.
                        </Alert>
                      )}
                    </Stack>
                  )}
                </SectionCard>
              </Grid>
            </Grid>

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 6 }}>
                <SectionCard
                  title="납기 임박·지연 주문"
                  subtitle="7일 이내 납기, 출하 전"
                  noPadding
                  action={<Chip size="small" icon={<LocalShippingRoundedIcon />} label={`최근 30일 출하 ${fmtNumber(data.kpis.shippedUnits30d)}대`} />}
                >
                  {data.dueSoon.length === 0 ? (
                    <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>임박한 납기가 없습니다.</Typography>
                  ) : (
                    <List dense disablePadding>
                      {data.dueSoon.map((o) => {
                        const due = dueLabel(o.dueDate);
                        return (
                          <ListItemButton key={o.id} onClick={() => navigate(`/orders/${o.id}`)} sx={{ px: 2.5 }}>
                            <ListItemText
                              primary={<><b>{o.customerName}</b> · {o.productName} × {o.quantity}</>}
                              secondary={<span className="mono">{o.orderNo}</span>}
                            />
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <StatusChip value={ORDER_STATUS[o.status]} />
                              {due && <Chip size="small" label={due.text} color={due.color} variant={due.color === 'default' ? 'outlined' : 'filled'} />}
                            </Stack>
                          </ListItemButton>
                        );
                      })}
                    </List>
                  )}
                </SectionCard>
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <SectionCard
                  title="재고 경고"
                  subtitle="여유 재고 = 가용 − 승인된 작업 지시 예약분"
                  noPadding
                  action={<Button size="small" onClick={() => navigate('/inventory')}>재고 화면</Button>}
                >
                  {data.stockAlerts.length === 0 ? (
                    <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>모든 부품이 안전재고 이상입니다.</Typography>
                  ) : (
                    <List dense disablePadding sx={{ maxHeight: 320, overflowY: 'auto' }}>
                      {data.stockAlerts.map((s) => (
                        <ListItemButton key={s.partId} onClick={() => navigate(`/inventory?receive=${s.partId}&qty=${Math.max(s.safetyStock * 2 - s.free, 1)}`)} sx={{ px: 2.5 }}>
                          <ListItemText
                            primary={<><b>{s.name}</b> <span className="mono" style={{ color: '#5B6475', fontSize: 12 }}>{s.code}</span></>}
                            secondary={`여유 ${fmtNumber(s.free)} / 안전재고 ${fmtNumber(s.safetyStock)} ${s.unit}`}
                          />
                          <StatusChip value={STOCK_STATE[s.state]} />
                        </ListItemButton>
                      ))}
                    </List>
                  )}
                </SectionCard>
              </Grid>
            </Grid>
          </Stack>
        )}
      </QueryState>
    </>
  );
}
