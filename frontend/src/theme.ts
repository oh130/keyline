import { createTheme } from '@mui/material/styles';
import type {} from '@mui/x-data-grid/themeAugmentation';

const FONT =
  '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

/** 키보드 공방 느낌: 짙은 파랑(본체) + 앰버(포인트 키캡) */
export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2F5BEA', dark: '#1E3FB8', light: '#E8EEFF' },
    secondary: { main: '#F59E0B', contrastText: '#1F1300' },
    success: { main: '#16A34A' },
    warning: { main: '#D97706' },
    error: { main: '#DC2626' },
    info: { main: '#0891B2' },
    background: { default: '#F4F6FB', paper: '#FFFFFF' },
    text: { primary: '#111827', secondary: '#5B6475' },
    divider: '#E5E8F0',
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: FONT,
    h4: { fontWeight: 800, letterSpacing: '-0.02em' },
    h5: { fontWeight: 800, letterSpacing: '-0.02em' },
    h6: { fontWeight: 700, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 700 },
    subtitle2: { fontWeight: 700 },
    button: { fontWeight: 700, textTransform: 'none' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        // keep-all: 한글이 단어 중간에서 줄바꿈되지 않게
        body: { WebkitFontSmoothing: 'antialiased', wordBreak: 'keep-all' },
        '.mono': { fontFamily: '"JetBrains Mono", Consolas, "D2Coding", monospace', letterSpacing: '-0.01em' },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' }, outlined: { borderColor: '#E5E8F0' } },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: 14 } },
    },
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiSelect: { defaultProps: { size: 'small' } },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 800 } } },
    MuiTableCell: { styleOverrides: { head: { fontWeight: 700, color: '#5B6475', backgroundColor: '#F8FAFD' } } },
    MuiDataGrid: {
      defaultProps: { density: 'compact', disableRowSelectionOnClick: true },
      styleOverrides: {
        root: { border: 'none', fontSize: 14, '--DataGrid-containerBackground': '#F8FAFD' },
        columnHeaderTitle: { fontWeight: 700, color: '#5B6475' },
        cell: { display: 'flex', alignItems: 'center' },
      },
    },
  },
});
