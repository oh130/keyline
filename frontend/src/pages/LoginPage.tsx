import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, CircularProgress, Stack, TextField, Typography,
} from '@mui/material';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import EngineeringRoundedIcon from '@mui/icons-material/EngineeringRounded';
import ConstructionRoundedIcon from '@mui/icons-material/ConstructionRounded';
import { homePath, useAuth } from '../auth/AuthContext';
import { errorMessage } from '../api/client';
import Logo from '../components/Logo';

/** 조교·발표 시연용 데모 계정: 한 번 클릭으로 바로 로그인 */
const DEMO = [
  { username: 'admin', password: 'admin1234', role: '관리자', icon: <AdminPanelSettingsRoundedIcon /> },
  { username: 'manager', password: 'manager1234', role: '생산 담당', icon: <EngineeringRoundedIcon /> },
  { username: 'worker1', password: 'worker1234', role: '작업자', icon: <ConstructionRoundedIcon /> },
];

const FLOW = ['주문', '작업 지시', '조립', '검사', '포장', '출하'];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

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
      <Box
        sx={{
          width: '100%', maxWidth: 940, display: 'grid', alignItems: 'center',
          gridTemplateColumns: { xs: '1fr', md: '1fr 380px' }, gap: { xs: 4, md: 8 },
        }}
      >
        <Box>
          <Stack spacing={4}>
            <Stack direction="row" spacing={1.2} sx={{ alignItems: 'center' }}>
              <Logo size={36} />
              <Typography sx={{ fontSize: 22, fontWeight: 800 }}>KeyLine</Typography>
            </Stack>
            <Typography component="h1" sx={{ fontSize: { xs: 32, md: 40 }, fontWeight: 800, lineHeight: 1.3, letterSpacing: '-0.02em' }}>
              주문부터 출하까지,
              <br />
              키보드 생산을 한눈에.
            </Typography>
            <Typography color="text.secondary" sx={{ fontSize: { xs: 14, md: 16 }, fontWeight: 600, whiteSpace: 'nowrap' }}>
              {FLOW.map((s, i) => (
                <span key={s}>
                  {i > 0 && <Box component="span" sx={{ color: 'text.disabled', mx: 1 }}>›</Box>}
                  {s}
                </span>
              ))}
            </Typography>
          </Stack>
        </Box>

        <Box>
          <Card sx={{ boxShadow: '0 20px 50px rgba(30,63,184,0.10)' }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ mb: 2.5 }}>어떤 역할로 볼까요?</Typography>
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              <Stack spacing={1.2}>
                {DEMO.map((d) => (
                  <Button
                    key={d.username}
                    variant="outlined"
                    color="inherit"
                    onClick={() => doLogin(d.username, d.password)}
                    disabled={!!busy}
                    sx={{ justifyContent: 'flex-start', py: 1.4, px: 2, borderColor: 'divider', textAlign: 'left', '&:hover': { borderColor: 'primary.main', bgcolor: 'primary.light' } }}
                    startIcon={busy === d.username ? <CircularProgress size={18} /> : d.icon}
                  >
                    <Stack direction="row" sx={{ flex: 1, alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                      <Typography fontWeight={700} fontSize={15}>{d.role}</Typography>
                      <Typography className="mono" color="text.secondary" fontSize={12} sx={{ whiteSpace: 'nowrap' }}>
                        {d.username}
                      </Typography>
                    </Stack>
                  </Button>
                ))}
              </Stack>

              {/* 회원가입은 없다. 계정은 관리자가 '사용자 관리'에서 만들고, 그 계정은 여기서 로그인한다 */}
              {showForm ? (
                <form onSubmit={onSubmit}>
                  <Stack spacing={1.5} sx={{ mt: 3 }}>
                    <TextField label="아이디" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus size="small" />
                    <TextField label="비밀번호" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" size="small" />
                    <Button type="submit" variant="contained" disabled={!username || !password || !!busy}>
                      {busy === username ? <CircularProgress size={20} color="inherit" /> : '로그인'}
                    </Button>
                  </Stack>
                </form>
              ) : (
                <Button size="small" color="inherit" onClick={() => setShowForm(true)} sx={{ mt: 2, color: 'text.secondary' }}>
                  다른 계정으로 로그인
                </Button>
              )}
            </CardContent>
          </Card>
        </Box>
      </Box>
    </Box>
  );
}
