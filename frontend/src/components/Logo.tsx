/** 키캡 모양 로고 (favicon과 같은 그림) */
export default function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect x="4" y="10" width="56" height="44" rx="10" fill="#2F5BEA" />
      <rect x="12" y="18" width="10" height="10" rx="2.5" fill="#fff" />
      <rect x="27" y="18" width="10" height="10" rx="2.5" fill="#fff" />
      <rect x="42" y="18" width="10" height="10" rx="2.5" fill="#F59E0B" />
      <rect x="12" y="33" width="40" height="10" rx="2.5" fill="#fff" />
    </svg>
  );
}
