export function FreehandArt() {
  return (
    <svg viewBox="0 0 640 280" className="block h-auto w-full" role="img" aria-label="Freihand-Skizze eines Regals">
      <defs>
        <pattern id="fh-dots" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="var(--muted)" opacity=".45" />
        </pattern>
      </defs>
      <rect width="640" height="280" fill="url(#fh-dots)" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M60 238 C58 190 62 120 60 52 C130 50 230 54 300 50 C302 120 298 190 300 238 C230 242 130 236 60 238" stroke="var(--ink)" strokeWidth="3.2" />
        <path d="M62 112 C130 110 230 114 298 110 M62 172 C130 174 230 170 298 172" stroke="var(--ink)" strokeWidth="3" />
        <path d="M64 88 C130 90 230 86 296 88" stroke="#f59e0b" strokeWidth="14" opacity=".4" />
        <path d="M330 52 C340 50 346 54 346 52 M330 238 C338 240 344 236 346 238 M338 54 L338 236" stroke="var(--accent)" strokeWidth="2.6" />
        <path d="M338 54 l-5 9 M338 54 l5 9 M338 236 l-5 -9 M338 236 l5 -9" stroke="var(--accent)" strokeWidth="2.6" />
        <path d="M358 130 c6 -10 12 10 18 0 s12 -10 16 2 M402 124 c4 12 6 12 12 0 M424 130 c6 -10 10 10 18 -2" stroke="var(--accent)" strokeWidth="2.8" />
        <ellipse cx="470" cy="150" rx="86" ry="44" stroke="#dc2626" strokeWidth="2.6" opacity=".8" />
        <path d="M396 160 C380 190 350 200 312 190" stroke="#dc2626" strokeWidth="2.4" opacity=".8" />
        <path d="M312 190 l10 -8 M312 190 l12 4" stroke="#dc2626" strokeWidth="2.4" opacity=".8" />
        <path d="M130 140 q10 -22 24 0 t24 0 M150 205 q8 -14 22 0 t20 0" stroke="var(--muted)" strokeWidth="2.2" opacity=".6" />
      </g>
    </svg>
  );
}

export function MindmapArt() {
  type Node = { x: number; y: number; t: string; link?: boolean };
  const left: Node[] = [
    { x: 40, y: 40, t: "Holzarten" },
    { x: 40, y: 200, t: "Beschläge" },
  ];
  const right: Node[] = [
    { x: 440, y: 40, t: "Verbindungen", link: true },
    { x: 440, y: 200, t: "Oberflächen" },
  ];
  return (
    <svg viewBox="0 0 640 260" className="block h-auto w-full" role="img" aria-label="Mindmap Möbelbau">
      <g fill="none" stroke="var(--muted)" strokeWidth="2" opacity=".7">
        <path d="M280 130 C240 130 220 60 180 60" />
        <path d="M280 130 C240 130 220 220 180 220" />
        <path d="M360 130 C400 130 420 60 440 60" />
        <path d="M360 130 C400 130 420 220 440 220" />
      </g>
      <rect x="260" y="100" width="120" height="60" rx="14" fill="var(--accent)" />
      <text x="320" y="136" textAnchor="middle" fontSize="16" fontWeight="600" fill="var(--accent-contrast)">Möbelbau</text>
      {[...left, ...right].map((n) => (
        <g key={n.t}>
          <rect
            x={n.x}
            y={n.y}
            width={n.t.length > 10 ? 170 : 140}
            height="40"
            rx="10"
            fill="var(--paper)"
            stroke={n.link ? "var(--accent)" : "var(--line)"}
            strokeWidth={n.link ? 2 : 1.5}
          />
          <text x={n.x + (n.t.length > 10 ? 85 : 70)} y={n.y + 25} textAnchor="middle" fontSize="14" fill={n.link ? "var(--accent)" : "var(--ink)"} textDecoration={n.link ? "underline" : undefined}>
            {n.link ? `[[${n.t}]]` : n.t}
          </text>
        </g>
      ))}
    </svg>
  );
}

