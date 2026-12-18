import { useEffect, useState } from 'react';
import {
  Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Switch, TextField,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { useCreateUser, useUpdateUser, useUsers } from '../api/hooks';
import type { Role, User } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { PageHeader, QueryState, StatusChip } from '../components/common';
import { useNotify } from '../components/Notify';
import { ROLE } from '../labels';
import { fmtDateTime } from '../format';

export default function UsersPage() {
  const { data = [], isLoading, error } = useUsers();
  const { user: me } = useAuth();
  const update = useUpdateUser();
  const notify = useNotify();
  const [editing, setEditing] = useState<User | 'new' | null>(null);

  const toggleActive = async (u: User) => {
    try {
      await update.mutateAsync({ id: u.id, active: !u.active });
      notify.success(u.active ? `${u.name} 계정을 비활성화했습니다.` : `${u.name} 계정을 활성화했습니다.`);
    } catch (e) { notify.error(e); }
  };

  const columns: GridColDef<User>[] = [
    { field: 'name', headerName: '이름', width: 140 },
    { field: 'username', headerName: '아이디', width: 140, renderCell: (p) => <span className="mono">{p.value}</span> },
    { field: 'role', headerName: '역할', width: 120, renderCell: (p) => <StatusChip value={ROLE[p.row.role]} /> },
    {
      field: 'active', headerName: '활성', width: 90,
      renderCell: (p) => <Switch size="small" checked={p.row.active} disabled={p.row.id === me?.id} onChange={() => toggleActive(p.row)} />,
    },
    { field: 'createdAt', headerName: '등록일', width: 160, valueFormatter: (v) => fmtDateTime(v as string) },
    {
      field: 'edit', headerName: '', flex: 1, sortable: false, align: 'right',
      renderCell: (p) => (
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', alignItems: 'center', height: '100%' }}>
          {p.row.id === me?.id && <Chip size="small" label="나" />}
          <Button size="small" onClick={() => setEditing(p.row)}>수정</Button>
        </Stack>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="사용자"
        description="역할에 따라 볼 수 있는 메뉴와 할 수 있는 작업이 달라집니다. 계정은 지우지 않고 비활성화합니다(이력 보존)."
        actions={<Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEditing('new')}>사용자 등록</Button>}
      />
      <Card>
        <QueryState isLoading={isLoading} error={error}>
          <Box sx={{ height: 520 }}>
            <DataGrid rows={data} columns={columns} rowHeight={52} hideFooter />
          </Box>
        </QueryState>
      </Card>
      <UserDialog user={editing} isSelf={editing !== 'new' && editing?.id === me?.id} onClose={() => setEditing(null)} />
    </>
  );
}

function UserDialog({ user, isSelf, onClose }: { user: User | 'new' | null; isSelf: boolean; onClose: () => void }) {
  const notify = useNotify();
  const create = useCreateUser();
  const update = useUpdateUser();
  const isNew = user === 'new';
  const [f, setF] = useState({ username: '', name: '', role: 'WORKER' as Role, password: '' });
  useEffect(() => {
    if (user === 'new') setF({ username: '', name: '', role: 'WORKER', password: '' });
    else if (user) setF({ username: user.username, name: user.name, role: user.role, password: '' });
  }, [user]);

  const submit = async () => {
    try {
      if (isNew) await create.mutateAsync(f);
      else await update.mutateAsync({ id: (user as User).id, name: f.name, role: f.role, password: f.password || undefined });
      notify.success(isNew ? '사용자를 등록했습니다.' : '사용자를 수정했습니다.');
      onClose();
    } catch (e) { notify.error(e); }
  };

  const pending = create.isPending || update.isPending;
  const valid = f.name.trim() && (isNew ? f.username.trim() && f.password.length >= 6 : !f.password || f.password.length >= 6);

  return (
    <Dialog open={!!user} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{isNew ? '사용자 등록' : '사용자 수정'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <TextField label="아이디" required value={f.username} disabled={!isNew} onChange={(e) => setF({ ...f, username: e.target.value })} />
          <TextField label="이름" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <TextField select label="역할" value={f.role} disabled={isSelf} onChange={(e) => setF({ ...f, role: e.target.value as Role })}
            helperText={isSelf ? '자기 역할은 바꿀 수 없습니다 (관리자가 없어지는 것 방지)' : undefined}>
            {(Object.keys(ROLE) as Role[]).map((r) => <MenuItem key={r} value={r}>{ROLE[r].label}</MenuItem>)}
          </TextField>
          <TextField
            label={isNew ? '비밀번호' : '새 비밀번호 (바꿀 때만)'} type="password" required={isNew}
            value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}
            helperText="6자 이상" error={!!f.password && f.password.length < 6}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" onClick={submit} disabled={!valid || pending}>저장</Button>
      </DialogActions>
    </Dialog>
  );
}
