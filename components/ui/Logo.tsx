export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="nodra-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a855f7" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="24" fill="url(#nodra-g)" />
      <path d="M30 66 L50 32 L72 62 Z" fill="none" stroke="#fff" strokeWidth="5" strokeLinejoin="round" opacity=".75" />
      <circle cx="30" cy="66" r="9" fill="#fff" />
      <circle cx="50" cy="32" r="9" fill="#fff" />
      <circle cx="72" cy="62" r="9" fill="#fff" />
    </svg>
  );
}