function Arrow({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const horizontal = y1 === y2;
  const d = 7;
  return (
    <g stroke="var(--ink)" strokeWidth="1" fill="var(--ink)">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {horizontal ? (
        <>
          <path d={`M${x1} ${y1} l${d} -2.5 v5 z`} />
          <path d={`M${x2} ${y2} l${-d} -2.5 v5 z`} />
        </>
      ) : (
        <>
          <path d={`M${x1} ${y1} l-2.5 ${d} h5 z`} />
          <path d={`M${x2} ${y2} l-2.5 ${-d} h5 z`} />
        </>
      )}
    </g>
  );
}

export function DrawingArt() {
  const cell = { fontSize: 7, fill: "var(--muted)" } as const;
  return (
    <svg viewBox="0 0 842 595" className="block h-auto w-full" role="img" aria-label="Technische Zeichnung mit Ansicht, Schnitt und Schriftfeld">
      <defs>
        <pattern id="dr-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="var(--ink)" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="842" height="595" fill="var(--paper)" />
      <rect x="10" y="10" width="822" height="575" fill="none" stroke="var(--ink)" strokeWidth="0.8" />
      <rect x="30" y="20" width="792" height="555" fill="none" stroke="var(--ink)" strokeWidth="2" />

      <g fill="none" stroke="var(--ink)">
        <text x="110" y="95" fontSize="11" fill="var(--ink)" stroke="none">Vorderansicht</text>
        <rect x="110" y="120" width="220" height="90" strokeWidth="2.4" />
        <path d="M110 150 H330 M110 180 H330" strokeWidth="1.2" strokeDasharray="7 4" />
        <circle cx="220" cy="165" r="18" strokeWidth="2.4" />
        <path d="M220 105 V225 M95 165 H345" strokeWidth="0.8" strokeDasharray="14 3 2 3" />
        <path d="M290 100 V230" strokeWidth="1.4" strokeDasharray="14 3 2 3" />
        <text x="285" y="94" fontSize="12" fill="var(--ink)" stroke="none">A</text>
        <text x="285" y="246" fontSize="12" fill="var(--ink)" stroke="none">A</text>
      </g>
      <g stroke="var(--ink)" strokeWidth="1">
        <line x1="110" y1="214" x2="110" y2="262" />
        <line x1="330" y1="214" x2="330" y2="262" />
        <line x1="334" y1="120" x2="372" y2="120" />
        <line x1="334" y1="210" x2="372" y2="210" />
      </g>
      <Arrow x1={110} y1={256} x2={330} y2={256} />
      <text x="220" y="250" textAnchor="middle" fontSize="11" fill="var(--ink)">200</text>
      <Arrow x1={366} y1={120} x2={366} y2={210} />
      <text x="378" y="170" fontSize="11" fill="var(--ink)">90</text>

      <g fill="none" stroke="var(--ink)">
        <text x="470" y="95" fontSize="11" fill="var(--ink)" stroke="none">Schnitt A–A</text>
        <rect x="470" y="120" width="220" height="90" strokeWidth="2.4" fill="url(#dr-hatch)" />
        <path d="M470 120 H690 M470 210 H690" strokeWidth="2.4" />
        <rect x="570" y="120" width="36" height="90" fill="var(--paper)" strokeWidth="2.4" />
      </g>
      <g stroke="var(--ink)" strokeWidth="1">
        <line x1="470" y1="214" x2="470" y2="262" />
        <line x1="690" y1="214" x2="690" y2="262" />
      </g>
      <Arrow x1={470} y1={256} x2={690} y2={256} />
      <text x="580" y="250" textAnchor="middle" fontSize="11" fill="var(--ink)">200</text>

      <g fill="none" stroke="var(--ink)">
        <text x="110" y="330" fontSize="11" fill="var(--ink)" stroke="none">Draufsicht</text>
        <rect x="110" y="345" width="220" height="60" strokeWidth="2.4" />
        <path d="M110 365 H330 M110 385 H330" strokeWidth="1.2" strokeDasharray="7 4" />
      </g>
      <text x="110" y="440" fontSize="9" fill="var(--muted)">Alle Maße in mm. Holz: Buche, Leimholz 20 mm.</text>

      <g fill="none" stroke="var(--ink)" strokeWidth="1.2">
        <rect x="632" y="505" width="190" height="70" />
        <path d="M632 528 H822 M632 551 H822 M720 528 V575 M770 528 V551" />
      </g>
      <text x="640" y="521" fontSize="12" fontWeight="600" fill="var(--ink)">Zinkenverbindung</text>
      <text x="640" y="543" {...cell}>Maßstab</text>
      <text x="640" y="568" fontSize="10" fill="var(--ink)">1:10</text>
      <text x="728" y="543" {...cell}>Blatt</text>
      <text x="728" y="568" fontSize="10" fill="var(--ink)">A4</text>
      <text x="778" y="543" {...cell}>Datum</text>
      <text x="778" y="568" fontSize="10" fill="var(--ink)">08.12.26</text>
    </svg>
  );
}
