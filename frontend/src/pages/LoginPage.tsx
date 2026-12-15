import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider, Grid, Stack, TextField, Typography,
} from '@mui/material';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import EngineeringRoundedIcon from '@mui/icons-material/EngineeringRounded';
import ConstructionRoundedIcon from '@mui/icons-material/ConstructionRounded';
import { homePath, useAuth } from '../auth/AuthContext';
import { errorMessage } from '../api/client';
import Logo from '../components/Logo';

/** 조교·발표 시연용 데모 계정: 한 번 클릭으로 바로 로그인 */
const DEMO = [
  { username: 'admin', password: 'admin1234', name: '김공방', role: '관리자', desc: '전체 기능, 사용자·기준정보·감사 로그', icon: <AdminPanelSettingsRoundedIcon /> },
  { username: 'manager', password: 'manager1234', name: '박생산', role: '생산 담당', desc: '주문, 작업 지시 승인, 입고, 출하', icon: <EngineeringRoundedIcon /> },
  { username: 'worker1', password: 'worker1234', name: '이조립', role: '작업자', desc: '배정된 작업 조립, 검사, 포장', icon: <ConstructionRoundedIcon /> },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const doLogin = async (u: string, p: string) => {
    setError(null);
    setBusy(u);
    try {
      const user = await login(u, p);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : homePath(user.role), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    doLogin(username.trim(), password);
  };

  return (
    <Box
      sx={{
        minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2,
        background: 'radial-gradient(1200px 600px at 10% -10%, #DCE5FF 0%, transparent 60%), radial-gradient(900px 500px at 110% 110%, #FFF1D6 0%, transparent 60%), #F4F6FB',
      }}
    >
      <Grid container spacing={4} sx={{ maxWidth: 1040, alignItems: 'center' }}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Stack spacing={2.5}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <Logo size={52} />
              <Box>
                <Typography variant="h4">KeyLine</Typography>
                <Typography color="text.secondary" fontWeight={600}>소규모 공방 생산·재고 관리 시스템</Typography>
              </Box>
            </Stack>
            <Typography sx={{ fontSize: 18, lineHeight: 1.7 }}>
              수제 키보드 공방의 <b>주문 → 작업 지시 → 조립 → 검사 → 포장 → 출하</b>를 한 화면에서 관리합니다.
            </Typography>
            <Stack spacing={1.2}>
              {[
                ['정확한 재고', '조립하면 BOM대로 부품이 자동 차감되고, 모든 변동이 이력으로 남습니다.'],
                ['양방향 추적', '완제품 시리얼 ↔ 부품 로트를 양쪽에서 추적해 회수 대상을 바로 찾습니다.'],
                ['흐름 관리', '자재가 모자란 작업 지시는 승인 단계에서 미리 막고, 불량 유형을 집계합니다.'],
              ].map(([t, d]) => (
                <Stack key={t} direction="row" spacing={1.5}>
                  <Chip label={t} color="primary" size="small" sx={{ minWidth: 92 }} />
                  <Typography variant="body2" color="text.secondary">{d}</Typography>
                </Stack>
              ))}
            </Stack>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ boxShadow: '0 20px 50px rgba(30,63,184,0.10)' }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>로그인</Typography>
              <form onSubmit={onSubmit}>
                <Stack spacing={2}>
                  {error && <Alert severity="error">{error}</Alert>}
                  <TextField label="아이디" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus size="medium" />
                  <TextField label="비밀번호" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" size="medium" />
                  <Button type="submit" variant="contained" size="large" disabled={!username || !password || !!busy}>
                    {busy === username ? <CircularProgress size={22} color="inherit" /> : '로그인'}
                  </Button>
                </Stack>
              </form>

              <Divider sx={{ my: 3 }}>
                <Typography variant="caption" color="text.secondary">데모 계정으로 바로 체험</Typography>
              </Divider>
              <Stack spacing={1.2}>
                {DEMO.map((d) => (
                  <Button
                    key={d.username}
                    variant="outlined"
                    color="inherit"
                    onClick={() => doLogin(d.username, d.password)}
                    disabled={!!busy}
                    sx={{ justifyContent: 'flex-start', py: 1.2, px: 2, borderColor: 'divider', textAlign: 'left', '&:hover': { borderColor: 'primary.main', bgcolor: 'primary.light' } }}
                    startIcon={busy === d.username ? <CircularProgress size={18} /> : d.icon}
                  >
                    <Box sx={{ flex: 1 }}>
                      <Typography fontWeight={800} fontSize={14}>
                        {d.role} · {d.name}
                        <Typography component="span" className="mono" color="text.secondary" fontSize={12} sx={{ ml: 1 }}>
                          {d.username} / {d.password}
                        </Typography>
                      </Typography>
                      <Typography variant="caption" color="text.secondary">{d.desc}</Typography>
                    </Box>
                  </Button>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
