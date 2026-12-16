import { useEffect, useState } from 'react';
import {
  Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid,
  MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { useCreateOrder, useMaterialCheck, useProducts, useWorkers } from '../api/hooks';
import type { OrderSummary } from '../api/types';
import { fmtWon, today } from '../format';
import MaterialCheck from './MaterialCheck';
import { useNotify } from './Notify';

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * 주문 등록.
 * 수량을 입력하는 동안 자재 충족 여부를 바로 보여줘서, 주문을 받는 시점에 "만들 수 있는지"를 알 수 있다.
 */
export default function OrderFormDialog({ open, onClose, onCreated }: {
  open: boolean; onClose: () => void; onCreated: (o: OrderSummary) => void;
}) {
  const notify = useNotify();
  const { data: products = [] } = useProducts();
  const { data: workers = [] } = useWorkers(open);
  const create = useCreateOrder();
  const [customerName, setCustomerName] = useState('');
  const [productId, setProductId] = useState<number | ''>('');
  const [quantity, setQuantity] = useState(1);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [createWo, setCreateWo] = useState(true);
  const [assigneeId, setAssigneeId] = useState<number | ''>('');

  useEffect(() => {
    if (open) {
      setCustomerName(''); setProductId(''); setQuantity(1); setDueDate(''); setNote(''); setCreateWo(true); setAssigneeId('');
    }
  }, [open]);

  const debouncedQty = useDebounced(quantity);
  const check = useMaterialCheck(productId === '' ? null : productId, debouncedQty);
  const product = products.find((p) => p.id === productId);
  const valid = customerName.trim() && productId !== '' && quantity >= 1 && quantity <= 500;

  const submit = async () => {
    try {
      const o = await create.mutateAsync({
        customerName: customerName.trim(), productId: Number(productId), quantity, dueDate: dueDate || null,
        note: note.trim() || null, createWorkOrder: createWo, assigneeId: createWo && assigneeId !== '' ? assigneeId : null,
      });
      notify.success(`주문 ${o.orderNo}을(를) 등록했습니다.`);
      onCreated(o);
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>주문 등록</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={2}>
              <TextField label="고객명" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoFocus />
              <TextField select label="제품" required value={productId} onChange={(e) => setProductId(Number(e.target.value))}>
                {products.filter((p) => p.active).map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    <Box>
                      <Typography fontWeight={700} fontSize={14}>{p.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{p.code} · {fmtWon(p.price)}</Typography>
                    </Box>
                  </MenuItem>
                ))}
              </TextField>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="수량" type="number" required value={quantity}
                  onChange={(e) => setQuantity(Math.max(0, Math.min(500, Number(e.target.value))))}
                  slotProps={{ htmlInput: { min: 1, max: 500 } }} sx={{ flex: 1 }}
                />
                <TextField
                  label="납기" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: today() } }} sx={{ flex: 1.4 }}
                />
              </Stack>
              <TextField label="메모" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} />
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: '#F8FAFD', border: 1, borderColor: 'divider' }}>
                <FormControlLabel
                  control={<Checkbox checked={createWo} onChange={(e) => setCreateWo(e.target.checked)} />}
                  label={<Typography fontWeight={700} fontSize={14}>작업 지시도 같이 만들기 (승인 대기)</Typography>}
                />
                {createWo && (
                  <TextField select label="담당 작업자" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value === '' ? '' : Number(e.target.value))} fullWidth sx={{ mt: 1 }}>
                    <MenuItem value="">나중에 배정</MenuItem>
                    {workers.map((w) => <MenuItem key={w.id} value={w.id}>{w.name} (@{w.username})</MenuItem>)}
                  </TextField>
                )}
              </Box>
              {product && (
                <Typography variant="body2" color="text.secondary">
                  예상 매출 <b>{fmtWon(product.price * quantity)}</b> · 자재 원가 {fmtWon(product.materialCost * quantity)}
                </Typography>
              )}
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>자재 미리 확인</Typography>
            {productId === '' ? (
              <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary', border: '1px dashed', borderColor: 'divider', borderRadius: 2 }}>
                제품과 수량을 고르면 지금 재고로 만들 수 있는지 바로 보여줍니다.
              </Box>
            ) : check.data ? (
              <Box sx={{ opacity: check.isFetching ? 0.6 : 1, transition: 'opacity .2s' }}>
                <MaterialCheck check={check.data} compact showReceiveLinks={false} />
              </Box>
            ) : (
              <Box sx={{ py: 6, display: 'grid', placeItems: 'center' }}><CircularProgress size={24} /></Box>
            )}
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" onClick={submit} disabled={!valid || create.isPending}>
          {create.isPending ? <CircularProgress size={18} color="inherit" /> : '주문 등록'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
