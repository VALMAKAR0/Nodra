"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, Lock } from "lucide-react";

// Kleine Vorführungen für die Einleitung. Jede läuft als Endlosschleife und wird aus einer Uhr (Millisekunden) berechnet,
// es sind keine Videodateien nötig. Bei „weniger Bewegung“ und in automatischen Tests steht das fertige Bild.

/** Läuft die Vorführung? Nicht bei „weniger Bewegung“ und nicht in automatischen Tests. */
function moving(): boolean {
  try {
    if (navigator.webdriver) return false;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Uhr von 0 bis `dur` Millisekunden, danach wieder von vorn (etwa 30 Bilder pro Sekunde) */
function useClock(dur: number): number {
  const [t, setT] = useState(() => dur * 0.9);
  useEffect(() => {
    if (!moving()) return;
    let raf = 0;
    let last = 0;
    const t0 = performance.now();
    const tick = (n: number) => {
      if (n - last > 32) {
        last = n;
        setT((n - t0) % dur);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dur]);
  return t;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Fortschritt 0..1 zwischen zwei Zeitpunkten */
const p = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (x: number) => 1 - Math.pow(1 - x, 3);
/** Text, der nach und nach getippt wird */
const typed = (s: string, t: number, a: number, b: number) => s.slice(0, Math.floor(p(t, a, b) * s.length));
const active = (t: number, a: number, b: number) => t >= a && t < b;

/** Fenster mit leiser Titelleiste um jede Vorführung */
function Frame({ title, children, label }: { title: string; children: ReactNode; label: string }) {
  return (
    <figure className="mx-auto w-full overflow-hidden text-left rounded-2xl border border-line bg-surface shadow-[var(--shadow)]" role="img" aria-label={label} data-testid="intro-demo">
      <div className="flex items-center gap-1.5 border-b border-line bg-surface2/60 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-line" />
        <span className="h-2 w-2 rounded-full bg-line" />
        <span className="h-2 w-2 rounded-full bg-line" />
        <span className="ml-2 truncate text-[11px] text-muted">{title}</span>
      </div>
      <div className="relative aspect-[16/10] w-full overflow-hidden">{children}</div>
    </figure>
  );
}

const Caret = ({ on }: { on: boolean }) => (on ? <span className="ml-px inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-accent align-baseline" /> : null);

/* ───────────── Schreiben ───────────── */

export const WRITE_MS = 12000;

export function WriteDemo() {
  const t = useClock(WRITE_MS);
  const out = 1 - p(t, WRITE_MS - 600, WRITE_MS);
  const items = ["Überschrift", "Aufzählung", "Tabelle", "Bild"];
  const hot = t < 3600 ? 0 : 1;
  const menu = active(t, 3000, 4500);
  const raw = typed("((Stand 2026))", t, 6900, 7900);
  const side = t > 8300;
  return (
    <Frame title="Leimliste" label="Vorschau: Tippen, Schrägstrich-Menü, Aufzählung und Side Note" >
      <div className="absolute inset-0 space-y-2.5 bg-bg px-5 py-4 text-[13px]" style={{ opacity: out }}>
        <h4 className="text-xl font-semibold tracking-tight">
          {typed("Leimliste", t, 300, 1200)}
          <Caret on={active(t, 200, 1300)} />
        </h4>
        <p className="text-muted" style={{ opacity: t > 1300 ? 1 : 0 }}>
          {typed("Welcher Leim für welchen Zweck?", t, 1400, 2600)}
          <Caret on={active(t, 1300, 2700)} />
        </p>
        <div className="relative h-5" style={{ opacity: t > 2800 && t < 4600 ? 1 : 0 }}>
          <span className="text-muted">
            /{typed("Aufz", t, 3700, 4300)}
            <Caret on={active(t, 2800, 4500)} />
          </span>
          {menu && (
            <div className="absolute left-0 top-6 z-10 w-44 rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow)]" style={{ animation: "nodra-intro-in .25s ease both", ["--dx" as string]: "0px" }}>
              {items.map((n, i) => (
                <div key={n} className={"flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs " + (i === hot ? "bg-accent-soft text-accent" : "")}>
                  <span className="h-4 w-4 rounded border border-line bg-bg" />
                  {n}
                </div>
              ))}
            </div>
          )}
        </div>
        <ul className="-mt-7 space-y-1 pl-1" style={{ opacity: t > 4600 ? 1 : 0 }}>
          <li className="flex gap-2">
            <span className="text-accent">●</span>
            <span>
              {typed("D3 für innen", t, 4700, 5500)}
              <Caret on={active(t, 4600, 5600)} />
            </span>
          </li>
          <li className="flex gap-2" style={{ opacity: t > 5700 ? 1 : 0 }}>
            <span className="text-accent">●</span>
            <span>
              {typed("D4 für außen", t, 5800, 6600)}
              <Caret on={active(t, 5700, 6700)} />
            </span>
          </li>
        </ul>
        <div className="flex items-center gap-2" style={{ opacity: t > 6800 ? 1 : 0 }}>
          {side ? (
            <span className="text-[10px] italic text-muted" style={{ animation: "nodra-intro-in .3s ease both", ["--dx" as string]: "0px" }}>
              Stand 2026
            </span>
          ) : (
            <span>
              {raw}
              <Caret on={active(t, 6800, 8300)} />
            </span>
          )}
          {side && t > 8700 && (
            <span className="rounded-full border border-accent/40 bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent" style={{ animation: "nodra-intro-in .35s ease both", ["--dx" as string]: "-10px" }}>
              ← Side Note: leise, grau, klein
            </span>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Freihand ───────────── */

export const FREE_MS = 11000;

function Stroke({ d, t, a, b, color, width, op = 1, cap = "round" }: { d: string; t: number; a: number; b: number; color: string; width: number; op?: number; cap?: "round" | "butt" }) {
  const k = ease(p(t, a, b));
  return <path d={d} pathLength={1} fill="none" stroke={color} strokeWidth={width} strokeLinecap={cap} strokeLinejoin="round" strokeDasharray="1 1" strokeDashoffset={1 - k} opacity={k > 0 ? op : 0} />;
}

export function FreehandDemo() {
  const t = useClock(FREE_MS);
  const out = 1 - p(t, FREE_MS - 600, FREE_MS);
  // Handschrift „Skizze“, Kreis, Pfeil
  const word = "M58 54 C 44 42, 22 56, 33 70 C 43 82, 64 78, 56 92 C 50 102, 28 100, 22 90 M78 44 L78 96 M102 66 L78 82 M86 78 L104 96 M116 66 L116 96 M116 53 L116 54 M128 68 L148 68 L128 96 L150 96 M160 68 L180 68 L160 96 L182 96 M192 82 L216 82 C 216 66, 194 64, 192 82 C 190 98, 210 100, 216 92";
  const loop = "M236 62 C 240 30, 130 22, 46 34 C 8 42, 6 90, 40 106 C 90 124, 214 118, 234 92 C 244 78, 238 58, 214 44";
  const arrow = "M286 156 C 270 142, 252 130, 232 120";
  const head = "M244 118 L 231 120 L 238 133";
  const mark = "M22 103 L 212 103";
  const tool = t >= 5600 && t < 7600 ? 1 : 0;
  const pen = useRef<SVGCircleElement>(null);
  const penPath = useRef<SVGPathElement>(null);
  // Stiftspitze folgt dem Strich, der gerade gezeichnet wird
  useLayoutEffect(() => {
    const c = pen.current;
    if (!c) return;
    const seg = t < 3000 ? [word, 400, 3000] : t < 5000 ? [loop, 3300, 4900] : t < 5800 ? [arrow, 5000, 5700] : t < 7600 ? [mark, 5900, 7400] : null;
    if (!seg || !penPath.current) {
      c.setAttribute("opacity", "0");
      return;
    }
    const [d, a, b] = seg as [string, number, number];
    penPath.current.setAttribute("d", d);
    const len = penPath.current.getTotalLength();
    const pt = penPath.current.getPointAtLength(len * ease(p(t, a, b)));
    c.setAttribute("cx", String(pt.x));
    c.setAttribute("cy", String(pt.y));
    c.setAttribute("opacity", "1");
  });
  return (
    <Frame title="Freihand-Seite" label="Vorschau: Mit Stift schreiben, einkreisen, Pfeil und Marker">
      <svg viewBox="0 0 320 200" className="absolute inset-0 h-full w-full" style={{ background: "var(--paper)", opacity: out }}>
        <g stroke="var(--ink)" opacity=".07" strokeWidth=".6">
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M0 ${24 + i * 20} H320`} />
          ))}
        </g>
        <Stroke d={mark} t={t} a={5900} b={7400} color="#fde047" width={16} op={0.55} cap="butt" />
        <Stroke d={word} t={t} a={400} b={3000} color="var(--ink)" width={3.2} />
        <Stroke d={loop} t={t} a={3300} b={4900} color="#2563eb" width={3.2} />
        <Stroke d={arrow} t={t} a={5000} b={5700} color="#dc2626" width={3} />
        <Stroke d={head} t={t} a={5600} b={5900} color="#dc2626" width={3} />
        <path ref={penPath} d="M0 0" fill="none" stroke="none" />
        <circle ref={pen} r="4.5" fill="var(--accent)" opacity="0" stroke="var(--paper)" strokeWidth="1.5" />
        {/* Werkzeugleiste */}
        <g transform="translate(112 170)">
          <rect x="0" y="0" width="96" height="22" rx="11" fill="var(--surface)" stroke="var(--line)" />
          {["Stift", "Marker", "Radierer"].map((n, i) => (
            <g key={n}>
              {tool === i && <rect x={4 + i * 30} y="3" width="28" height="16" rx="8" fill="var(--accent)" opacity=".18" />}
              <text x={18 + i * 30} y="14.5" textAnchor="middle" fontSize="6.5" fill={tool === i ? "var(--accent)" : "var(--muted)"}>
                {n}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </Frame>
  );
}

/* ───────────── Zeichnen ───────────── */

export const DRAW_MS = 13000;

function Ln({ x1, y1, x2, y2, t, a, b, w = 1.6, c = "var(--ink)", dash }: { x1: number; y1: number; x2: number; y2: number; t: number; a: number; b: number; w?: number; c?: string; dash?: string }) {
  const k = ease(p(t, a, b));
  if (k <= 0) return null;
  return <line x1={x1} y1={y1} x2={x1 + (x2 - x1) * k} y2={y1 + (y2 - y1) * k} stroke={c} strokeWidth={w} strokeLinecap="round" strokeDasharray={dash} />;
}

export function DrawDemo() {
  const t = useClock(DRAW_MS);
  const out = 1 - p(t, DRAW_MS - 600, DRAW_MS);
  const L = 70, R = 230, T = 34, B = 140; // Korpus, vorne
  const dimIn = p(t, 6800, 7600);
  const dim2 = p(t, 7600, 8400);
  const hatch = p(t, 9000, 10400);
  // Fangpunkt springt von Ecke zu Ecke, während gezeichnet wird
  const snap: [number, number] | null = t < 400 ? null : t < 1300 ? [L, B] : t < 2100 ? [R, B] : t < 2900 ? [R, T] : t < 3700 ? [L, T] : t < 4300 ? [L, T] : t < 6000 ? [(L + R) / 2, 88] : null;
  return (
    <Frame title="Zeichnung · A4 · 1:10 · DIN" label="Vorschau: Linien zeichnen, Maße setzen, schraffieren">
      <svg viewBox="0 0 320 200" className="absolute inset-0 h-full w-full" style={{ background: "var(--paper)", opacity: out }} fontFamily="ui-monospace, monospace">
        <g stroke="var(--ink)" opacity=".06" strokeWidth=".5">
          {Array.from({ length: 17 }, (_, i) => (
            <path key={"v" + i} d={`M${i * 20} 0 V200`} />
          ))}
          {Array.from({ length: 11 }, (_, i) => (
            <path key={"h" + i} d={`M0 ${i * 20} H320`} />
          ))}
        </g>
        {/* Korpus: vier Kanten, dann Boden und Einlegeboden */}
        <Ln x1={L} y1={B} x2={R} y2={B} t={t} a={500} b={1300} w={2.4} />
        <Ln x1={R} y1={B} x2={R} y2={T} t={t} a={1400} b={2200} w={2.4} />
        <Ln x1={R} y1={T} x2={L} y2={T} t={t} a={2300} b={3100} w={2.4} />
        <Ln x1={L} y1={T} x2={L} y2={B} t={t} a={3200} b={4000} w={2.4} />
        <Ln x1={L + 8} y1={B - 8} x2={R - 8} y2={B - 8} t={t} a={4300} b={5000} w={1.4} />
        <Ln x1={L + 8} y1={88} x2={R - 8} y2={88} t={t} a={5100} b={5800} w={1.4} />
        <Ln x1={L + 8} y1={B - 8} x2={L + 8} y2={T + 8} t={t} a={4300} b={5000} w={1.4} />
        <Ln x1={R - 8} y1={B - 8} x2={R - 8} y2={T + 8} t={t} a={4300} b={5000} w={1.4} />
        <Ln x1={L + 8} y1={T + 8} x2={R - 8} y2={T + 8} t={t} a={4300} b={5000} w={1.4} />
        {/* Mittellinie */}
        <Ln x1={(L + R) / 2} y1={T - 8} x2={(L + R) / 2} y2={B + 8} t={t} a={5800} b={6600} w={0.9} c="var(--ink)" dash="8 2 1.5 2" />
        {/* Maße */}
        <g opacity={dimIn} stroke="var(--accent)" strokeWidth="1" fill="var(--accent)">
          <path d={`M${L} ${B + 18} H${R}`} fill="none" />
          <path d={`M${L} ${B + 13} V${B + 23} M${R} ${B + 13} V${B + 23}`} fill="none" />
          <path d={`M${L} ${B + 18} l6 -2.4 v4.8 z M${R} ${B + 18} l-6 -2.4 v4.8 z`} stroke="none" />
          <text x={(L + R) / 2} y={B + 14} textAnchor="middle" fontSize="8" stroke="none">
            800
          </text>
        </g>
        <g opacity={dim2} stroke="var(--accent)" strokeWidth="1" fill="var(--accent)">
          <path d={`M${R + 18} ${T} V${B}`} fill="none" />
          <path d={`M${R + 13} ${T} H${R + 23} M${R + 13} ${B} H${R + 23}`} fill="none" />
          <path d={`M${R + 18} ${T} l-2.4 6 h4.8 z M${R + 18} ${B} l-2.4 -6 h4.8 z`} stroke="none" />
          <text x={R + 14} y={(T + B) / 2} textAnchor="middle" fontSize="8" stroke="none" transform={`rotate(-90 ${R + 14} ${(T + B) / 2})`}>
            1200
          </text>
        </g>
        {/* Schraffur im Schnitt (linker Seitenholm) */}
        <g stroke="var(--ink)" strokeWidth=".8" opacity={hatch > 0 ? 1 : 0}>
          {Array.from({ length: 9 }, (_, i) => {
            const y = T + 4 + i * 12 * hatch;
            return i * 12 <= 96 * hatch ? <path key={i} d={`M${L + 1} ${Math.min(B - 2, y + 6)} L${L + 7} ${Math.max(T + 2, y)}`} /> : null;
          })}
        </g>
        {/* Schriftfeld */}
        <g opacity={p(t, 10600, 11400)}>
          <rect x="196" y="164" width="114" height="28" fill="none" stroke="var(--ink)" strokeWidth="1.2" />
          <path d="M196 178 H310 M250 164 V192" stroke="var(--ink)" strokeWidth=".8" />
          <text x="200" y="174" fontSize="5.5" fill="var(--ink)">Regal</text>
          <text x="254" y="174" fontSize="5.5" fill="var(--ink)">M 1:10</text>
          <text x="200" y="187" fontSize="5.5" fill="var(--ink)">Stückliste</text>
          <text x="254" y="187" fontSize="5.5" fill="var(--ink)">Blatt 1</text>
        </g>
        {/* Fangpunkt */}
        {snap && (
          <g>
            <circle cx={snap[0]} cy={snap[1]} r="6" fill="none" stroke="#16a34a" strokeWidth="1.6" />
            <circle cx={snap[0]} cy={snap[1]} r="1.6" fill="#16a34a" />
          </g>
        )}
      </svg>
    </Frame>
  );
}

/* ───────────── Konto und Sync ───────────── */

export const SYNC_MS = 8000;

export function SyncDemo() {
  const t = useClock(SYNC_MS);
  const out = 1 - p(t, SYNC_MS - 500, SYNC_MS);
  const up = ease(p(t, 1400, 3000));
  const down = ease(p(t, 3600, 5200));
  const done = t > 5600;
  const dot = (k: number, from: [number, number], via: [number, number], to: [number, number]) => {
    // über die Wolke von A nach B
    const [x, y] = k < 0.5 ? [from[0] + (via[0] - from[0]) * (k * 2), from[1] + (via[1] - from[1]) * (k * 2)] : [via[0] + (to[0] - via[0]) * ((k - 0.5) * 2), via[1] + (to[1] - via[1]) * ((k - 0.5) * 2)];
    return { x, y };
  };
  const a = dot(up, [96, 118], [160, 44], [160, 44]);
  const b = dot(down, [160, 44], [160, 44], [250, 120]);
  return (
    <Frame title="Alle Geräte, ein Stand" label="Vorschau: Eine Notiz wandert verschlüsselt vom Tablet über die Cloud aufs Handy">
      <svg viewBox="0 0 320 200" className="absolute inset-0 h-full w-full bg-bg" style={{ opacity: out }}>
        {/* Wege */}
        <path d="M96 118 C 110 60, 130 48, 160 44 C 200 48, 232 70, 250 120" fill="none" stroke="var(--line)" strokeWidth="1.5" strokeDasharray="3 4" />
        {/* Wolke */}
        <g transform="translate(160 44)">
          <circle r="22" fill="var(--accent)" opacity=".1" />
          <circle r="22" fill="none" stroke="var(--accent)" strokeOpacity=".35" strokeWidth="1" style={{ transformBox: "fill-box", transformOrigin: "center", transform: `scale(${1 + 0.25 * Math.sin(t / 300) ** 2})` }} />
          <g transform="translate(-12 -12)">
            <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" fill="none" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
        {/* Tablet */}
        <g transform="translate(34 100)">
          <rect width="124" height="80" rx="8" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          <rect x="10" y="12" width="52" height="5" rx="2.5" fill="var(--muted)" opacity=".5" />
          <rect x="10" y="24" width="96" height="4" rx="2" fill="var(--line)" />
          <rect x="10" y="33" width="84" height="4" rx="2" fill="var(--line)" />
          <rect x="10" y="42" width="90" height="4" rx="2" fill="var(--line)" />
          <rect x="10" y="56" width="40" height="12" rx="6" fill="var(--accent)" opacity={0.15 + 0.5 * up * (1 - down)} />
        </g>
        {/* Handy */}
        <g transform="translate(228 92)">
          <rect width="52" height="96" rx="9" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          <rect x="8" y="14" width="26" height="4" rx="2" fill="var(--muted)" opacity=".5" />
          <rect x="8" y="26" width="36" height="3.5" rx="1.75" fill="var(--line)" opacity={down} />
          <rect x="8" y="34" width="30" height="3.5" rx="1.75" fill="var(--line)" opacity={down} />
          <rect x="8" y="42" width="34" height="3.5" rx="1.75" fill="var(--line)" opacity={down} />
          <rect x="8" y="52" width="26" height="10" rx="5" fill="var(--accent)" opacity={0.15 + 0.5 * down} />
        </g>
        {/* Paket */}
        {up > 0 && up < 1 && (
          <g transform={`translate(${a.x} ${a.y})`}>
            <rect x="-7" y="-5" width="14" height="10" rx="2.5" fill="var(--accent)" />
            <path d="M-2.2 -1.2 v-1.2 a2.2 2.2 0 0 1 4.4 0 v1.2" fill="none" stroke="var(--accent-contrast, #fff)" strokeWidth="1" />
            <rect x="-3" y="-1.4" width="6" height="4" rx="1" fill="var(--accent-contrast, #fff)" />
          </g>
        )}
        {down > 0 && down < 1 && (
          <g transform={`translate(${b.x} ${b.y})`}>
            <rect x="-7" y="-5" width="14" height="10" rx="2.5" fill="var(--accent)" />
            <rect x="-3" y="-1.4" width="6" height="4" rx="1" fill="var(--accent-contrast, #fff)" />
          </g>
        )}
        {done && (
          <g transform="translate(254 78)">
            <g style={{ animation: "nodra-intro-in .35s ease both", ["--dx" as string]: "0px" }}>
              <circle r="8" fill="#16a34a" />
              <path d="M-3.5 0 l2.5 2.5 l4.5 -5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        )}
      </svg>
      <div className="pointer-events-none absolute left-3 top-2 inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] text-muted">
        <Lock size={10} /> verschlüsselt
      </div>
      {done && (
        <div className="pointer-events-none absolute bottom-2 right-3 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent">
          <Check size={10} /> Auf dem Handy
        </div>
      )}
    </Frame>
  );
}

/* ───────────── Aussehen ───────────── */

export const LOOK_MS = 7800;

const LOOKS = [
  { n: "Hell", bg: "#f6f7f9", sf: "#ffffff", ln: "#dfe2e8", tx: "#1c1f26", mu: "#6b7280", ac: "#3b6fe0" },
  { n: "Dunkel", bg: "#15171c", sf: "#1d2027", ln: "#2c303a", tx: "#e8eaef", mu: "#8b93a3", ac: "#6f97ff" },
  { n: "Sonnenlicht", bg: "#0e1013", sf: "#23272f", ln: "#6c7586", tx: "#ffffff", mu: "#c3c9d6", ac: "#8fb0ff" },
] as const;

export function LookDemo() {
  const t = useClock(LOOK_MS);
  const i = Math.min(2, Math.floor(t / (LOOK_MS / 3)));
  const c = LOOKS[i]!;
  return (
    <Frame title="Aussehen" label="Vorschau: Hell, Dunkel und Sonnenlicht im Vergleich">
      <div className="absolute inset-0 flex gap-2.5 p-3.5 transition-colors duration-500" style={{ background: c.bg }}>
        <div className="flex w-1/4 flex-col gap-2 rounded-xl border p-2.5 transition-colors duration-500" style={{ background: c.sf, borderColor: c.ln }}>
          {[0, 1, 2, 3].map((k) => (
            <span key={k} className="h-2 rounded-full transition-colors duration-500" style={{ background: k === 1 ? c.ac : c.ln, width: `${70 - k * 8}%` }} />
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 rounded-xl border p-3 transition-colors duration-500" style={{ background: c.sf, borderColor: c.ln }}>
          <span className="text-sm font-semibold transition-colors duration-500" style={{ color: c.tx }}>
            Zuschnittliste
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <span key={k} className="h-6 rounded-md border transition-colors duration-500" style={{ borderColor: c.ln, background: k === 4 ? c.ac : "transparent", opacity: k === 4 ? 0.85 : 1 }} />
            ))}
          </div>
          <span className="text-[11px] transition-colors duration-500" style={{ color: c.mu }}>
            Linien und Rahmen bleiben auch in der Sonne sichtbar.
          </span>
        </div>
        <span className="absolute bottom-3 right-4 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-500" style={{ color: c.tx, borderColor: c.ln, background: c.bg }}>
          {c.n}
        </span>
      </div>
    </Frame>
  );
}
