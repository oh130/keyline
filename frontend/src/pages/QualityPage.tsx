import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, Grid, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton,
  ToggleButtonGroup, Tooltip as MuiTooltip, Typography, useTheme,
} from '@mui/material';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useQuality } from '../api/hooks';
import type { Lot, LotQuality } from '../api/types';
import { Code, EmptyState, KpiCard, PageHeader, QueryState, SectionCard } from '../components/common';
import { DEFECT } from '../labels';
import { fmtDateTime } from '../format';
import { LotActionDialog } from './InventoryPage';

const RANGES = [7, 14, 30, 90];

/**
 * 품질 화면.
 * - 파레토: 불량 유형별 건수를 많은 순으로. "상위 몇 가지만 잡으면 불량 대부분이 사라진다"를 보여주는 표준 도구.
 *   전통적인 파레토는 누적 %를 오른쪽 두 번째 축에 그리지만, 축이 둘이면 두 선의 교차가 의미 없이 읽히므로
 *   막대 하나 + 누적 %는 숫자 라벨로 표시했다.
 * - 의심 로트: 로트별 불합격률이 전체 평균의 몇 배인지(lift). 불량 원인이 특정 부품 로트인지 가려낸다.
 */
export default function QualityPage() {
  const theme = useTheme();
  const [days, setDays] = useState(30);
  const { data, isLoading, error } = useQuality(days);
  const [holdLot, setHoldLot] = useState<Lot | null>(null);

  const holdTarget = (l: LotQuality): Lot => ({
    id: l.lotId, lotNo: l.lotNo, partId: 0, partCode: l.partCode, partName: l.partName, unit: '', supplier: l.supplier,
    receivedAt: '', receivedQty: 0, remainingQty: 0, status: 'AVAILABLE', holdReason: null,
  });

  return (
    <>
      <PageHeader
        title="품질"
        description="검사에서 불합격 사유를 코드로 남기기 때문에, 어떤 불량이 많은지와 어느 부품 로트가 의심스러운지 계산할 수 있습니다."
        actions={
          <ToggleButtonGroup size="small" exclusive value={days} onChange={(_, v) => v && setDays(v)}>
            {RANGES.map((d) => <ToggleButton key={d} value={d}>{d}일</ToggleButton>)}
          </ToggleButtonGroup>
        }
      />
      <QueryState isLoading={isLoading} error={error}>
        {data && (
          <Grid container spacing={3}>
            <Grid size={{ xs: 6, md: 3 }}><KpiCard label="검사 건수" value={data.inspections} unit="건" /></Grid>
            <Grid size={{ xs: 6, md: 3 }}><KpiCard label="불합격" value={data.failures} unit="건" color={data.failures ? 'error.main' : undefined} /></Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiCard label="직행률 (FPY)" value={data.firstPassYield.toFixed(1)} unit="%" hint="재작업 없이 첫 검사에서 합격한 유닛 비율" />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiCard label="유닛 불합격률" value={data.unitFailRate.toFixed(1)} unit="%" hint="한 번이라도 불합격한 유닛 비율 (전체 기간)" />
            </Grid>

            <Grid size={{ xs: 12, lg: 6 }}>
              <SectionCard title="불량 유형 파레토" subtitle="막대 끝 숫자: 건수 · 누적 비율">
                {data.pareto.length === 0 ? <EmptyState title="이 기간에 불합격이 없습니다." /> : (
                  <Box sx={{ height: Math.max(220, data.pareto.length * 44) }}>
                    <ResponsiveContainer>
                      <BarChart
                        layout="vertical"
                        data={data.pareto.map((p) => ({ ...p, name: DEFECT[p.defectType].label, tag: `${p.count}건 · ${p.cumulativePercent.toFixed(0)}%` }))}
                        margin={{ left: 8, right: 96, top: 4, bottom: 4 }}
                        barCategoryGap={8}
                      >
                        <CartesianGrid horizontal={false} stroke="#E5E8F0" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 13, fill: '#374151' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          cursor={{ fill: 'rgba(47,91,234,0.06)' }}
                          formatter={(v: number) => [`${v}건`, '불합격']}
                          labelFormatter={(l: string) => l}
                        />
                        <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={26}>
                          {/* 누적 80%까지(핵심 소수)는 진하게, 나머지는 연하게: 같은 색상, 명도만 다르게 */}
                          {data.pareto.map((p, i) => {
                            const prev = i === 0 ? 0 : data.pareto[i - 1].cumulativePercent;
                            return <Cell key={p.defectType} fill={prev < 80 ? theme.palette.error.main : '#F3A5A5'} />;
                          })}
                          <LabelList dataKey="tag" position="right" style={{ fontSize: 12, fill: '#374151', fontWeight: 600 }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </Box>
                )}
                {data.pareto.length > 0 && (
                  <Typography variant="caption" color="text.secondary">진한 막대 = 누적 80%에 들어가는 핵심 불량 유형</Typography>
                )}
              </SectionCard>
            </Grid>

            <Grid size={{ xs: 12, lg: 6 }}>
              <SectionCard title="제품별 직행률" noPadding>
                {data.byProduct.length === 0 ? <EmptyState title="검사 기록이 없습니다." /> : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>제품</TableCell>
                        <TableCell align="right">검사 유닛</TableCell>
                        <TableCell align="right">첫 검사 합격</TableCell>
                        <TableCell sx={{ width: '35%' }}>직행률</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.byProduct.map((p) => (
                        <TableRow key={p.productCode}>
                          <TableCell>
                            <Typography fontWeight={700} fontSize={14}>{p.productName}</Typography>
                            <Typography variant="caption" color="text.secondary" className="mono">{p.productCode}</Typography>
                          </TableCell>
                          <TableCell align="right">{p.inspectedUnits}</TableCell>
                          <TableCell align="right">{p.firstPassUnits}</TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <Box sx={{ flex: 1, height: 8, borderRadius: 8, bgcolor: '#EBEEF5', overflow: 'hidden' }}>
                                <Box sx={{ height: '100%', width: `${p.firstPassYield}%`, bgcolor: p.firstPassYield >= 90 ? 'success.main' : p.firstPassYield >= 75 ? 'warning.main' : 'error.main' }} />
                              </Box>
                              <Typography fontWeight={800} fontSize={14} sx={{ width: 48, textAlign: 'right' }}>{p.firstPassYield.toFixed(0)}%</Typography>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </SectionCard>
            </Grid>

            <Grid size={12}>
              <SectionCard
                title="의심 로트"
                subtitle="같은 제품을 다른 로트로 만든 유닛보다 불합격률이 1.5배 이상 높은 로트 (이 로트 5대·비교군 3대 이상일 때만 판단)"
                noPadding
              >
                {data.suspectLots.length === 0 ? <EmptyState title="의심 로트가 없습니다." description="불량이 특정 로트에 몰려 있지 않습니다." /> : (
                  <>
                    {data.suspectLots.some((l) => !l.onHold && l.lift >= 2) && (
                      <Alert severity="error" sx={{ mx: 2.5, mb: 1.5 }}>
                        다른 로트보다 2배 이상 불량이 나는 로트가 아직 격리되지 않았습니다. 격리하면 이후 생산에 투입되지 않습니다.
                      </Alert>
                    )}
                    <Box sx={{ overflowX: 'auto' }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>로트</TableCell>
                            <TableCell>부품</TableCell>
                            <TableCell>공급처</TableCell>
                            <TableCell align="right">사용 유닛</TableCell>
                            <TableCell align="right">불합격</TableCell>
                            <TableCell align="right">불합격률</TableCell>
                            <TableCell align="right">
                              <MuiTooltip title="같은 제품 중 이 로트를 쓰지 않은 유닛의 불합격률">
                                <span style={{ borderBottom: '1px dashed' }}>비교군</span>
                              </MuiTooltip>
                            </TableCell>
                            <TableCell align="right">
                              <MuiTooltip title="이 로트 불합격률 ÷ 비교군 불합격률 (표본이 작을 때 튀지 않도록 보정). 1이면 차이 없음.">
                                <span style={{ borderBottom: '1px dashed' }}>배수</span>
                              </MuiTooltip>
                            </TableCell>
                            <TableCell>주요 불량</TableCell>
                            <TableCell />
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {data.suspectLots.map((l) => (
                            <TableRow key={l.lotId} hover>
                              <TableCell>
                                <Link component={RouterLink} to={`/trace?lot=${encodeURIComponent(l.lotNo)}`} underline="hover"><Code strong>{l.lotNo}</Code></Link>
                              </TableCell>
                              <TableCell>{l.partName}</TableCell>
                              <TableCell>{l.supplier ?? '-'}</TableCell>
                              <TableCell align="right">{l.unitsUsing}</TableCell>
                              <TableCell align="right">{l.unitsFailed}</TableCell>
                              <TableCell align="right">{l.failRate.toFixed(0)}%</TableCell>
                              <TableCell align="right">
                                <Typography variant="body2" color="text.secondary">{l.controlFailRate.toFixed(0)}% ({l.controlUnits}대)</Typography>
                              </TableCell>
                              <TableCell align="right">
                                <Typography fontWeight={800} fontSize={14} color={l.lift >= 2 ? 'error.main' : 'warning.main'}>×{l.lift.toFixed(1)}</Typography>
                              </TableCell>
                              <TableCell>{l.topDefect ? DEFECT[l.topDefect].label : '-'}</TableCell>
                              <TableCell align="right">
                                {l.onHold ? <Chip size="small" label="격리됨" color="error" variant="outlined" /> : (
                                  <Button size="small" color="error" variant="outlined" onClick={() => setHoldLot(holdTarget(l))}>격리</Button>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Box>
                  </>
                )}
              </SectionCard>
            </Grid>

            <Grid size={12}>
              <SectionCard title="최근 검사" noPadding>
                {data.recent.length === 0 ? <EmptyState title="검사 기록이 없습니다." /> : (
                  <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>일시</TableCell>
                          <TableCell>시리얼</TableCell>
                          <TableCell>제품</TableCell>
                          <TableCell>검사 공정</TableCell>
                          <TableCell>결과</TableCell>
                          <TableCell>불량 유형</TableCell>
                          <TableCell>메모</TableCell>
                          <TableCell>검사자</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {data.recent.map((r) => (
                          <TableRow key={r.id} hover>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.inspectedAt)}</TableCell>
                            <TableCell>
                              <Link component={RouterLink} to={`/trace?serial=${encodeURIComponent(r.serialNo)}`} underline="hover"><Code>{r.serialNo}</Code></Link>
                            </TableCell>
                            <TableCell>{r.productName}</TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{r.stepName}</TableCell>
                            <TableCell>
                              <Chip size="small" label={r.passed ? '합격' : '불합격'} color={r.passed ? 'success' : 'error'} variant={r.passed ? 'outlined' : 'filled'} />
                            </TableCell>
                            <TableCell>{r.defectType ? DEFECT[r.defectType].label : '-'}</TableCell>
                            <TableCell sx={{ maxWidth: 280 }}><Typography variant="body2" noWrap>{r.note ?? ''}</Typography></TableCell>
                            <TableCell>{r.inspector}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Box>
                )}
              </SectionCard>
            </Grid>
          </Grid>
        )}
      </QueryState>
      <LotActionDialog state={holdLot ? { kind: 'hold', lot: holdLot } : null} onClose={() => setHoldLot(null)} />
    </>
  );
}
