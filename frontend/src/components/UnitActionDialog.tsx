import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, ButtonBase, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField,
  ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import { useUnitAction } from '../api/hooks';
import type { DefectType, Unit } from '../api/types';
import { DEFECT } from '../labels';
import { Code } from './common';
import { useNotify } from './Notify';

const DEFECTS = Object.keys(DEFECT) as DefectType[];

/**
 * 검사 결과 입력.
 * 불합격이면 불량 유형을 반드시 고르게 한다. 개요의 "불합격 사유가 기록되지 않아 같은 불량이 반복됨"을 막는 장치이고,
 * 이렇게 모인 코드가 품질 화면의 파레토 차트와 의심 로트 분석의 재료가 된다.
 */
export function InspectDialog({ unit, onClose, onDone }: { unit: Unit | null; onClose: () => void; onDone?: (u: Unit) => void }) {
  const notify = useNotify();
  const action = useUnitAction();
  const [result, setResult] = useState<'pass' | 'fail'>('pass');
  const [defect, setDefect] = useState<DefectType | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (unit) { setResult('pass'); setDefect(null); setNote(''); }
  }, [unit]);

  const submit = async () => {
    if (!unit) return;
    try {
      const u = await action.mutateAsync({
        serial: unit.serialNo,
        action: { kind: 'inspect', passed: result === 'pass', defectType: result === 'fail' ? defect : null, note },
      });
      notify.success(result === 'pass' ? `${u.serialNo} 합격. 다음: ${u.currentStep?.name ?? '-'}` : `${u.serialNo} 불합격 기록.`);
      onDone?.(u);
      onClose();
    } catch (e) { notify.error(e); }
  };

  return (
    <Dialog open={!!unit} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {unit?.currentStep?.name ?? '검사'} 결과 입력
        {unit && <Typography color="text.secondary" fontSize={14}><Code strong>{unit.serialNo}</Code> · {unit.product.name}{unit.reworkCount > 0 && ` · 재작업 ${unit.reworkCount}회차`}</Typography>}
      </DialogTitle>
      <DialogContent dividers>
        <ToggleButtonGroup
          exclusive fullWidth value={result} onChange={(_, v) => v && setResult(v)}
          sx={{ mb: 2, '& .MuiToggleButton-root': { py: 1.5, fontWeight: 800, fontSize: 16 } }}
        >
          <ToggleButton value="pass" color="success"><CheckCircleRoundedIcon sx={{ mr: 1 }} />합격</ToggleButton>
          <ToggleButton value="fail" color="error"><CancelRoundedIcon sx={{ mr: 1 }} />불합격</ToggleButton>
        </ToggleButtonGroup>
        {result === 'fail' && (
          <>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>불량 유형 <Typography component="span" color="error">*</Typography></Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1, mb: 2 }}>
              {DEFECTS.map((d) => (
                <ButtonBase
                  key={d}
                  onClick={() => setDefect(d)}
                  sx={{
                    p: 1.3, borderRadius: 2, border: 2, textAlign: 'left', display: 'block',
                    borderColor: defect === d ? 'error.main' : 'divider',
                    bgcolor: defect === d ? 'rgba(220,38,38,0.06)' : 'transparent',
                  }}
                >
                  <Typography fontWeight={700} fontSize={14}>{DEFECT[d].label}</Typography>
                  <Typography variant="caption" color="text.secondary">{DEFECT[d].hint}</Typography>
                </ButtonBase>
              ))}
            </Box>
          </>
        )}
        <TextField
          label={result === 'fail' ? '메모 (증상, 위치 등)' : '메모 (선택)'} value={note} onChange={(e) => setNote(e.target.value)}
          fullWidth multiline minRows={2}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">취소</Button>
        <Button
          variant="contained" color={result === 'pass' ? 'success' : 'error'} onClick={submit}
          disabled={action.isPending || (result === 'fail' && !defect)}
        >
          {action.isPending ? <CircularProgress size={18} color="inherit" /> : result === 'pass' ? '합격 처리' : '불합격 처리'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** 불합격 유닛 처리: 재작업(떨어진 검사 공정으로) 또는 폐기(관리자·생산 담당만) */
export function FailedUnitDialog({ unit, canScrap, onClose }: { unit: Unit | null; canScrap: boolean; onClose: () => void }) {
  const notify = useNotify();
  const action = useUnitAction();
  const [note, setNote] = useState('');
  useEffect(() => { if (unit) setNote(''); }, [unit]);

  const run = async (kind: 'rework' | 'scrap') => {
    if (!unit) return;
    try {
      await action.mutateAsync({ serial: unit.serialNo, action: { kind, note } });
      notify.success(kind === 'rework' ? `${unit.serialNo} 재작업 완료. 같은 검사를 다시 받습니다.` : `${unit.serialNo} 폐기 처리.`);
      onClose();
    } catch (e) { notify.error(e); }
  };

  return (
    <Dialog open={!!unit} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>불합격 유닛 처리</DialogTitle>
      <DialogContent dividers>
        {unit && (
          <Stack spacing={2}>
            <Alert severity="error">
              <Code strong>{unit.serialNo}</Code> · {unit.lastDefect ? DEFECT[unit.lastDefect].label : '불량'}
              {unit.lastInspectionNote && <> — {unit.lastInspectionNote}</>}
            </Alert>
            <Typography variant="body2" color="text.secondary">
              <b>재작업</b>: 고친 뒤 떨어진 검사 공정으로 되돌립니다. 사용한 부품 로트 기록은 그대로 남습니다.<br />
              <b>폐기</b>: 수리가 불가능하면 폐기합니다. 같은 작업 지시에서 한 대를 다시 조립할 수 있게 됩니다.
            </Typography>
            <TextField label="조치 내용" value={note} onChange={(e) => setNote(e.target.value)} fullWidth multiline minRows={2} />
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">닫기</Button>
        {canScrap && <Button color="error" onClick={() => run('scrap')} disabled={action.isPending}>폐기</Button>}
        <Button variant="contained" onClick={() => run('rework')} disabled={action.isPending}>재작업 완료</Button>
      </DialogActions>
    </Dialog>
  );
}
