import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/source-serif-4";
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

const SPLASH = `<div class="ns-bg"><i class="b1"></i><i class="b2"></i><i class="b3"></i><i class="grid"></i></div><div class="ns-stage"><div class="ns-ring"></div><div class="ns-ring r2"></div><svg class="ns-logo" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="sbg" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#242839"/><stop offset="0.55" stop-color="#171a27"/><stop offset="1" stop-color="#12141e"/></linearGradient><radialGradient id="sgl" cx=".5" cy=".5" r=".48"><stop offset="0" stop-color="#8fa0ff" stop-opacity=".24"/><stop offset="1" stop-color="#8fa0ff" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" rx="24" fill="url(#sbg)"/><rect width="100" height="100" rx="24" fill="url(#sgl)"/><rect x=".75" y=".75" width="98.5" height="98.5" rx="23.3" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/><defs><linearGradient id="scf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset=".5" stop-color="#cfd8ff" stop-opacity=".10"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient><linearGradient id="scs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity=".34"/></linearGradient><radialGradient id="swm" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff7e8"/><stop offset=".55" stop-color="#ffcc85"/><stop offset="1" stop-color="#f0a040"/></radialGradient><radialGradient id="snd" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#e6e9f2"/><stop offset="1" stop-color="#a3a9ba"/></radialGradient><filter id="sf2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter><filter id="sf5" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="5.5"/></filter></defs><g transform="translate(50 50) scale(1.06) translate(-42.2 -47)"><g class="ns-card c1"><g transform="rotate(-15 37 45)"><rect x="18.0" y="22.0" width="38" height="50" rx="7" fill="#000" opacity=".42" filter="url(#sf2)"/><rect x="18.0" y="20.0" width="38" height="50" rx="7" fill="url(#scf)" opacity="0.5"/><rect x="18.0" y="20.0" width="38" height="50" rx="7" fill="none" stroke="url(#scs)" stroke-width=".9" opacity="0.45"/></g></g><g class="ns-card c2"><g transform="rotate(-7 44 48.5)"><rect x="25.0" y="25.5" width="38" height="50" rx="7" fill="#000" opacity=".42" filter="url(#sf2)"/><rect x="25.0" y="23.5" width="38" height="50" rx="7" fill="url(#scf)" opacity="0.78"/><rect x="25.0" y="23.5" width="38" height="50" rx="7" fill="none" stroke="url(#scs)" stroke-width=".9" opacity="0.72"/></g></g><g class="ns-card c3"><g transform="rotate(3 52 52)"><rect x="33.0" y="29.0" width="38" height="50" rx="7" fill="#000" opacity=".42" filter="url(#sf2)"/><rect x="33.0" y="27.0" width="38" height="50" rx="7" fill="url(#scf)" opacity="1"/><rect x="33.0" y="27.0" width="38" height="50" rx="7" fill="none" stroke="url(#scs)" stroke-width=".9" opacity="1"/><rect x="33.9" y="27.9" width="36.2" height="48.2" rx="6.2" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".5"/></g></g><g transform="rotate(3 52 52)"><line class="ns-edge" pathLength="100" x1="44.5" y1="40.5" x2="52.5" y2="50" stroke="#e4e9ff" stroke-width="1" stroke-opacity=".62" stroke-linecap="round"/><line class="ns-edge" pathLength="100" x1="60" y1="37.5" x2="52.5" y2="50" stroke="#e4e9ff" stroke-width="1" stroke-opacity=".62" stroke-linecap="round"/><line class="ns-edge" pathLength="100" x1="43.5" y1="61" x2="52.5" y2="50" stroke="#e4e9ff" stroke-width="1" stroke-opacity=".62" stroke-linecap="round"/><line class="ns-edge" pathLength="100" x1="61" y1="63" x2="52.5" y2="50" stroke="#e4e9ff" stroke-width="1" stroke-opacity=".62" stroke-linecap="round"/><line x1="44.5" y1="40.5" x2="60" y2="37.5" stroke="#e4e9ff" stroke-width=".7" stroke-opacity=".22"/><line x1="43.5" y1="61" x2="61" y2="63" stroke="#e4e9ff" stroke-width=".7" stroke-opacity=".22"/><circle class="ns-node n1" cx="44.5" cy="40.5" r="2.7" fill="url(#snd)"/><circle class="ns-node n2" cx="60" cy="37.5" r="2.7" fill="url(#snd)"/><circle class="ns-node n3" cx="43.5" cy="61" r="2.7" fill="url(#snd)"/><circle class="ns-node n4" cx="61" cy="63" r="2.7" fill="url(#snd)"/><circle class="ns-flash" cx="52.5" cy="50" r="5" fill="none" stroke="#ffd9a0" stroke-width="1.2"/><circle class="ns-halo" cx="52.5" cy="50" r="12" fill="#ffb15c" opacity=".5" filter="url(#sf5)"/><g class="ns-node n5"><circle cx="52.5" cy="50" r="5.6" fill="#ffb15c" opacity=".75" filter="url(#sf2)"/><circle cx="52.5" cy="50" r="4.3" fill="url(#swm)"/><ellipse cx="51.2" cy="48.4" rx="1.4" ry=".9" fill="#fff" opacity=".85"/></g></g></g><defs><linearGradient id="ssh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="scp"><rect width="100" height="100" rx="24"/></clipPath></defs><g clip-path="url(#scp)"><g transform="skewX(-18)"><rect class="ns-shine" x="-70" y="-10" width="34" height="120" fill="url(#ssh)"/></g></g></svg></div><div class="ns-word"><span style="--i:0">N</span><span style="--i:1">o</span><span style="--i:2">d</span><span style="--i:3">r</span><span style="--i:4">a</span></div><div class="ns-line"></div><div class="ns-tag">Notizen · Zeichnen · Wissen</div><div class="ns-bar"><span></span></div>`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: 'if(location.pathname.indexOf("/pane")===0)document.documentElement.classList.add("is-pane")' }} />
        <div id="nodra-splash" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPLASH }} />
        {children}
      </body>
    </html>
  );
}
