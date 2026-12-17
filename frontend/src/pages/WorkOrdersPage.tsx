import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, CardActionArea, CardContent, Chip, Stack, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ViewKanbanRoundedIcon from '@mui/icons-material/ViewKanbanRounded';
import TableRowsRoundedIcon from '@mui/icons-material/TableRowsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import { useWorkOrders } from '../api/hooks';
import type { WorkOrderStatus, WorkOrderSummary } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Code, PageHeader, ProgressBar, QueryState, StatusChip } from '../components/common';
import WorkOrderFormDialog from '../components/WorkOrderFormDialog';
import { WO_STATUS } from '../labels';
import { dueLabel, fmtDate, fmtDateTime } from '../format';

const COLUMNS: WorkOrderStatus[] = ['DRAFT', 'RELEASED', 'IN_PROGRESS', 'COMPLETED'];
const COLUMN_HINT: Record<WorkOrderStatus, string> = {
  DRAFT: '자재 확인 후 승인',
  RELEASED: '조립 시작 전',
  IN_PROGRESS: '조립·검사·포장 중',
  COMPLETED: '최근 완료',
  CANCELLED: '',
};

/**
 * 작업 지시는 상태별 칸반으로 보는 게 기본이다. 소규모 공방에서 "지금 어디에 일이 쌓여 있는지"를
 * 보는 게 목록보다 중요하기 때문이다. 표 보기는 검색·정렬용으로 같이 둔다.
 */
export default function WorkOrdersPage() {
  const { data = [], isLoading, error } = useWorkOrders();
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const [view, setView] = useState<'board' | 'table'>('board');
  const [createOpen, setCreateOpen] = useState(false);
  const isMgr = hasRole('ADMIN', 'MANAGER');

  const byStatus = useMemo(() => {
    const m: Record<string, WorkOrderSummary[]> = {};
    COLUMNS.forEach((c) => (m[c] = []));
    data.forEach((w) => m[w.status]?.push(w));
    m.COMPLETED = m.COMPLETED.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')).slice(0, 8);
    return m;
  }, [data]);

  const columns: GridColDef<WorkOrderSummary>[] = [
    { field: 'woNo', headerName: '번호', width: 140, renderCell: (p) => <Code strong>{p.value}</Code> },
    { field: 'product', headerName: '제품', flex: 1, minWidth: 160, valueGetter: (_, r) => r.product.name },
    { field: 'quantity', headerName: '수량', width: 70, type: 'number' },
    { field: 'status', headerName: '상태', width: 100, renderCell: (p) => <StatusChip value={WO_STATUS[p.row.status]} /> },
    { field: 'orderNo', headerName: '주문', width: 190, valueGetter: (_, r) => (r.orderNo ? `${r.orderNo} ${r.customerName}` : '재고 생산') },
    { field: 'assignee', headerName: '담당', width: 100, valueGetter: (_, r) => r.assignee?.name ?? '미배정' },
    { field: 'progress', headerName: '진행', width: 180, sortable: false, renderCell: (p) => <Box sx={{ width: '100%', pt: 1.2 }}><ProgressBar progress={p.row.progress} quantity={p.row.quantity} /></Box> },
    { field: 'dueDate', headerName: '목표일', width: 110, valueFormatter: (v) => fmtDate(v as string) },
    { field: 'createdAt', headerName: '생성', width: 150, valueFormatter: (v) => fmtDateTime(v as string) },
  ];

  return (
    <>
      <PageHeader
        title="작업 지시"
        description={isMgr ? '승인된 작업 지시만 조립할 수 있습니다. 승인 시점에 자재를 예약합니다.' : '나에게 배정된 작업 지시입니다.'}
        actions={
          <>
            <ToggleButtonGroup size="small" value={view} exclusive onChange={(_, v) => v && setView(v)}>
              <ToggleButton value="board"><ViewKanbanRoundedIcon fontSize="small" sx={{ mr: 0.5 }} />보드</ToggleButton>
              <ToggleButton value="table"><TableRowsRoundedIcon fontSize="small" sx={{ mr: 0.5 }} />표</ToggleButton>
            </ToggleButtonGroup>
            {isMgr && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreateOpen(true)}>재고 생산 지시</Button>}
          </>
        }
      />
      <QueryState isLoading={isLoading} error={error}>
        {view === 'board' ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 2 }}>
            {COLUMNS.map((c) => (
              <Box key={c} sx={{ bgcolor: '#EEF1F7', borderRadius: 3, p: 1.5, minHeight: 200 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 0.5, mb: 1.5 }}>
                  <Typography fontWeight={800}>{WO_STATUS[c].label}</Typography>
                  <Chip size="small" label={byStatus[c].length} sx={{ height: 20 }} />
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto !important' }}>{COLUMN_HINT[c]}</Typography>
                </Stack>
                <Stack spacing={1.2}>
                  {byStatus[c].map((w) => <WoCard key={w.id} w={w} onClick={() => navigate(`/work-orders/${w.id}`)} />)}
                  {byStatus[c].length === 0 && (
                    <Typography variant="body2" color="text.disabled" sx={{ textAlign: 'center', py: 3 }}>없음</Typography>
                  )}
                </Stack>
              </Box>
            ))}
          </Box>
        ) : (
          <Card>
            <Box sx={{ height: 620 }}>
              <DataGrid
                rows={data}
                columns={columns}
                rowHeight={60}
                onRowClick={(p) => navigate(`/work-orders/${p.id}`)}
                sx={{ '& .MuiDataGrid-row': { cursor: 'pointer' } }}
                initialState={{ sorting: { sortModel: [{ field: 'createdAt', sort: 'desc' }] } }}
                localeText={{ noRowsLabel: '작업 지시가 없습니다.' }}
              />
            </Box>
          </Card>
        )}
      </QueryState>
      <WorkOrderFormDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(w) => navigate(`/work-orders/${w.id}`)} />
    </>
  );
}

function WoCard({ w, onClick }: { w: WorkOrderSummary; onClick: () => void }) {
  const due = w.status === 'COMPLETED' ? null : dueLabel(w.dueDate);
  return (
    <Card sx={{ boxShadow: '0 1px 2px rgba(16,24,40,.06)' }}>
      <CardActionArea onClick={onClick}>
        <CardContent sx={{ p: 1.6, '&:last-child': { pb: 1.6 } }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Code strong>{w.woNo}</Code>
            {due && due.color !== 'default' && <Chip size="small" color={due.color} label={due.text} sx={{ height: 20, fontSize: 11 }} />}
          </Stack>
          <Typography fontWeight={700} sx={{ mt: 0.6 }}>{w.product.name} × {w.quantity}</Typography>
          <Typography variant="caption" color="text.secondary" component="div" noWrap>
            {w.orderNo ? `${w.customerName} · ${w.orderNo}` : '재고 생산'}
          </Typography>
          {w.status !== 'DRAFT' && <Box sx={{ mt: 1 }}><ProgressBar progress={w.progress} quantity={w.quantity} height={6} /></Box>}
          <Stack direction="row" spacing={0.5} sx={{ mt: 1, alignItems: 'center', color: w.assignee ? 'text.secondary' : 'warning.main' }}>
            <PersonRoundedIcon sx={{ fontSize: 16 }} />
            <Typography variant="caption" fontWeight={600}>{w.assignee?.name ?? '담당자 미배정'}</Typography>
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
