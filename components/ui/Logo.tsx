"use client";

import { useId } from "react";

const INNER = `<defs><linearGradient id="ngbg" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset=".45" stop-color="#7c3aed"/><stop offset="1" stop-color="#4c1d95"/></linearGradient><radialGradient id="nghl" cx=".22" cy=".12" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" rx="24" fill="url(#ngbg)"/><rect width="100" height="100" rx="24" fill="url(#nghl)"/><defs><radialGradient id="ngn" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#ede9fe"/><stop offset="1" stop-color="#c4b5fd"/></radialGradient><radialGradient id="nga" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff1f8"/><stop offset=".6" stop-color="#f9a8d4"/><stop offset="1" stop-color="#ec4899"/></radialGradient><linearGradient id="nge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ddd6fe"/></linearGradient></defs><path d="M29 67 L50 30 L50.7 54 Z" fill="#fff" opacity=".32"/><path d="M50 30 L72 62 L50.7 54 Z" fill="#fff" opacity=".17"/><path d="M72 62 L29 67 L50.7 54 Z" fill="#1e1036" opacity=".2"/><path d="M29 67 L50 30 L72 62 Z" fill="none" stroke="url(#nge)" stroke-width="4.2" stroke-linejoin="round"/><g fill="#2e1065" opacity=".28"><circle cx="30" cy="69" r="9.5"/><circle cx="51" cy="32" r="9.5"/><circle cx="73" cy="64" r="9.5"/></g><circle cx="29" cy="67" r="9.5" fill="url(#ngn)"/><circle cx="72" cy="62" r="9.5" fill="url(#ngn)"/><circle cx="50" cy="30" r="9.5" fill="url(#nga)"/>`;

export function Logo({ size = 28 }: { size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: INNER.replace(/ng(bg|hl|n|a|e)\b/g, (_m, k: string) => `${id}${k}`) }} />;
}

export const LOGO_INNER = INNER;
