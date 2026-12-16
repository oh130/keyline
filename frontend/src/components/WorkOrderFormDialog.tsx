import { useEffect, useState } from 'react';
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Stack, TextField,
  Typography,
} from '@mui/material';
import { useCreateWorkOrder, useMaterialCheck, useProducts, useWorkers } from '../api/hooks';
import type { WorkOrderSummary } from '../api/types';
import MaterialCheck from './MaterialCheck';
import { useNotify } from './Notify';

/**
 * 작업 지시 생성. 주문에서 열면 제품·수량이 주문 기준으로 고정되고(남은 수량까지),
 * 단독으로 열면 재고용 생산(주문 없음)으로 만든다.
 */
export default function WorkOrderFormDialog({ open, onClose, onCreated, order }: {
  open: boolean;
  onClose: () => void;
  onCreated?: (w: WorkOrderSummary) => void;
  order?: { id: number; orderNo: string; productId: number; productName: string; maxQty: number; dueDate: string | null };
}) {
  const notify = useNotify();
  const { data: products = [] } = useProducts();
  const { data: workers = [] } = useWorkers(open);
  const create = useCreateWorkOrder();
  const [productId, setProductId] = useState<number | ''>('');
  const [quantity, setQuantity] = useState(1);
  const [assigneeId, setAssigneeId] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setProductId(order?.productId ?? '');
      setQuantity(order?.maxQty ?? 1);
      setAssigneeId('');
      setDueDate(order?.dueDate ?? '');
      setNote('');
    }
  }, [open, order]);

  const check = useMaterialCheck(productId === '' ? null : productId, quantity);
  const max = order?.maxQty ?? 500;

  const submit = async () => {
    try {
      const w = await create.mutateAsync({
        productId: order ? null : Number(productId), salesOrderId: order?.id ?? null, quantity,
        assigneeId: assigneeId === '' ? null : assigneeId, dueDate: dueDate || null, note: note.trim() || null,
      });
      notify.success(`작업 지시 ${w.woNo}을(를) 만들었습니다. 승인하면 생산을 시작할 수 있습니다.`);
      onCreated?.(w);
      onClose();
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        작업 지시 만들기
        {order && <Typography color="text.secondary" fontSize={14}>주문 {order.orderNo} · {order.productName}</Typography>}
      </DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={2}>
              <TextField select label="제품" value={productId} disabled={!!order} onChange={(e) => setProductId(Number(e.target.value))}>
                {products.filter((p) => p.active || p.id === productId).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
              </TextField>
              <TextField
                label="수량" type="number" value={quantity}
                onChange={(e) => setQuantity(Math.max(0, Math.min(max, Number(e.target.value))))}
                helperText={order ? `이 주문에 추가로 계획할 수 있는 수량: ${max}` : '재고용 생산'}
                slotProps={{ htmlInput: { min: 1, max } }}
              />
              <TextField select label="담당 작업자" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value === '' ? '' : Number(e.target.value))}>
                <MenuItem value="">나중에 배정</MenuItem>
                {workers.map((w) => <MenuItem key={w.id} value={w.id}>{w.name} (@{w.username})</MenuItem>)}
              </TextField>
              <TextField label="완료 목표일" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
              <TextField label="메모" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>자재 미리 확인</Typography>
            {productId === '' ? (
              <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary', border: '1px dashed', borderColor: 'divider', borderRadius: 2 }}>
                제품을 고르세요.
              </Box>
            ) : check.data ? (
              <MaterialCheck check={check.data} compact showReceiveLinks={false} />
            ) : (
              <Box sx={{ py: 6, display: 'grid', placeItems: 'center' }}><CircularProgress size={24} /></Box>
            )}
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" onClick={submit} disabled={productId === '' || quantity < 1 || create.isPending}>
          {create.isPending ? <CircularProgress size={18} color="inherit" /> : '만들기 (승인 대기)'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
