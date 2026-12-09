import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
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
  themeColor: "#6d28d9",
  interactiveWidget: "resizes-content",
};

const SPLASH = `<svg class="ns-logo" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="sbg" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset=".45" stop-color="#7c3aed"/><stop offset="1" stop-color="#4c1d95"/></linearGradient><radialGradient id="shl" cx=".22" cy=".12" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="sn" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ede9fe"/><stop offset="1" stop-color="#c4b5fd"/></radialGradient><radialGradient id="sa" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff1f8"/><stop offset=".6" stop-color="#f9a8d4"/><stop offset="1" stop-color="#ec4899"/></radialGradient></defs><rect width="100" height="100" rx="24" fill="url(#sbg)"/><rect width="100" height="100" rx="24" fill="url(#shl)"/><g class="ns-facet"><path d="M29 67 L50 30 L50.7 54 Z" fill="#fff" opacity=".32"/><path d="M50 30 L72 62 L50.7 54 Z" fill="#fff" opacity=".17"/><path d="M72 62 L29 67 L50.7 54 Z" fill="#1e1036" opacity=".2"/></g><path class="ns-edge" pathLength="100" d="M29 67 L50 30 L72 62 Z" fill="none" stroke="#f5f3ff" stroke-width="4.2" stroke-linejoin="round"/><circle class="ns-node n1" cx="29" cy="67" r="9.5" fill="url(#sn)"/><circle class="ns-node n2" cx="50" cy="30" r="9.5" fill="url(#sa)"/><circle class="ns-node n3" cx="72" cy="62" r="9.5" fill="url(#sn)"/></svg><div class="ns-word">Nodra</div><div class="ns-bar"><span></span></div>`;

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
