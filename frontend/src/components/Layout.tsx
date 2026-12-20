import { useState, type ReactElement } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar, Autocomplete, Avatar, Badge, Box, Chip, Divider, Drawer, IconButton, InputAdornment, List, ListItemButton,
  ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem, TextField, Toolbar, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import HandymanRoundedIcon from '@mui/icons-material/HandymanRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import CategoryRoundedIcon from '@mui/icons-material/CategoryRounded';
import GroupRoundedIcon from '@mui/icons-material/GroupRounded';
import HistoryEduRoundedIcon from '@mui/icons-material/HistoryEduRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import QrCode2RoundedIcon from '@mui/icons-material/QrCode2Rounded';
import PrecisionManufacturingRoundedIcon from '@mui/icons-material/PrecisionManufacturingRounded';
import { useAuth } from '../auth/AuthContext';
import { useDashboard, useTraceSearch } from '../api/hooks';
import type { Role, SearchHit } from '../api/types';
import { ROLE } from '../labels';
import Logo from './Logo';

const DRAWER = 248;

interface NavItem {
  to: string;
  label: string;
  icon: ReactElement;
  roles?: Role[];
  badge?: 'workstation' | 'orders' | 'equipment';
}

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: '현황',
    items: [
      { to: '/', label: '대시보드', icon: <DashboardRoundedIcon />, roles: ['ADMIN', 'MANAGER'] },
      { to: '/quality', label: '품질 분석', icon: <FactCheckRoundedIcon />, roles: ['ADMIN', 'MANAGER'] },
    ],
  },
  {
    title: '생산',
    items: [
      { to: '/orders', label: '판매 주문', icon: <ReceiptLongRoundedIcon />, roles: ['ADMIN', 'MANAGER'], badge: 'orders' },
      { to: '/work-orders', label: '작업 지시', icon: <AssignmentRoundedIcon /> },
      { to: '/workstation', label: '작업대', icon: <HandymanRoundedIcon />, badge: 'workstation' },
      { to: '/equipment', label: '설비·가동률', icon: <PrecisionManufacturingRoundedIcon />, badge: 'equipment' },
      { to: '/trace', label: '추적 조회', icon: <AccountTreeRoundedIcon /> },
    ],
  },
  {
    title: '자재',
    items: [
      { to: '/inventory', label: '재고·입고', icon: <Inventory2RoundedIcon /> },
      { to: '/master', label: '부품·제품·BOM', icon: <CategoryRoundedIcon /> },
    ],
  },
  {
    title: '관리',
    items: [
      { to: '/admin/users', label: '사용자 관리', icon: <GroupRoundedIcon />, roles: ['ADMIN'] },
      { to: '/admin/audit', label: '감사 로그', icon: <HistoryEduRoundedIcon />, roles: ['ADMIN'] },
    ],
  },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuEl, setMenuEl] = useState<HTMLElement | null>(null);
  const location = useLocation();
  const { data: dash } = useDashboard();

  const badgeCount = (b?: NavItem['badge']) => {
    if (!dash || !b) return 0;
    if (b === 'workstation') return dash.kpis.wipUnits + dash.kpis.failedUnits;
    if (b === 'equipment') return dash.kpis.downEquipment;
    return dash.kpis.readyToShip;
  };

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ gap: 1.2, px: 2.5 }}>
        <Logo size={30} />
        <Box>
          <Typography variant="h6" sx={{ lineHeight: 1.1, fontWeight: 900 }}>KeyLine</Typography>
          <Typography variant="caption" color="text.secondary">생산·재고 관리</Typography>
        </Box>
      </Toolbar>
      <Divider />
      <Box sx={{ flex: 1, overflowY: 'auto', py: 1 }}>
        {SECTIONS.map((section) => {
          const items = section.items.filter((i) => !i.roles || (user && i.roles.includes(user.role)));
          if (items.length === 0) return null;
          return (
            <List
              key={section.title}
              dense
              subheader={
                <ListSubheader sx={{ bgcolor: 'transparent', lineHeight: '32px', fontWeight: 700, fontSize: 12 }}>
                  {section.title}
                </ListSubheader>
              }
            >
              {items.map((item) => {
                const active = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
                const count = badgeCount(item.badge);
                return (
                  <ListItemButton
                    key={item.to}
                    component={NavLink}
                    to={item.to}
                    selected={active}
                    onClick={() => setMobileOpen(false)}
                    sx={{
                      mx: 1.2, borderRadius: 2, mb: 0.3,
                      '&.Mui-selected': { bgcolor: 'primary.light', color: 'primary.dark', '& svg': { color: 'primary.main' } },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 36 }}>{item.icon}</ListItemIcon>
                    <ListItemText primary={item.label} slotProps={{ primary: { fontWeight: active ? 800 : 600, fontSize: 14 } }} />
                    {count > 0 && <Chip size="small" label={count} color={item.badge === 'orders' ? 'warning' : item.badge === 'equipment' ? 'error' : 'primary'} sx={{ height: 20, fontSize: 11 }} />}
                  </ListItemButton>
                );
              })}
            </List>
          );
        })}
      </Box>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="caption" color="text.secondary" component="div">
          API 문서: <a href="/swagger-ui" target="_blank" rel="noreferrer">/swagger-ui</a>
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        color="inherit"
        sx={{ width: { md: `calc(100% - ${DRAWER}px)` }, ml: { md: `${DRAWER}px` }, borderBottom: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(8px)' }}
      >
        <Toolbar sx={{ gap: 1.5 }}>
          {!desktop && (
            <IconButton onClick={() => setMobileOpen(true)} edge="start" aria-label="메뉴 열기">
              <MenuRoundedIcon />
            </IconButton>
          )}
          <GlobalSearch />
          <Box sx={{ flex: 1 }} />
          {user && (
            <>
              <Chip size="small" label={ROLE[user.role].label} color={ROLE[user.role].color} variant="outlined" sx={{ display: { xs: 'none', sm: 'flex' } }} />
              <Tooltip title="계정">
                <IconButton onClick={(e) => setMenuEl(e.currentTarget)} aria-label="계정 메뉴">
                  <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 15, fontWeight: 800 }}>
                    {user.name.slice(0, 1)}
                  </Avatar>
                </IconButton>
              </Tooltip>
              <Menu anchorEl={menuEl} open={!!menuEl} onClose={() => setMenuEl(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
                <Box sx={{ px: 2, py: 1 }}>
                  <Typography fontWeight={800}>{user.name}</Typography>
                  <Typography variant="body2" color="text.secondary">@{user.username} · {ROLE[user.role].label}</Typography>
                </Box>
                <Divider />
                <MenuItem onClick={() => { setMenuEl(null); logout(); }}>
                  <ListItemIcon><LogoutRoundedIcon fontSize="small" /></ListItemIcon>
                  로그아웃
                </MenuItem>
              </Menu>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER }, flexShrink: { md: 0 } }}>
        {desktop ? (
          <Drawer variant="permanent" open sx={{ '& .MuiDrawer-paper': { width: DRAWER, boxSizing: 'border-box', borderRight: 1, borderColor: 'divider' } }}>
            {drawer}
          </Drawer>
        ) : (
          <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ '& .MuiDrawer-paper': { width: DRAWER } }}>
            {drawer}
          </Drawer>
        )}
      </Box>

      <Box component="main" sx={{ flex: 1, minWidth: 0, px: { xs: 2, md: 3.5 }, pb: 6 }}>
        <Toolbar />
        <Box sx={{ maxWidth: 1440, mx: 'auto', pt: 3 }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

/**
 * 상단 통합 검색: 시리얼이나 로트 번호 일부만 입력해도 추적 화면으로 바로 간다.
 * 현장에서 제품 뒷면 시리얼을 보고 바로 조회하는 상황을 가정했다.
 */
function GlobalSearch() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const { data: hits = [], isFetching } = useTraceSearch(input);

  const go = (hit: SearchHit | string | null) => {
    if (!hit) return;
    if (typeof hit === 'string') {
      const q = hit.trim().toUpperCase();
      if (!q) return;
      navigate(q.startsWith('L-') ? `/trace?lot=${encodeURIComponent(q)}` : `/trace?serial=${encodeURIComponent(q)}`);
    } else {
      navigate(hit.type === 'LOT' ? `/trace?lot=${encodeURIComponent(hit.key)}` : `/trace?serial=${encodeURIComponent(hit.key)}`);
    }
    setInput('');
  };

  return (
    <Autocomplete<SearchHit, false, false, true>
      freeSolo
      options={hits}
      loading={isFetching}
      filterOptions={(x) => x}
      getOptionLabel={(o) => (typeof o === 'string' ? o : o.key)}
      inputValue={input}
      onInputChange={(_, v, reason) => reason !== 'reset' && setInput(v)}
      onChange={(_, v) => go(v)}
      groupBy={(o) => (o.type === 'UNIT' ? '완제품 시리얼' : '부품 로트')}
      renderOption={(props, o) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return (
          <li key={key} {...rest}>
            <Box>
              <Typography className="mono" fontWeight={700} fontSize={14}>{o.key}</Typography>
              <Typography variant="caption" color="text.secondary">{o.label}</Typography>
            </Box>
          </li>
        );
      }}
      sx={{ width: { xs: '100%', sm: 380 } }}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder="시리얼 · 로트 번호로 추적 (예: KL65, L-SW-RED)"
          slotProps={{
            input: {
              ...params.InputProps,
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <Badge color="secondary" variant="dot" invisible={!input}>
                    <QrCode2RoundedIcon fontSize="small" color="action" />
                  </Badge>
                </InputAdornment>
              ),
            },
          }}
        />
      )}
    />
  );
}
