import type { ReactNode } from "react";
import type { FastKind } from "@/lib/draw/types";

// Kleine Symbole für die Verbinder-Leiste, im Stil der übrigen Werkzeug-Icons (24er Raster, 2er Strich)
const I = ({ size = 19, children }: { size?: number; children: ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const PATHS: Record<FastKind, ReactNode> = {
  duebel: (
    <>
      <rect x="4" y="9" width="16" height="6" rx="3" />
      <path d="M8 9l1 6M11 9l1 6M14 9l1 6" />
    </>
  ),
  schraube: (
    <>
      <path d="M4 8h5v8H4z" />
      <path d="M9 12h11" />
      <path d="M11 10l1 4M14 10l1 4M17 10l1 4" />
    </>
  ),
  nagel: (
    <>
      <path d="M5 8v8" />
      <path d="M5 12h13l2 0" />
      <path d="M18 11l2 1-2 1" />
    </>
  ),
  flach: <path d="M3 12c4-5 14-5 18 0-4 5-14 5-18 0z" />,
  domino: (
    <>
      <rect x="3" y="9" width="18" height="6" rx="3" />
      <path d="M12 9v6" />
    </>
  ),
  topf: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </>
  ),
  exzenter: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M8 10a4 4 0 0 1 8 0" />
      <path d="M12 12v4" />
    </>
  ),
  konfirmat: (
    <>
      <path d="M3 9h4v6H3z" />
      <path d="M7 12h3M10 10h10v4H10z" />
      <path d="M13 10v4M16 10v4" />
    </>
  ),
  muffe: (
    <>
      <rect x="6" y="7" width="12" height="10" rx="1" />
      <path d="M9 7v10M12 7v10M15 7v10" />
    </>
  ),
  boden: (
    <>
      <path d="M12 3v18" strokeDasharray="3 2" />
      <circle cx="12" cy="7" r="2" />
      <circle cx="12" cy="17" r="2" />
    </>
  ),
};

export function fastIcon(k: FastKind) {
  const Icon = ({ size }: { size?: number }) => <I size={size}>{PATHS[k]}</I>;
  Icon.displayName = "FastIcon_" + k;
  return Icon;
}
