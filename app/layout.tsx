import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nodra",
  description: "Notizen, Freihand und technisches Zeichnen in einem Workspace.",
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Nodra", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0e1c",
  interactiveWidget: "resizes-content",
};

const SPLASH = `<div class="ns-bg"><i class="b1"></i><i class="b2"></i><i class="grid"></i></div><div class="ns-stage"><div class="ns-ring"></div><div class="ns-ring r2"></div><svg class="ns-logo" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="sbg" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset=".45" stop-color="#7c3aed"/><stop offset="1" stop-color="#4c1d95"/></linearGradient><radialGradient id="sgl" cx=".85" cy=".9" r=".75"><stop offset="0" stop-color="#ec4899" stop-opacity=".42"/><stop offset="1" stop-color="#ec4899" stop-opacity="0"/></radialGradient><radialGradient id="shl" cx=".22" cy=".12" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="sn" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ede9fe"/><stop offset="1" stop-color="#c4b5fd"/></radialGradient><radialGradient id="sa" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff1f8"/><stop offset=".6" stop-color="#f9a8d4"/><stop offset="1" stop-color="#ec4899"/></radialGradient><radialGradient id="sh"><stop offset="0" stop-color="#f472b6" stop-opacity=".7"/><stop offset="1" stop-color="#f472b6" stop-opacity="0"/></radialGradient><linearGradient id="sshine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="sclip"><rect width="100" height="100" rx="24"/></clipPath></defs><rect width="100" height="100" rx="24" fill="url(#sbg)"/><rect width="100" height="100" rx="24" fill="url(#sgl)"/><rect width="100" height="100" rx="24" fill="url(#shl)"/><rect x=".75" y=".75" width="98.5" height="98.5" rx="23.3" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/><g class="ns-facet"><path d="M29 67 L50 30 L50.7 54 Z" fill="#fff" opacity=".32"/><path d="M50 30 L72 62 L50.7 54 Z" fill="#fff" opacity=".17"/><path d="M72 62 L29 67 L50.7 54 Z" fill="#1e1036" opacity=".2"/></g><path class="ns-edge" pathLength="100" d="M29 67 L50 30 L72 62 Z" fill="none" stroke="#f5f3ff" stroke-width="4.2" stroke-linejoin="round"/><circle class="ns-halo" cx="50" cy="30" r="17" fill="url(#sh)"/><circle class="ns-node n1" cx="29" cy="67" r="9.5" fill="url(#sn)"/><circle class="ns-node n3" cx="72" cy="62" r="9.5" fill="url(#sn)"/><g class="ns-node n2"><circle cx="50" cy="30" r="9.5" fill="url(#sa)"/><circle cx="46.9" cy="26.8" r="2.4" fill="#fff" opacity=".85"/></g><g clip-path="url(#sclip)"><g transform="rotate(20 50 50)"><rect class="ns-shine" x="-60" y="-30" width="40" height="160" fill="url(#sshine)"/></g></g></svg></div><div class="ns-word"><span style="--i:0">N</span><span style="--i:1">o</span><span style="--i:2">d</span><span style="--i:3">r</span><span style="--i:4">a</span></div><div class="ns-tag">Notizen · Zeichnen · Wissen</div><div class="ns-bar"><span></span></div>`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body>
        <div id="nodra-splash" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPLASH }} />
        {children}
      </body>
    </html>
  );
}
