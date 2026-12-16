import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Box, Button, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import type { CheckResult } from '../api/types';
import { fmtNumber } from '../format';

/**
 * 자재 확인 표.
 * 필요 수량과 "여유(가용 - 다른 작업 지시 예약)"를 막대로 겹쳐 보여줘서,
 * 무엇이 얼마나 모자란지 한눈에 보이게 한다.
 */
export default function MaterialCheck({ check, compact, showReceiveLinks = true }: {
  check: CheckResult; compact?: boolean; showReceiveLinks?: boolean;
}) {
  const short = check.lines.filter((l) => l.shortage > 0);
  if (check.lines.length === 0) {
    return <Alert severity="warning">이 제품에 BOM이 등록되어 있지 않습니다.</Alert>;
  }
  return (
    <Box>
      {check.ok ? (
        <Alert icon={<CheckCircleRoundedIcon />} severity="success" sx={{ mb: 1.5 }}>
          {check.quantity}대 생산에 필요한 자재가 모두 확보되어 있습니다.
        </Alert>
      ) : (
        <Alert icon={<ErrorRoundedIcon />} severity="error" sx={{ mb: 1.5 }}>
          부품 {short.length}종이 부족합니다. 승인 전에 입고가 필요합니다.
        </Alert>
      )}
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>부품</TableCell>
              {!compact && <TableCell align="right">대당</TableCell>}
              <TableCell align="right">필요</TableCell>
              <TableCell align="right">
                <Tooltip title="투입 가능 로트 잔량에서 이미 승인된 다른 작업 지시가 쓸 몫을 뺀 수량">
                  <span style={{ borderBottom: '1px dashed' }}>여유</span>
                </Tooltip>
              </TableCell>
              <TableCell sx={{ width: compact ? 120 : 180 }}>충족도</TableCell>
              <TableCell align="right">부족</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {check.lines.map((l) => {
              const ratio = l.required === 0 ? 1 : Math.max(0, l.free) / l.required;
              return (
                <TableRow key={l.partId} sx={{ bgcolor: l.shortage > 0 ? 'rgba(220,38,38,0.04)' : undefined }}>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700}>{l.partName}</Typography>
                    <Typography variant="caption" color="text.secondary" className="mono">{l.partCode}</Typography>
                  </TableCell>
                  {!compact && <TableCell align="right">{l.perUnit}</TableCell>}
                  <TableCell align="right">{fmtNumber(l.required)}</TableCell>
                  <TableCell align="right">
                    <Tooltip title={`가용 ${fmtNumber(l.available)} − 예약 ${fmtNumber(l.reservedByOthers)}`}>
                      <span>{fmtNumber(l.free)}</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ height: 8, borderRadius: 8, bgcolor: '#EBEEF5', overflow: 'hidden' }}>
                      <Box sx={{
                        height: '100%', width: `${Math.min(100, ratio * 100)}%`,
                        bgcolor: ratio >= 1 ? 'success.main' : ratio >= 0.5 ? 'warning.main' : 'error.main',
                      }} />
                    </Box>
                  </TableCell>
                  <TableCell align="right">
                    {l.shortage > 0 ? (
                      showReceiveLinks ? (
                        <Button
                          size="small" color="error" variant="outlined"
                          component={RouterLink}
                          to={`/inventory?receive=${l.partId}&qty=${l.shortage}`}
                          sx={{ minWidth: 0, py: 0, whiteSpace: 'nowrap' }}
                        >
                          {fmtNumber(l.shortage)} 입고
                        </Button>
                      ) : (
                        <Typography color="error" fontWeight={800}>{fmtNumber(l.shortage)}</Typography>
                      )
                    ) : (
                      <Typography color="text.disabled">-</Typography>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Box>
    </Box>
  );
}
