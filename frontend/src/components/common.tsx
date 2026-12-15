import type { ReactNode } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogContentText, DialogTitle, LinearProgress, Skeleton, Stack, Tooltip, Typography,
} from '@mui/material';
import { errorMessage } from '../api/client';
import type { Label } from '../labels';
import type { Progress } from '../api/types';

/** 화면 제목 + 설명 + 오른쪽 버튼 영역 */
export function PageHeader({ title, description, actions, back }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode;
}) {
  return (
    <Box sx={{ mb: 3 }}>
      {back}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-end' }, justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5" component="h1">{title}</Typography>
          {description && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{description}</Typography>}
        </Box>
        {actions && <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>{actions}</Stack>}
      </Stack>
    </Box>
  );
}

export function StatusChip({ value, size = 'small' }: { value: Label; size?: 'small' | 'medium' }) {
  return (
    <Chip
      size={size}
      label={value.label}
      color={value.color}
      variant={value.color === 'default' ? 'outlined' : 'filled'}
      sx={{ fontWeight: 700 }}
    />
  );
}

/** 대시보드 숫자 카드 */
export function KpiCard({ label, value, unit, hint, color = 'text.primary', icon, onClick }: {
  label: string; value: ReactNode; unit?: string; hint?: ReactNode; color?: string; icon?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <Card
      onClick={onClick}
      sx={{
        height: '100%', cursor: onClick ? 'pointer' : 'default', transition: 'all .15s',
        '&:hover': onClick ? { borderColor: 'primary.main', transform: 'translateY(-2px)' } : undefined,
      }}
    >
      <CardContent sx={{ p: 2.2, '&:last-child': { pb: 2.2 } }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Typography variant="body2" color="text.secondary" fontWeight={600}>{label}</Typography>
          {icon && <Box sx={{ color: 'text.disabled', display: 'flex' }}>{icon}</Box>}
        </Stack>
        <Typography sx={{ fontSize: 30, fontWeight: 800, mt: 0.5, color, letterSpacing: '-0.02em' }}>
          {value}
          {unit && <Typography component="span" sx={{ fontSize: 15, fontWeight: 700, ml: 0.5, color: 'text.secondary' }}>{unit}</Typography>}
        </Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </CardContent>
    </Card>
  );
}

/** 쿼리 상태(로딩/오류)를 한 가지 모양으로 보여준다 */
export function QueryState({ isLoading, error, children, skeleton = 6 }: {
  isLoading: boolean; error: unknown; children: ReactNode; skeleton?: number;
}) {
  if (isLoading) {
    return (
      <Stack spacing={1.2}>
        {Array.from({ length: skeleton }).map((_, i) => <Skeleton key={i} variant="rounded" height={42} />)}
      </Stack>
    );
  }
  if (error) return <Alert severity="error">{errorMessage(error)}</Alert>;
  return <>{children}</>;
}

export function Loading() {
  return (
    <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}>
      <CircularProgress size={28} />
    </Box>
  );
}

export function EmptyState({ title, description, action, icon }: {
  title: string; description?: string; action?: ReactNode; icon?: ReactNode;
}) {
  return (
    <Box sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
      {icon && <Box sx={{ fontSize: 44, color: 'text.disabled', mb: 1, '& svg': { fontSize: 44 } }}>{icon}</Box>}
      <Typography fontWeight={700} color="text.primary">{title}</Typography>
      {description && <Typography variant="body2" sx={{ mt: 0.5 }}>{description}</Typography>}
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Box>
  );
}

export function ConfirmDialog({ open, title, message, confirmText = '확인', color = 'primary', onClose, onConfirm, loading, children }: {
  open: boolean; title: string; message?: ReactNode; confirmText?: string;
  color?: 'primary' | 'error' | 'warning' | 'success'; onClose: () => void; onConfirm: () => void; loading?: boolean;
  children?: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {message && <DialogContentText component="div">{message}</DialogContentText>}
        {children}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button variant="contained" color={color} onClick={onConfirm} disabled={loading}>
          {loading ? <CircularProgress size={18} color="inherit" /> : confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * 작업 지시 진행 막대: 포장 완료(초록) / 검사·포장 대기(파랑) / 불합격(빨강)을 한 줄에 겹쳐 보여준다.
 */
export function ProgressBar({ progress, quantity, height = 8, showText = true }: {
  progress: Progress; quantity: number; height?: number; showText?: boolean;
}) {
  const pct = (n: number) => Math.min(100, (n / Math.max(quantity, 1)) * 100);
  const done = pct(progress.done);
  const wip = pct(progress.awaitingInspection + progress.passed);
  const fail = pct(progress.failed);
  return (
    <Tooltip
      title={`포장 완료 ${progress.done} · 검사 대기 ${progress.awaitingInspection} · 포장 대기 ${progress.passed} · 불합격 ${progress.failed} · 폐기 ${progress.scrapped}`}
    >
      <Box sx={{ width: '100%' }}>
        <Box sx={{ display: 'flex', height, borderRadius: height, overflow: 'hidden', bgcolor: '#EBEEF5' }}>
          <Box sx={{ width: `${done}%`, bgcolor: 'success.main', transition: 'width .3s' }} />
          <Box sx={{ width: `${wip}%`, bgcolor: 'primary.main', opacity: 0.55, transition: 'width .3s' }} />
          <Box sx={{ width: `${fail}%`, bgcolor: 'error.main', transition: 'width .3s' }} />
        </Box>
        {showText && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.3, display: 'block' }}>
            {progress.done}/{quantity} 완료{progress.built - progress.done > 0 ? ` · 공정 중 ${progress.built - progress.done}` : ''}
          </Typography>
        )}
      </Box>
    </Tooltip>
  );
}

export function SimpleProgress({ value }: { value: number }) {
  return <LinearProgress variant="determinate" value={Math.max(0, Math.min(100, value))} sx={{ height: 6, borderRadius: 6 }} />;
}

/** 시리얼·로트 번호처럼 고정폭으로 보여줄 코드 */
export function Code({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return (
    <Typography component="span" className="mono" sx={{ fontSize: '0.92em', fontWeight: strong ? 700 : 500 }}>
      {children}
    </Typography>
  );
}

export function SectionCard({ title, action, children, noPadding, subtitle }: {
  title: ReactNode; action?: ReactNode; children: ReactNode; noPadding?: boolean; subtitle?: ReactNode;
}) {
  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" sx={{ px: 2.5, pt: 2, pb: 1.2, alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Box>
          <Typography variant="subtitle1">{title}</Typography>
          {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
        </Box>
        {action}
      </Stack>
      <Box sx={{ px: noPadding ? 0 : 2.5, pb: noPadding ? 0 : 2.5, flex: 1, minHeight: 0 }}>{children}</Box>
    </Card>
  );
}
