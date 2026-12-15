import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);
dayjs.locale('ko');

export const fmtDateTime = (v?: string | null) => (v ? dayjs(v).format('YYYY.MM.DD HH:mm') : '-');
export const fmtDate = (v?: string | null) => (v ? dayjs(v).format('YYYY.MM.DD') : '-');
export const fmtShortDate = (v?: string | null) => (v ? dayjs(v).format('M/D') : '-');
export const fmtRelative = (v?: string | null) => (v ? dayjs(v).fromNow() : '-');
export const fmtNumber = (v?: number | null) => (v == null ? '-' : v.toLocaleString('ko-KR'));
export const fmtWon = (v?: number | null) => (v == null ? '-' : `${v.toLocaleString('ko-KR')}원`);
export const today = () => dayjs().format('YYYY-MM-DD');

/** 납기까지 남은 날: 음수면 지연 */
export function daysUntil(date?: string | null): number | null {
  if (!date) return null;
  return dayjs(date).startOf('day').diff(dayjs().startOf('day'), 'day');
}

export function dueLabel(date?: string | null): { text: string; color: 'error' | 'warning' | 'default' } | null {
  const d = daysUntil(date);
  if (d == null) return null;
  if (d < 0) return { text: `${-d}일 지연`, color: 'error' };
  if (d === 0) return { text: '오늘 납기', color: 'warning' };
  if (d <= 3) return { text: `D-${d}`, color: 'warning' };
  return { text: `D-${d}`, color: 'default' };
}
