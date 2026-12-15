import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Alert, Snackbar } from '@mui/material';
import { errorMessage } from '../api/client';

type Severity = 'success' | 'error' | 'info' | 'warning';

interface NotifyApi {
  success: (msg: string) => void;
  error: (e: unknown) => void;
  info: (msg: string) => void;
}

const NotifyContext = createContext<NotifyApi | null>(null);

/** 화면 하단 토스트 알림. 성공/실패 피드백을 모든 화면에서 같은 방식으로 보여준다. */
export function NotifyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; msg: string; severity: Severity; key: number }>({
    open: false, msg: '', severity: 'info', key: 0,
  });
  const show = useCallback((msg: string, severity: Severity) => {
    setState((s) => ({ open: true, msg, severity, key: s.key + 1 }));
  }, []);
  const api: NotifyApi = {
    success: (m) => show(m, 'success'),
    error: (e) => show(errorMessage(e), 'error'),
    info: (m) => show(m, 'info'),
  };
  return (
    <NotifyContext.Provider value={api}>
      {children}
      <Snackbar
        key={state.key}
        open={state.open}
        autoHideDuration={state.severity === 'error' ? 6000 : 3000}
        onClose={(_, reason) => reason !== 'clickaway' && setState((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          variant="filled"
          severity={state.severity}
          onClose={() => setState((s) => ({ ...s, open: false }))}
          sx={{ minWidth: 320, fontWeight: 600 }}
        >
          {state.msg}
        </Alert>
      </Snackbar>
    </NotifyContext.Provider>
  );
}

export function useNotify() {
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error('NotifyProvider 밖에서 useNotify를 쓸 수 없습니다.');
  return ctx;
}
