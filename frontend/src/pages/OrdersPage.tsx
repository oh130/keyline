import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Button, Card, Chip, InputAdornment, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { useOrders } from '../api/hooks';
import type { OrderStatus, OrderSummary } from '../api/types';
import { Code, PageHeader, QueryState, SimpleProgress, StatusChip } from '../components/common';
import OrderFormDialog from '../components/OrderFormDialog';
import { ORDER_STATUS } from '../labels';
import { dueLabel, fmtDate, fmtDateTime } from '../format';

const TABS: (OrderStatus | 'ALL' | 'OPEN')[] = ['OPEN', 'RECEIVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'CANCELLED', 'ALL'];
const OPEN: OrderStatus[] = ['RECEIVED', 'IN_PRODUCTION', 'READY'];

export default function OrdersPage() {
  const { data = [], isLoading, error } = useOrders();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const tab = (params.get('status') as (typeof TABS)[number]) ?? 'OPEN';

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: data.length, OPEN: 0 };
    data.forEach((o) => {
      c[o.status] = (c[o.status] ?? 0) + 1;
      if (OPEN.includes(o.status)) c.OPEN++;
    });
    return c;
  }, [data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data
      .filter((o) => tab === 'ALL' || (tab === 'OPEN' ? OPEN.includes(o.status) : o.status === tab))
      .filter((o) => !q || [o.orderNo, o.customerName, o.product.name, o.product.code].some((v) => v.toLowerCase().includes(q)));
  }, [data, tab, search]);

  const columns: GridColDef<OrderSummary>[] = [
    { field: 'orderNo', headerName: '주문 번호', width: 140, renderCell: (p) => <Code strong>{p.value}</Code> },
    { field: 'customerName', headerName: '고객', flex: 1, minWidth: 160, renderCell: (p) => <Typography fontWeight={700} fontSize={14}>{p.value}</Typography> },
    { field: 'product', headerName: '제품', flex: 1, minWidth: 170, valueGetter: (_, r) => r.product.name },
    { field: 'quantity', headerName: '수량', width: 70, type: 'number' },
    {
      field: 'progress', headerName: '진행', width: 150, sortable: false,
      renderCell: (p) => (
        <Box sx={{ width: '100%' }}>
          <SimpleProgress value={(p.row.doneQty / p.row.quantity) * 100} />
          <Typography variant="caption" color="text.secondary">{p.row.doneQty}/{p.row.quantity} 포장 · 계획 {p.row.plannedQty}</Typography>
        </Box>
      ),
    },
    { field: 'status', headerName: '상태', width: 110, renderCell: (p) => <StatusChip value={ORDER_STATUS[p.row.status]} /> },
    {
      field: 'dueDate', headerName: '납기', width: 150,
      renderCell: (p) => {
        const d = p.row.status === 'SHIPPED' || p.row.status === 'CANCELLED' ? null : dueLabel(p.row.dueDate);
        return (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <span>{fmtDate(p.row.dueDate)}</span>
            {d && d.color !== 'default' && <Chip size="small" label={d.text} color={d.color} sx={{ height: 20, fontSize: 11 }} />}
          </Stack>
        );
      },
    },
    { field: 'createdAt', headerName: '접수일시', width: 150, valueFormatter: (v) => fmtDateTime(v as string) },
  ];

  return (
    <>
      <PageHeader
        title="판매 주문"
        description="주문을 받고, 작업 지시로 넘기고, 포장이 끝나면 출하합니다."
        actions={
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setParams((p) => { p.set('new', '1'); return p; })}>
            주문 등록
          </Button>
        }
      />
      <Card>
        <Stack direction={{ xs: 'column', md: 'row' }} sx={{ px: 2, pt: 1, alignItems: { md: 'center' }, justifyContent: 'space-between', borderBottom: 1, borderColor: 'divider' }}>
          <Tabs
            value={tab}
            onChange={(_, v) => setParams((p) => { p.set('status', v); return p; })}
            variant="scrollable"
            scrollButtons="auto"
          >
            {TABS.map((t) => (
              <Tab
                key={t}
                value={t}
                label={
                  <Stack direction="row" spacing={0.8} sx={{ alignItems: 'center' }}>
                    <span>{t === 'ALL' ? '전체' : t === 'OPEN' ? '진행 중' : ORDER_STATUS[t].label}</span>
                    <Chip size="small" label={counts[t] ?? 0} sx={{ height: 18, fontSize: 11 }} />
                  </Stack>
                }
              />
            ))}
          </Tabs>
          <TextField
            placeholder="주문번호·고객·제품 검색"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ my: 1, width: { md: 260 } }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }}
          />
        </Stack>
        <QueryState isLoading={isLoading} error={error}>
          <Box sx={{ height: 560 }}>
            <DataGrid
              rows={rows}
              columns={columns}
              rowHeight={56}
              onRowClick={(p) => navigate(`/orders/${p.id}`)}
              sx={{ '& .MuiDataGrid-row': { cursor: 'pointer' } }}
              initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
              pageSizeOptions={[25, 50, 100]}
              localeText={{ noRowsLabel: '주문이 없습니다.' }}
            />
          </Box>
        </QueryState>
      </Card>
      <OrderFormDialog
        open={params.get('new') === '1'}
        onClose={() => setParams((p) => { p.delete('new'); return p; })}
        onCreated={(o) => navigate(`/orders/${o.id}`)}
      />
    </>
  );
}
