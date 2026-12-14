import type { PageKind } from "@/lib/db";

export type ThumbKind = PageKind | "empty";

export function PageThumb({ kind, src }: { kind: ThumbKind; src?: string }) {
  if (src)
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--surface-2)] p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="max-h-full max-w-full rounded-sm bg-white shadow-sm" draggable={false} />
      </div>
    );
  return (
    <svg viewBox="0 0 200 120" className="h-full w-full" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="120" fill="var(--surface-2)" />
      {kind === "text" && (
        <g>
          <rect x="52" y="14" width="96" height="104" rx="4" fill="var(--paper)" stroke="var(--line)" />
          <rect x="62" y="26" width="48" height="6" rx="3" fill="var(--ink)" opacity=".75" />
          {[42, 52, 62, 72, 82].map((y, i) => (
            <rect key={y} x="62" y={y} width={i === 4 ? 40 : 76} height="4" rx="2" fill="var(--muted)" opacity=".4" />
          ))}
          <rect x="62" y="94" width="76" height="14" rx="3" fill="var(--accent-soft)" />
        </g>
      )}
      {kind === "freehand" && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="14" y="10" width="172" height="100" rx="6" fill="var(--paper)" stroke="var(--line)" />
          <path d="M34 90 L34 50 L110 50 L110 90 M34 50 L50 36 L126 36 L110 50" stroke="var(--accent)" strokeWidth="3" />
          <path d="M120 84 C130 60 150 60 160 80" stroke="var(--ink)" strokeWidth="2.5" opacity=".7" />
          <circle cx="150" cy="40" r="12" stroke="var(--muted)" strokeWidth="2.5" />
          <path d="M60 100 C80 96 100 104 130 98" stroke="var(--ink)" strokeWidth="2" opacity=".35" />
        </g>
      )}
      {kind === "drawing" && (
        <g fill="none">
          <rect x="22" y="10" width="156" height="100" rx="2" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="118" y="90" width="58" height="18" stroke="var(--ink)" strokeWidth="1" />
          <rect x="48" y="34" width="62" height="38" stroke="var(--ink)" strokeWidth="2.5" />
          <path d="M82 28 V78 M42 53 H116" stroke="var(--accent)" strokeWidth="1" strokeDasharray="6 2 1 2" />
          <path d="M48 84 H110 M48 80 V88 M110 80 V88" stroke="var(--muted)" strokeWidth="1" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path key={i} d={`M${120 + i * 9} 72 L${132 + i * 9} 34`} stroke="var(--muted)" strokeWidth="1" opacity=".6" />
          ))}
        </g>
      )}
      {kind === "mindmap" && (
        <g fill="none" stroke="var(--muted)" strokeWidth="1.8" strokeLinecap="round">
          <path d="M100 60 C80 40 60 34 44 30 M100 60 C80 80 60 88 44 92 M100 60 C120 40 140 34 156 30 M100 60 C120 80 140 88 156 92" />
          <circle cx="100" cy="60" r="14" fill="var(--accent)" stroke="none" />
          {[[44, 30], [44, 92], [156, 30], [156, 92]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="8" fill="var(--paper)" stroke="var(--accent)" />
          ))}
        </g>
      )}
      {kind === "report" && (
        <g>
          <rect x="44" y="14" width="112" height="104" rx="4" fill="var(--paper)" stroke="var(--line)" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <rect x="54" y={26 + i * 18} width="16" height="8" rx="2" fill={i < 3 ? "var(--accent)" : "var(--line)"} />
              <rect x="78" y={28 + i * 18} width={i === 1 ? 52 : 68} height="4" rx="2" fill="var(--muted)" opacity=".5" />
            </g>
          ))}
        </g>
      )}
      {kind === "empty" && (
        <g>
          <rect x="52" y="14" width="96" height="104" rx="4" fill="var(--paper)" stroke="var(--line)" strokeDasharray="4 4" />
        </g>
      )}
    </svg>
  );
}
