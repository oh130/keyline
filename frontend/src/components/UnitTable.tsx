import { Link as RouterLink } from 'react-router-dom';
import { Link, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import type { Unit } from '../api/types';
import { DEFECT, UNIT_STATUS } from '../labels';
import { fmtDateTime } from '../format';
import { Code, EmptyState, StatusChip } from './common';

/** 시리얼 목록. 시리얼을 누르면 추적 화면으로 간다. */
export default function UnitTable({ units, showWo, emptyText = '아직 조립된 유닛이 없습니다.' }: {
  units: Unit[]; showWo?: boolean; emptyText?: string;
}) {
  if (units.length === 0) return <EmptyState title={emptyText} />;
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>시리얼</TableCell>
          {showWo && <TableCell>작업 지시</TableCell>}
          <TableCell>상태</TableCell>
          <TableCell>현재 공정</TableCell>
          <TableCell>최근 불량</TableCell>
          <TableCell>조립</TableCell>
          <TableCell>포장</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {units.map((u) => (
          <TableRow key={u.id} hover>
            <TableCell>
              <Link component={RouterLink} to={`/trace?serial=${encodeURIComponent(u.serialNo)}`} underline="hover">
                <Code strong>{u.serialNo}</Code>
              </Link>
              {u.reworkCount > 0 && (
                <Typography component="span" variant="caption" color="warning.main" sx={{ ml: 1 }}>재작업 {u.reworkCount}회</Typography>
              )}
            </TableCell>
            {showWo && (
              <TableCell>
                <Link component={RouterLink} to={`/work-orders/${u.workOrderId}`} underline="hover"><Code>{u.woNo}</Code></Link>
              </TableCell>
            )}
            <TableCell><StatusChip value={UNIT_STATUS[u.status]} /></TableCell>
            <TableCell sx={{ whiteSpace: 'nowrap' }}>
              {u.currentStep ? (
                <Typography variant="body2" color={u.currentStep.equipmentDown ? 'error.main' : undefined}>
                  {u.currentStep.name}
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>{u.currentStep.equipmentCode}</Typography>
                </Typography>
              ) : '-'}
            </TableCell>
            <TableCell>
              {u.lastDefect ? <Typography variant="body2" color="error.main">{DEFECT[u.lastDefect].label}</Typography> : '-'}
            </TableCell>
            <TableCell>
              <Typography variant="body2">{fmtDateTime(u.assembledAt)}</Typography>
              <Typography variant="caption" color="text.secondary">{u.assembledBy}</Typography>
            </TableCell>
            <TableCell>
              {u.packedAt ? (
                <>
                  <Typography variant="body2">{fmtDateTime(u.packedAt)}</Typography>
                  <Typography variant="caption" color="text.secondary">{u.packedBy}</Typography>
                </>
              ) : '-'}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
