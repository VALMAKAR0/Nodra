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
  themeColor: "#09090a",
  interactiveWidget: "resizes-content",
};

const SPLASH = `<div class="ns-bg"><i class="b1"></i><i class="b2"></i><i class="grid"></i></div><div class="ns-stage"><div class="ns-ring"></div><div class="ns-ring r2"></div><svg class="ns-logo" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="sbg" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#34373f"/><stop offset=".5" stop-color="#17181c"/><stop offset="1" stop-color="#0a0a0c"/></linearGradient><radialGradient id="sgl" cx=".88" cy=".92" r=".7"><stop offset="0" stop-color="#ffb86b" stop-opacity=".12"/><stop offset="1" stop-color="#ffb86b" stop-opacity="0"/></radialGradient><radialGradient id="shl" cx=".2" cy=".1" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient><linearGradient id="se" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b4b9c6"/></linearGradient><radialGradient id="sn" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#e3e6ec"/><stop offset="1" stop-color="#9aa0ae"/></radialGradient><radialGradient id="sa" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff6e6"/><stop offset=".6" stop-color="#ffcf8a"/><stop offset="1" stop-color="#f2a640"/></radialGradient><radialGradient id="sh"><stop offset="0" stop-color="#ffc77a" stop-opacity=".5"/><stop offset="1" stop-color="#ffc77a" stop-opacity="0"/></radialGradient><linearGradient id="sshine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="sclip"><rect width="100" height="100" rx="24"/></clipPath></defs><rect width="100" height="100" rx="24" fill="url(#sbg)"/><rect width="100" height="100" rx="24" fill="url(#sgl)"/><rect width="100" height="100" rx="24" fill="url(#shl)"/><rect x=".75" y=".75" width="98.5" height="98.5" rx="23.3" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/><g transform="translate(50 50) scale(.9) translate(-50 -50)"><path d="M29 67 L50 30 L50.7 54 Z" fill="#fff" opacity=".2"/><path d="M50 30 L72 62 L50.7 54 Z" fill="#fff" opacity=".1"/><path d="M72 62 L29 67 L50.7 54 Z" fill="#000" opacity=".28"/><path d="M29 67 L50 30 L72 62 Z" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="4.4" stroke-linejoin="round" transform="translate(.8 1.6)"/><path class="ns-edge" pathLength="100" d="M29 67 L50 30 L72 62 Z" fill="none" stroke="url(#se)" stroke-width="4.2" stroke-linejoin="round"/><circle class="ns-halo" cx="50" cy="30" r="17" fill="url(#sh)"/><g fill="#000" opacity=".3"><circle cx="30" cy="69" r="9.5"/><circle cx="51" cy="32" r="9.5"/><circle cx="73" cy="64" r="9.5"/></g><circle class="ns-node n1" cx="29" cy="67" r="9.5" fill="url(#sn)"/><circle class="ns-node n2" cx="72" cy="62" r="9.5" fill="url(#sn)"/><g class="ns-node n3"><circle cx="50" cy="30" r="9.5" fill="url(#sa)"/><circle cx="46.9" cy="26.8" r="2.4" fill="#fff" opacity=".85"/></g></g><g clip-path="url(#sclip)"><g transform="rotate(20 50 50)"><rect class="ns-shine" x="-60" y="-30" width="40" height="160" fill="url(#sshine)"/></g></g></svg></div><div class="ns-word"><span style="--i:0">N</span><span style="--i:1">o</span><span style="--i:2">d</span><span style="--i:3">r</span><span style="--i:4">a</span></div><div class="ns-tag">Notizen · Zeichnen · Wissen</div><div class="ns-bar"><span></span></div>`;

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
