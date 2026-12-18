import { useEffect, useState } from 'react';
import { Box, Card, Chip, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { useAuditLogs } from '../api/hooks';
import type { AuditLog } from '../api/types';
import { PageHeader, QueryState } from '../components/common';
import { AUDIT_ACTION } from '../labels';
import { fmtDateTime } from '../format';

const ACTION_COLOR = (a: string): 'default' | 'error' | 'warning' | 'success' | 'primary' => {
  if (a.includes('FAIL') || a.includes('SCRAP') || a.includes('HOLD') || a.includes('CANCEL')) return 'error';
  if (a.includes('ADJUST') || a.includes('UPDATE') || a.includes('BOM')) return 'warning';
  if (a.includes('PASS') || a.includes('SHIP') || a.includes('RECEIVE')) return 'success';
  if (a === 'LOGIN') return 'default';
  return 'primary';
};

/** 감사 로그: 누가, 언제, 무엇을 바꿨는지. 재고·품질 기록을 나중에 의심할 때 근거가 된다. */
export default function AuditPage() {
  const [input, setInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [paginationModel, setPaginationModel] = useState({ page: 0, pageSize: 50 });

  useEffect(() => {
    const t = setTimeout(() => { setKeyword(input.trim()); setPaginationModel((m) => ({ ...m, page: 0 })); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const { data, isLoading, error, isFetching } = useAuditLogs({ page: paginationModel.page, size: paginationModel.pageSize, keyword });

  const columns: GridColDef<AuditLog>[] = [
    { field: 'createdAt', headerName: '일시', width: 160, valueFormatter: (v) => fmtDateTime(v as string) },
    { field: 'username', headerName: '사용자', width: 110, renderCell: (p) => <span className="mono">{p.value}</span> },
    {
      field: 'action', headerName: '작업', width: 150,
      renderCell: (p) => <Chip size="small" label={AUDIT_ACTION[p.row.action] ?? p.row.action} color={ACTION_COLOR(p.row.action)} variant="outlined" />,
    },
    { field: 'targetRef', headerName: '대상', width: 200, renderCell: (p) => (p.row.targetRef ? <span className="mono">{p.row.targetRef}</span> : '-') },
    { field: 'detail', headerName: '내용', flex: 1, minWidth: 240, renderCell: (p) => <Typography variant="body2" noWrap title={p.row.detail ?? ''}>{p.row.detail ?? ''}</Typography> },
  ];

  return (
    <>
      <PageHeader title="감사 로그" description="모든 변경 작업이 이 기록과 같은 트랜잭션으로 남습니다. 작업이 실패하면 기록도 남지 않습니다." />
      <Card>
        <Stack direction="row" sx={{ p: 2 }}>
          <TextField
            placeholder="사용자·대상·내용 검색" value={input} onChange={(e) => setInput(e.target.value)} sx={{ width: 320 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }}
          />
        </Stack>
        <QueryState isLoading={isLoading} error={error}>
          <Box sx={{ height: 660 }}>
            <DataGrid
              rows={data?.content ?? []} columns={columns} rowCount={data?.totalElements ?? 0} loading={isFetching}
              paginationMode="server" paginationModel={paginationModel} onPaginationModelChange={setPaginationModel}
              pageSizeOptions={[50, 100]} disableColumnSorting rowHeight={44}
              localeText={{ noRowsLabel: '기록이 없습니다.' }}
            />
          </Box>
        </QueryState>
      </Card>
    </>
  );
}
