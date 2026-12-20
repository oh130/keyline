import { Box, Stack, Tooltip, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import type { RouteStep } from '../api/types';
import { STEP_TYPE } from '../labels';

/**
 * 유닛 1대가 라우팅의 어디까지 왔는지 한 줄로 보여준다.
 * 끝난 공정은 초록 체크, 지금 공정은 파란 테두리, 남은 공정은 회색.
 * 지금 공정의 설비가 멈춰 있으면 빨간색으로 표시한다.
 */
export function RouteSteps({ route, failed }: { route: RouteStep[]; failed?: boolean }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
      {route.map((s, i) => {
        const current = s.state === 'CURRENT';
        const done = s.state === 'DONE';
        const bad = current && (failed || s.equipmentDown);
        const color = bad ? 'error.main' : done ? 'success.main' : current ? 'primary.main' : 'text.disabled';
        return (
          <Stack key={s.seq} direction="row" sx={{ alignItems: 'center' }}>
            {i > 0 && <Box sx={{ width: 16, height: 2, bgcolor: done || current ? color : 'divider', mx: 0.5 }} />}
            <Tooltip
              title={`${STEP_TYPE[s.type].label} · ${s.equipmentCode} ${s.equipmentName}${s.equipmentDown ? ' (정지)' : ''} · 표준 ${fmtSec(s.standardSeconds)}`}
            >
              <Stack
                direction="row" spacing={0.5}
                sx={{
                  alignItems: 'center', px: 1, py: 0.4, borderRadius: 5, border: 1.5, borderColor: color,
                  bgcolor: current ? (bad ? 'rgba(220,38,38,0.06)' : 'primary.light') : 'transparent',
                }}
              >
                {done && <CheckRoundedIcon sx={{ fontSize: 15, color }} />}
                <Typography
                  sx={{ fontSize: 13, fontWeight: current ? 800 : 600, color: done || current ? 'text.primary' : 'text.secondary', whiteSpace: 'nowrap' }}
                >
                  {s.name}
                </Typography>
              </Stack>
            </Tooltip>
          </Stack>
        );
      })}
    </Stack>
  );
}

/** 표준 시간 표기: 45분 / 3분 20초 / 40초 */
export function fmtSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}초`;
  return s === 0 ? `${m}분` : `${m}분 ${s}초`;
}
