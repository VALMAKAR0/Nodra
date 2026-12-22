"use client";

import { busy as busyWith } from "@/store/busy";
import { useAppearance } from "@/lib/useAppearance";
import { Select as Pick } from "@/components/ui/Select";
import { SHEET_BGS, setSheetDefault, sheetDefault, type SheetStyle } from "@/lib/sheetStyle";
import { loadSnippets, saveSnippets, type Snippet } from "@/lib/snippets";
import { loadQuickTime, saveQuickTime } from "@/lib/quickNote";
import { comboLabel, comboOf, KEY_ACTIONS, keyOf, loadKeys, saveKeys } from "@/components/editor/textExtras";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Database, Download, Eye, EyeOff, FolderTree, Home, Info, Keyboard, Loader2, Palette, Plus, Sparkles, Trash2, Type, type LucideIcon } from "lucide-react";
import { features, versionLabel, versionOrder, type FeatureKey } from "@/lib/plannedFeatures";
import { roadmap } from "@/lib/roadmap";
import { useUi, type SettingsTab, type Theme } from "@/store/ui";
import { toast } from "@/lib/toast";
import { FONTS, LINES, SIZES, TYPO_DEFAULT, WIDTHS, loadTypo, saveTypo, type Typo } from "@/lib/typography";
import { db } from "@/lib/db";
import { CleanupPanel } from "@/components/dialogs/Cleanup";
import { ACCENTS, BACKDROPS, GLASSES, BRIGHTNESS, LOOK_DEFAULT, MOTIONS, RADII, THEMES, loadLook, saveLook, type Backdrop, type Glass, type Lift, type Look, type Motion, type Radius, type Mode } from "@/lib/appearance";
import { TRASH_KEY, requestPersistentStorage, seedDemo, trashDays } from "@/lib/actions";
import { tagStyle, useAllTags, useFolders, useTagColors, useWorkspaces } from "@/lib/hooks";
import { colorOf } from "@/lib/tags";
import { areaColor, isArea } from "@/lib/areas";
import { folderCmp } from "@/lib/order";
import { usePhoneView } from "@/lib/phoneView";
import { useBack } from "@/lib/back";
import { AiDemo, AppDemo, KeysDemo, OrderDemo, StartDemo, SyncDemo } from "@/components/dialogs/SettingsDemos";
import { START_LABELS, saveStartPrefs, useStartPrefs } from "@/lib/startPrefs";
import { ghostBtn, iconBtn, primaryBtn } from "@/components/ui/styles";
import { Dialog } from "@/components/ui/Dialog";
import { Planned } from "@/components/ui/Planned";
import { Logo } from "@/components/ui/Logo";
import { APP_VERSION } from "@/lib/version";
import { readTopExtra, setTopExtra, TOP_EXTRA } from "@/lib/insets";
import { useUpdate } from "@/lib/update";
import { ago, lastBackup, makeBackup, markBackup, readBackup, restoreBackup, summary, type BackupFile } from "@/lib/backup";
import { canShare, saveFile, shareFile } from "@/lib/saveFile";
import { API_MODELS, apiKey, LOCAL_MODELS, loadAi, PROVIDERS, saveAi, setApiKey, type AiSettings, type ApiModel, type LocalSize } from "@/lib/ai/settings";
import { gpuInfo, localCached, localDelete, localEngine, runApi, type GpuInfo } from "@/lib/ai/run";

const tabs: { id: SettingsTab; label: string; desc: string; icon: LucideIcon; color: string }[] = [
  { id: "erscheinung", label: "Erscheinung", desc: "Farben, Licht, Bewegung", icon: Palette, color: "#8466e8" },
  { id: "start", label: "Startseite", desc: "Was oben zuerst steht", icon: Home, color: "#4f7cff" },
  { id: "ordnung", label: "Ordnung", desc: "Bereiche und Tags", icon: FolderTree, color: "#c4861c" },
  { id: "editor", label: "Editor", desc: "Schrift und Blatt", icon: Type, color: "#139e8b" },
  { id: "tasten", label: "Tasten", desc: "Kürzel selbst belegen", icon: Keyboard, color: "#7c8799" },
  { id: "ki", label: "KI", desc: "Assistent und Modell", icon: Sparkles, color: "#b455c4" },
  { id: "daten", label: "Daten & Sync", desc: "Sicherung und Speicher", icon: Database, color: "#3f9e5a" },
  { id: "ueber", label: "Über", desc: "Version und Neues", icon: Info, color: "#d5574f" },
];

/** Umschalter mit gleitendem Daumen; attr setzt zusätzlich ein data-Attribut je Knopf (für Tests) */
function Seg<T extends string | number>({ value, options, onChange, label, attr }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string; attr?: string }) {
  const i = Math.max(0, options.findIndex(([k]) => k === value));
  return (
    <div className="seg" role="radiogroup" aria-label={label} style={{ "--n": options.length, "--i": i } as CSSProperties}>
      <span className="seg-thumb" aria-hidden="true" />
      {options.map(([k, t]) => (
        <button key={String(k)} type="button" role="radio" aria-checked={k === value} {...(attr ? { [attr]: String(k) } : {})} onClick={() => onChange(k)} className="seg-btn">
          {t}
        </button>
      ))}
    </div>
  );
}

function Head({ children }: { children: ReactNode }) {
  return <h4 className="s-head">{children}</h4>;
}

function Row({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="s-card flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
      <div className="min-w-0 flex-1 basis-44">
        <p className="text-sm font-medium">{title}</p>
        {desc && <p className="mt-0.5 text-xs text-muted">{desc}</p>}
      </div>
      <div className="max-w-full shrink-0">{children}</div>
    </div>
  );
}

function Select({ k, value }: { k: FeatureKey; value: string }) {
  return (
    <Planned k={k} className="flex h-9 min-w-32 items-center justify-between gap-2 rounded-md border border-line bg-bg px-3 text-sm">
      {value} <ChevronDown size={14} className="text-muted" />
    </Planned>
  );
}

function Switch({ k, on }: { k: FeatureKey; on?: boolean }) {
  return (
    <Planned k={k} className={"relative h-6 w-11 rounded-full transition-colors " + (on ? "bg-accent" : "bg-line")}>
      <span className={"absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all " + (on ? "left-[22px]" : "left-0.5")} />
    </Planned>
  );
}

function SpellRow() {
  const on = useUi((s) => s.spellcheck);
  const set = useUi((s) => s.setSpellcheck);
  return (
    <Row title="Rechtschreibprüfung" desc="Nutzt die Prüfung deines Browsers oder Tablets.">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Rechtschreibprüfung"
        onClick={() => set(!on)}
        className="s-switch"
      >
        <span className="s-knob" />
      </button>
    </Row>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className="s-switch"
    >
      <span className="s-knob" />
    </button>
  );
}

function TopGapRow() {
  const [v, setV] = useState(0);
  useEffect(() => setV(readTopExtra()), []);
  return (
    <Row title="Abstand oben" desc="Mehr Platz unter der Statusleiste des Tablets, falls sie etwas verdeckt.">
      <Seg
        label="Abstand oben"
        value={v}
        options={TOP_EXTRA.map((px) => [px, px === 0 ? "Auto" : `+${px}`] as [number, string])}
        onChange={(px) => {
          setTopExtra(px);
          setV(px);
        }}
      />
    </Row>
  );
}

function PaperRow() {
  const on = useUi((s) => s.paper);
  const set = useUi((s) => s.setPaper);
  return (
    <Row title="Textseite als weißes Blatt" desc="Die Seite wird wie Papier dargestellt: weiß mit schwarzer Schrift, auch im dunklen Design.">
      <Toggle on={on} label="Weißes Blatt" onClick={() => set(!on)} />
    </Row>
  );
}

function SheetRow() {
  const [d, setD] = useState(() => sheetDefault());
  const put = (n: SheetStyle) => {
    setD(n);
    setSheetDefault(n);
  };
  return (
    <Row title="Blattvorlage für Textseiten" desc="Standard für alle Seiten ohne eigene Wahl. Je Seite änderbar unter „Seite“ in der Leiste.">
      <div className="flex flex-wrap items-center gap-1.5" data-testid="sheet-default">
        <Seg label="Blattvorlage" attr="data-bg" value={d.bg} options={SHEET_BGS.map(([k, l]) => [k, l] as [typeof d.bg, string])} onChange={(k) => put({ ...d, bg: k })} />
        <Toggle on={d.paged} label="In Seiten" onClick={() => put({ ...d, paged: !d.paged })} />
        <span className="text-xs text-muted">In Seiten</span>
      </div>
    </Row>
  );
}

/** Tastenkürzel selbst belegen: Feld antippen, Taste drücken; Konflikte werden angezeigt */
function KeysTab() {
  const [map, setMap] = useState<Record<string, string>>(() => loadKeys());
  const [rec, setRec] = useState<string | null>(null);
  useEffect(() => {
    if (!rec) return;
    const k = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setRec(null);
      if (e.key === "Backspace" || e.key === "Delete") {
        const n = { ...map, [rec]: "" };
        setMap(n);
        saveKeys(n);
        return setRec(null);
      }
      const c = comboOf(e);
      if (!c) return;
      const n = { ...map, [rec]: c };
      setMap(n);
      saveKeys(n);
      setRec(null);
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [rec, map]);
  const used = new Map<string, string[]>();
  for (const a of KEY_ACTIONS) {
    const c = keyOf(a.id, map);
    if (c) used.set(c, [...(used.get(c) ?? []), a.id]);
  }
  return (
    <>
      <KeysDemo />
      <p className="mb-3 text-sm text-muted">Feld antippen und die neue Taste drücken (auch F1 bis F12). Entf löscht die Belegung, Esc bricht ab. Gilt beim Schreiben im Text.</p>
      <div className="flex flex-col gap-1" data-testid="keys">
        {KEY_ACTIONS.map((a) => {
          const c = keyOf(a.id, map);
          const clash = c && (used.get(c)?.length ?? 0) > 1;
          return (
            <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-surface2">
              <span className="text-sm text-text">{a.label}</span>
              <div className="flex items-center gap-1.5">
                {clash && <span className="text-xs text-danger">doppelt</span>}
                <button
                  type="button"
                  data-key={a.id}
                  onClick={() => setRec(rec === a.id ? null : a.id)}
                  className={"min-w-36 rounded-md border px-2.5 py-1.5 text-right font-mono text-xs " + (rec === a.id ? "border-accent bg-accent-soft text-accent" : clash ? "border-danger text-danger" : "border-line text-text")}
                >
                  {rec === a.id ? "Taste drücken …" : c ? comboLabel(c) : "—"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <button type="button" className="mt-3 rounded-md border border-line px-3 py-1.5 text-sm text-text hover:bg-surface2" onClick={() => { setMap({}); saveKeys({}); toast("Alle Tasten sind wieder wie am Anfang"); }}>
        Alle zurücksetzen
      </button>
    </>
  );
}

function Erscheinung() {
  const { mode, setMode } = useAppearance();
  const opts: [Mode, string][] = [
    ["light", "Hell"],
    ["grau", "Grau"],
    ["dark", "Dunkel"],
    ["system", "System"],
  ];
  return (
    <>
      <div className="s-preview">
        <AppDemo />
      </div>
      <Head>Design</Head>
      <Row title="Design" desc="Hell, Grau (dazwischen), Dunkel oder wie dein Gerät.">
        <Seg label="Design" value={mode} options={opts} onChange={setMode} />
      </Row>
      <LookRows />
    </>
  );
}

/** Was auf der Startseite steht: jeden Block einzeln an- oder abschalten */
function StartTab() {
  const p = useStartPrefs();
  return (
    <>
      <div className="s-preview">
        <StartDemo prefs={p} />
      </div>
      <Head>Blöcke</Head>
      {START_LABELS.map(([k, title, desc]) => (
        <Row key={k} title={title} desc={desc}>
          <Toggle on={p[k]} label={title} onClick={() => saveStartPrefs({ [k]: !p[k] })} />
        </Row>
      ))}
    </>
  );
}

/** Bereiche und Tags an einem Ort */
function OrderTab() {
  const setDialog = useUi((s) => s.setDialog);
  const tags = useAllTags();
  const colors = useTagColors();
  const areas = (useFolders() ?? []).filter(isArea).sort(folderCmp);
  return (
    <>
      <OrderDemo />
      <Head>Bereiche</Head>
      <div className="s-card space-y-3">
        <p className="text-xs text-muted">Ein Bereich bündelt Ordner, zum Beispiel alles für die Berufsschule. Ordner lassen sich in der Seitenleiste hineinziehen.</p>
        <div className="flex flex-wrap gap-2">
          {areas.map((a) => (
            <button key={a.id} type="button" onClick={() => setDialog("area", "edit:" + a.id)} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-surface2 px-3.5 text-sm">
              <span className="h-3 w-3 rounded" style={{ background: areaColor(a) }} />
              {a.name}
            </button>
          ))}
          <button type="button" data-testid="settings-area-new" onClick={() => setDialog("area", "new")} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-medium text-accent-contrast">
            <Plus size={15} /> Bereich
          </button>
        </div>
      </div>
      <Head>Tags</Head>
      <div className="s-card space-y-3" data-testid="settings-tags">
        <p className="text-xs text-muted">
          {tags.length ? `${tags.length === 1 ? "1 Tag" : tags.length + " Tags"}. Umbenennen, zusammenführen, färben und löschen.` : "Noch keine Tags. Schreibe #wort in eine Seite oder lege hier welche an."}
        </p>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.slice(0, 14).map((t) => (
              <span key={t.tag} className="rounded-full border border-transparent bg-surface2 px-2.5 py-1 text-xs" style={tagStyle(colorOf(colors, t.tag))}>
                #{t.tag}
              </span>
            ))}
            {tags.length > 14 && <span className="px-1 py-1 text-xs text-muted">+{tags.length - 14}</span>}
          </div>
        )}
        <button type="button" data-testid="settings-tags-open" className={ghostBtn} onClick={() => setDialog("tags")}>
          Tags verwalten
        </button>
      </div>
    </>
  );
}

function LookRows() {
  const [l, setL] = useState<Look>(LOOK_DEFAULT);
  useEffect(() => setL(loadLook()), []);
  const put = (n: Partial<Look>) => {
    const v = { ...l, ...n };
    setL(v);
    saveLook(v);
  };
  const ring = "flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 ring-offset-surface aria-checked:ring-2 aria-checked:ring-text [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10";
  const freeColor = `hsl(${Math.round(l.hue)} 90% 62%)`;
  const cur = THEMES.find(([k]) => k === l.theme) ?? THEMES[0]!;
  return (
    <>
      <Head>Farben</Head>
      <div className="s-card">
        <p className="text-sm font-medium">Farbwelt</p>
        <p className="mb-2.5 text-xs text-muted">Graphit und Kohle sind neutral, die anderen geben nur dem Akzent Farbe. Flächen bleiben abgestufte Grautöne, Dokumente im Dunkelmodus immer fast schwarz.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Farbwelt" data-testid="theme">
          {THEMES.map(([k, name, page, surf, ac, ac2]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={l.theme === k}
              data-theme-pick={k}
              onClick={() => put({ theme: k })}
              className="group flex items-center gap-2.5 rounded-xl border border-line p-2 text-left transition-[border-color,transform,box-shadow] hover:-translate-y-px hover:border-accent aria-checked:border-accent aria-checked:shadow-[0_0_0_1px_var(--accent)] [@media(pointer:coarse)]:p-2.5"
            >
              <span className="relative h-9 w-12 shrink-0 overflow-hidden rounded-md border border-white/10" style={{ background: page }} aria-hidden="true">
                <span className="absolute inset-x-1 bottom-1 top-3 rounded-[3px]" style={{ background: surf }} />
                <span className="absolute left-1.5 top-1 h-1.5 w-5 rounded-full" style={{ background: ac }} />
                <span className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full" style={{ background: ac2 }} />
              </span>
              <span className="min-w-0 text-sm leading-tight">{name}</span>
              {l.theme === k && <Check size={14} className="ml-auto shrink-0 text-accent" />}
            </button>
          ))}
        </div>
      </div>
      <Row title="Akzentfarbe" desc={`Standard ist der passende Akzent der Farbwelt ${cur[1]}. Eigene Farbe oder „Frei“ mit Regler überschreibt ihn.`}>
        <div className="flex max-w-[16rem] flex-wrap justify-end gap-1.5" role="radiogroup" aria-label="Akzentfarbe" data-testid="accent">
          <button
            type="button"
            role="radio"
            aria-checked={l.accent === "theme"}
            aria-label="Passend zur Farbwelt"
            title="Passend zur Farbwelt"
            data-accent-pick="theme"
            onClick={() => put({ accent: "theme" })}
            className={ring}
            style={{ background: `linear-gradient(135deg, ${cur[4]} 50%, ${cur[5]} 50%)` }}
          >
            {l.accent === "theme" && <Check size={14} className="text-black/70" />}
          </button>
          {ACCENTS.map(([k, label, c]) => (
            <button key={k} type="button" role="radio" aria-checked={l.accent === k} aria-label={label} title={label} data-accent-pick={k} onClick={() => put({ accent: k })} className={ring} style={{ background: c }}>
              {l.accent === k && <Check size={14} className="text-black/70" />}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={l.accent === "frei"}
            aria-label="Frei"
            title="Frei"
            data-accent-pick="frei"
            onClick={() => put({ accent: "frei" })}
            className={ring}
            style={{ background: l.accent === "frei" ? freeColor : "conic-gradient(from 0deg, #ff5f6d, #ffc371, #7cff8a, #4fd1ff, #8b7cff, #ff6ba8, #ff5f6d)" }}
          >
            {l.accent === "frei" && <Check size={14} className="text-black/70" />}
          </button>
        </div>
      </Row>
      {l.accent === "frei" && (
        <Row title="Farbton" desc="Ziehen, bis die Farbe passt. Die Gegenfarbe für Verknüpfungen folgt automatisch.">
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={Math.round(l.hue)}
            aria-label="Farbton"
            data-testid="hue"
            onChange={(e) => put({ hue: Number(e.target.value) })}
            className="h-2 w-44 cursor-pointer appearance-none rounded-full [@media(pointer:coarse)]:h-3"
            style={{ background: "linear-gradient(90deg, hsl(0 90% 62%), hsl(60 90% 62%), hsl(120 90% 62%), hsl(180 90% 62%), hsl(240 90% 62%), hsl(300 90% 62%), hsl(360 90% 62%))" }}
          />
        </Row>
      )}
      <Head>Oberfläche</Head>
      <TopGapRow />
      {l.lift !== "grau" && (
      <Row title="Helligkeit im Dunkelmodus" desc="Heller hebt Flächen und Linien an. Sonnenlicht ist für draußen gedacht: deutlich hellere Flächen, kräftige Linien und weiße Schrift, damit nichts verschwimmt. Im hellen Modus ohne Wirkung. Die Zeichnung bleibt, wie sie ist.">
        <Pick aria-label="Helligkeit im Dunkelmodus" value={l.lift} data-testid="lift" onChange={(e) => put({ lift: e.target.value as Lift })}>
          {BRIGHTNESS.map(([k, t]) => (
            <option key={k} value={k}>{t}</option>
          ))}
        </Pick>
      </Row>
      )}
      <Row title="Hintergrund" desc="Gilt für Startseite, Ordner und Suche. Ruhig ist flach, Leuchten legt ein sanftes Licht dahinter, Netz ein feines Knotennetz. Dokumente bleiben davon unberührt.">
        <Pick aria-label="Hintergrund" value={l.bg} data-testid="bg" onChange={(e) => put({ bg: e.target.value as Backdrop })}>
          {BACKDROPS.map(([k, t]) => (
            <option key={k} value={k}>{t}</option>
          ))}
        </Pick>
      </Row>
      <Row title="Glas" desc="Wie stark Seitenleiste, Kopfzeile, Menüs und Fenster den Hintergrund durchscheinen lassen. Aus ist am schonendsten für den Akku.">
        <Pick aria-label="Glas" value={l.glass} data-testid="glass" onChange={(e) => put({ glass: e.target.value as Glass })}>
          {GLASSES.map(([k, t]) => (
            <option key={k} value={k}>{t}</option>
          ))}
        </Pick>
      </Row>
      <Row title="Rundungen" desc="Ecken von Knöpfen, Karten und Fenstern.">
        <Pick aria-label="Rundungen" value={l.radius} data-testid="radius" onChange={(e) => put({ radius: e.target.value as Radius })}>
          {RADII.map(([k, t]) => (
            <option key={k} value={k}>{t}</option>
          ))}
        </Pick>
      </Row>
      <Row title="Gruppennamen in der Leiste" desc="Beschriftungen wie „Stil“ oder „Listen“ unter den Knöpfen. Aus spart Höhe.">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" data-testid="labels" checked={l.labels} onChange={(e) => put({ labels: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
          Anzeigen
        </label>
      </Row>
      <Head>Bewegung</Head>
      <Row title="Animationen" desc="Dezent blendet Seiten, Karten und Fenster weich ein. Lebendig staffelt die Einblendungen, lässt Leisten nachgeben, das Knotennetz langsam wandern und das Licht atmen, ohne Wippen. Das Zeichnen ist davon nicht betroffen.">
        <Pick aria-label="Animationen" value={l.motion} data-testid="motion" onChange={(e) => put({ motion: e.target.value as Motion })}>
          {MOTIONS.map(([k, t]) => (
            <option key={k} value={k}>{t}</option>
          ))}
        </Pick>
      </Row>
      <Head>Zurücksetzen</Head>
      <Row title="Aussehen zurücksetzen" desc="Zurück zu Graphit mit passendem Akzent, Knotennetz, mittlerem Glas und lebendigen Animationen.">
        <button type="button" data-testid="look-reset" className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface2" onClick={() => put({ ...LOOK_DEFAULT })}>
          Zurücksetzen
        </button>
      </Row>
    </>
  );
}

function TypoRow<T extends string | number>({ title, desc, value, options, onChange }: { title: string; desc?: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="s-card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {desc && <p className="mt-0.5 text-xs text-muted">{desc}</p>}
      </div>
      <div className="shrink-0 sm:w-80">
        <Seg value={value} options={options} onChange={onChange} label={title} />
      </div>
    </div>
  );
}

function TypographyRows() {
  const [t, setT] = useState<Typo>(() => loadTypo());
  const up = (p: Partial<Typo>) => {
    const n = { ...t, ...p };
    setT(n);
    saveTypo(n);
  };
  const same = (Object.keys(TYPO_DEFAULT) as (keyof Typo)[]).every((k) => t[k] === TYPO_DEFAULT[k]);
  return (
    <>
      <Head>Schrift und Text</Head>
      <div className="s-card" data-testid="typo-preview">
        <p className="mb-2 text-xs text-muted">Vorschau</p>
        <div className="nodra-prose" style={{ minHeight: 0, paddingBottom: 0 }}>
          <h3 style={{ marginTop: 0 }}>Werkstattnotizen</h3>
          <p>Die Tischplatte kommt auf 2,40 m, die Zargen bleiben bei 8 cm. Leim, Zwingen und Geduld – in dieser Reihenfolge.</p>
        </div>
      </div>
      <div className="s-card space-y-3" role="radiogroup" aria-label="Schriftart">
        <div>
          <p className="text-sm font-medium">Schriftart</p>
          <p className="mt-0.5 text-xs text-muted">Gilt für den Text im Editor.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {FONTS.map(([k, name, stack]) => (
            <button key={k} type="button" role="radio" aria-checked={t.font === k} onClick={() => up({ font: k })} className="rounded-xl border border-line px-2 py-2.5 text-center transition-colors aria-checked:border-accent aria-checked:bg-surface2 hover:bg-surface2">
              <span className="block text-2xl leading-none" style={{ fontFamily: stack }}>Aa</span>
              <span className="mt-1.5 block text-xs text-muted">{name}</span>
            </button>
          ))}
        </div>
      </div>
      <TypoRow title="Schriftgröße" desc="In Pixeln." value={t.size} options={SIZES} onChange={(v) => up({ size: v })} />
      <TypoRow title="Zeilenhöhe" value={t.line} options={LINES.map(([k, n]) => [k, n] as [typeof t.line, string])} onChange={(v) => up({ line: v })} />
      <TypoRow title="Textbreite" desc="Bei Seiten ohne Papieransicht." value={t.width} options={WIDTHS.map(([k, n]) => [k, n] as [typeof t.width, string])} onChange={(v) => up({ width: v })} />
      <div className="flex justify-end">
        <button type="button" disabled={same} onClick={() => up(TYPO_DEFAULT)} className={ghostBtn + " disabled:opacity-40"}>Zurücksetzen</button>
      </div>
      <Head>Schreiben</Head>
    </>
  );
}

/** Eigene Textbausteine: erscheinen im Slash-Menü unter „Bausteine“ */
function SnippetRows() {
  const [list, setList] = useState<Snippet[]>(() => loadSnippets());
  const set = (n: Snippet[]) => {
    setList(n);
    saveSnippets(n);
  };
  const up = (id: string, p: Partial<Snippet>) => set(list.map((s) => (s.id === id ? { ...s, ...p } : s)));
  return (
    <>
      <Head>Textbausteine</Head>
      <div className="s-card space-y-3" data-testid="snippets">
        <p className="text-xs text-muted">
          Eigene Bausteine erscheinen im Text nach „/“ unter „Bausteine“. Platzhalter: {"{datum}"}, {"{wochentag}"}, {"{uhrzeit}"}, {"{kw}"}.
        </p>
        {list.map((s, i) => (
          <div key={s.id} className="space-y-1.5 rounded-xl border border-line p-2.5" data-testid="snippet">
            <div className="flex items-center gap-2">
              <input aria-label={`Name des Bausteins ${i + 1}`} value={s.name} onChange={(e) => up(s.id, { name: e.target.value })} placeholder="Name, zum Beispiel Kontrolle" className="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface px-2.5 text-sm outline-none focus:border-accent [@media(pointer:coarse)]:h-11" />
              <button type="button" aria-label={`Baustein ${i + 1} löschen`} onClick={() => set(list.filter((x) => x.id !== s.id))} className={iconBtn}>
                <Trash2 size={16} />
              </button>
            </div>
            <textarea aria-label={`Text des Bausteins ${i + 1}`} value={s.text} onChange={(e) => up(s.id, { text: e.target.value })} rows={3} placeholder="Text, mehrere Zeilen sind möglich" className="w-full resize-y rounded-md border border-line bg-surface px-2.5 py-2 text-sm outline-none focus:border-accent" />
          </div>
        ))}
        <button type="button" data-testid="snippet-add" onClick={() => set([...list, { id: Math.random().toString(36).slice(2, 9), name: "", text: "" }])} className={ghostBtn}>
          <Plus size={15} /> Baustein hinzufügen
        </button>
      </div>
    </>
  );
}

function QuickRow() {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(loadQuickTime()), []);
  return (
    <Row title="Schnellnotiz mit Uhrzeit" desc="Die Schnellnotiz hängt eine neue Zeile an die Tagesnotiz an und beginnt sie mit der Uhrzeit.">
      <Toggle on={on} label="Schnellnotiz mit Uhrzeit" onClick={() => { setOn(!on); saveQuickTime(!on); }} />
    </Row>
  );
}

function EditorTab() {
  return (
    <>
      <TypographyRows />
      <SpellRow />
      <PaperRow />
      <SheetRow />
      <QuickRow />
      <Row title="Markdown-Kürzel" desc="Zum Beispiel # für Überschriften, ** für Fett."><span className="text-sm text-muted">Immer an</span></Row>
      <SnippetRows />
    </>
  );
}

function KiTab() {
  const [cfg, setCfg] = useState<AiSettings>(() => loadAi());
  const [key, setKey] = useState(() => apiKey());
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [gpu, setGpu] = useState<GpuInfo | null>(null);
  const [cached, setCached] = useState<boolean | null>(null);
  const [dl, setDl] = useState<string | null>(null);
  const up = (p: Partial<AiSettings>) => {
    const n = { ...cfg, ...p };
    setCfg(n);
    saveAi(n);
  };
  useEffect(() => {
    if (cfg.provider !== "lokal") return;
    void gpuInfo().then(setGpu);
    void localCached(cfg.local).then(setCached);
  }, [cfg.provider, cfg.local]);

  const test = async () => {
    setMsg(null);
    setApiKey(key);
    try {
      const r = await runApi({ system: "Antworte nur mit OK.", user: "Test", maxTokens: 5 }, cfg.model);
      setMsg({ ok: true, t: `Schlüssel funktioniert (Antwort: ${r.text.trim().slice(0, 20) || "leer"}).` });
    } catch (e) {
      setMsg({ ok: false, t: e instanceof Error ? e.message : "Test fehlgeschlagen." });
    }
  };
  const download = async () => {
    setDl("Startet …");
    try {
      await localEngine(cfg.local, (_p, t) => setDl(t));
      setDl(null);
      setCached(true);
      setMsg({ ok: true, t: "Modell ist bereit und läuft offline." });
    } catch (e) {
      setDl(null);
      setMsg({ ok: false, t: e instanceof Error ? e.message : "Download fehlgeschlagen." });
    }
  };

  return (
    <>
      <AiDemo />
      <div className="s-card space-y-2" role="radiogroup" aria-label="Weg der KI">
        <p className="text-sm font-medium">Welche KI</p>
        {PROVIDERS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={cfg.provider === p.id} data-provider={p.id} onClick={() => (up({ provider: p.id }), setMsg(null))} className={"block w-full rounded-lg border px-3 py-2.5 text-left " + (cfg.provider === p.id ? "border-accent bg-accent-soft" : "border-line hover:bg-surface2")}>
            <span className="block text-sm font-medium">{p.label}</span>
            <span className="text-xs text-muted">{p.hint}</span>
          </button>
        ))}
      </div>
      {cfg.provider === "bruecke" && (
        <p className="s-card text-xs leading-relaxed text-muted">
          Nodra schreibt die Anfrage fertig (mit Format für Lernkarten, Quiz usw.). Am Tablet öffnet „An die Claude-App schicken“ das Teilen-Menü, am PC wird sie kopiert und claude.ai geöffnet. Die Antwort kopierst du zurück, Nodra macht daraus Text, Lernkarten, Quiz, Tags oder eine Mindmap. Läuft über dein Abo, nichts wird extra berechnet.
        </p>
      )}
      {cfg.provider === "lokal" && (
        <>
          <div className="s-card space-y-1.5" role="radiogroup" aria-label="Modellgröße">
            <p className="text-sm font-medium">Modell</p>
            {(Object.keys(LOCAL_MODELS) as LocalSize[]).map((k) => (
              <label key={k} className="flex items-start gap-2.5 py-1 text-sm">
                <input type="radio" name="local" checked={cfg.local === k} onChange={() => up({ local: k })} className="mt-1 accent-[var(--accent)]" />
                <span>
                  {LOCAL_MODELS[k].label}, {LOCAL_MODELS[k].dl}
                  <span className="block text-xs text-muted">{LOCAL_MODELS[k].hint}</span>
                </span>
              </label>
            ))}
          </div>
          <Row title="Status" desc={gpu && !gpu.ok ? gpu.why : gpu ? `WebGPU vorhanden${gpu.f16 ? "" : " (ohne f16, etwas mehr Speicher)"}. ${cached ? "Modell ist auf dem Gerät." : "Modell noch nicht geladen."}` : "Prüft …"}>
            {cached ? (
              <button type="button" className={ghostBtn} onClick={() => void localDelete(cfg.local).then(() => (setCached(false), setMsg({ ok: true, t: "Modell vom Gerät gelöscht." })))}>
                Löschen
              </button>
            ) : (
              <button type="button" className={primaryBtn} disabled={!gpu?.ok || !!dl} onClick={() => void download()}>
                {dl ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Laden
              </button>
            )}
          </Row>
          {dl && <p className="pb-2 text-xs text-muted" role="status">{dl}</p>}
          <p className="py-2 text-xs text-muted">Der Download kommt einmalig von Hugging Face, danach läuft alles ohne Internet. Ehrlich: deutlich schwächer als Claude.</p>
        </>
      )}
      {cfg.provider === "api" && (
        <>
          <div className="s-card space-y-2">
            <p className="text-sm font-medium">API-Schlüssel</p>
            <div className="flex gap-2">
              <input
                type={show ? "text" : "password"}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                onBlur={() => setApiKey(key)}
                placeholder="sk-ant-…"
                aria-label="API-Schlüssel"
                data-testid="ai-key"
                autoComplete="off"
                spellCheck={false}
                className="h-9 min-w-0 flex-1 rounded-md border border-line bg-bg px-3 font-mono text-sm outline-none focus:border-accent"
              />
              <button type="button" className={ghostBtn + " !px-2.5"} aria-label={show ? "Verbergen" : "Zeigen"} onClick={() => setShow(!show)}>
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <p className="text-xs text-muted">Bleibt nur auf diesem Gerät, nicht in Sicherungen. Schlüssel und Guthaben gibt es auf console.anthropic.com (das Pro-Abo zählt dafür nicht).</p>
            <div className="flex gap-2">
              <button type="button" className={ghostBtn} disabled={!key.trim()} onClick={() => void test()}>Testen</button>
              {key && (
                <button type="button" className={ghostBtn} onClick={() => (setKey(""), setApiKey(""), setMsg({ ok: true, t: "Schlüssel entfernt." }))}>
                  Entfernen
                </button>
              )}
            </div>
          </div>
          <Row title="Modell">
            <Pick aria-label="Claude-Modell" value={cfg.model} onChange={(e) => up({ model: e.target.value as ApiModel })} className="h-9 rounded-md border border-line bg-bg px-2 text-sm">
              {API_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </Pick>
          </Row>
          <Row title="Kosten vorher zeigen" desc="Vor jeder Anfrage die ungefähren Kosten anzeigen und bestätigen.">
            <input type="checkbox" checked={cfg.askCost} onChange={(e) => up({ askCost: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" aria-label="Kosten vorher zeigen" />
          </Row>
        </>
      )}
      <Row title="Was geht an die KI" desc="Standard: nur der markierte Text. Ohne Markierung die ganze Seite.">
        <Pick aria-label="Was geht an die KI" value={cfg.scope} onChange={(e) => up({ scope: e.target.value as AiSettings["scope"] })} className="h-9 rounded-md border border-line bg-bg px-2 text-sm">
          <option value="auswahl">Markierung</option>
          <option value="seite">Ganze Seite</option>
        </Pick>
      </Row>
      {msg && (
        <p role="status" data-testid="ai-settings-msg" className={"mt-2 rounded-md px-3 py-2 text-sm " + (msg.ok ? "bg-accent-soft" : "bg-danger/10 text-danger")}>
          {msg.t}
        </p>
      )}
    </>
  );
}

function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

function DatenTab() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const counts = useLiveQuery(async () => ({ pages: (await db.pages.toArray()).filter((p) => !p.deleted_at).length, workspaces: await db.workspaces.count() }), []);
  const files = useLiveQuery(async () => {
    let size = 0;
    let count = 0;
    await db.attachments.toCollection().each((a) => {
      size += a.size + (a.original?.size ?? 0);
      count++;
    });
    return { size, count };
  }, []);
  const [cleaned, setCleaned] = useState<number | null>(null);
  const [showClean, setShowClean] = useState(false);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 }));
  }, []);

  const ask = async () => {
    const ok = await requestPersistentStorage();
    setPersisted(ok);
    // Der Browser entscheidet still: ohne Meldung sieht es aus, als wäre der Knopf kaputt
    toast(ok ? "Dauerhafter Speicher ist aktiv" : "Der Browser hat abgelehnt. Als App installiert klappt es meistens.");
  };

  return (
    <>
      <SyncDemo />
      <Row title="Speicherort" desc="Alles liegt in der Datenbank dieses Geräts und funktioniert ohne Internet.">
        <span className="text-sm text-muted">Dieses Gerät</span>
      </Row>
      <Row title="Dauerhafter Speicher" desc="Schützt deine Daten davor, dass der Browser sie bei Platzmangel löscht.">
        {persisted ? (
          <span className="text-sm text-muted">Aktiv</span>
        ) : (
          <button type="button" onClick={ask} className={ghostBtn + " !py-1.5 text-xs"} disabled={persisted === null}>
            Anfordern
          </button>
        )}
      </Row>
      <Row title="Belegt" desc={counts ? `${counts.pages} Seiten in ${counts.workspaces} Workspace${counts.workspaces === 1 ? "" : "s"}` : undefined}>
        <span className="text-sm text-muted">{usage ? formatBytes(usage.used) : "…"}</span>
      </Row>
      <Row
        title="Anhänge"
        desc={cleaned === null ? "Bilder und Dateien in deinen Seiten. Nicht mehr benutzte zeigt „Aufräumen“ vorher an." : cleaned === 0 ? "Nichts gelöscht." : `${cleaned} ungenutzte${cleaned === 1 ? "r" : ""} Anhang entfernt.`}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted">{files ? `${files.count} · ${formatBytes(files.size)}` : "…"}</span>
          <button type="button" className={ghostBtn + " !py-1.5 text-xs"} aria-expanded={showClean} onClick={() => setShowClean((v) => !v)}>
            Aufräumen
          </button>
        </div>
      </Row>
      {showClean && (
        <CleanupPanel
          onDone={(n) => {
            setCleaned(n);
            setShowClean(false);
          }}
        />
      )}
      <Row title="Papierkorb leeren" desc="Gelöschte Seiten und Ordner liegen erst im Papierkorb. Nach dieser Zeit werden sie endgültig gelöscht.">
        <TrashDays />
      </Row>
      <Row title="Automatisch speichern" desc="Änderungen werden sofort gesichert.">
        <span className="text-sm text-muted">Immer an</span>
      </Row>
      <BackupRows />
      <Row title="Konto und Sync" desc="Anmelden, Geräte abgleichen und dein Profil findest du jetzt im eigenen Profil.">
        <button type="button" data-testid="settings-profile" className={ghostBtn + " !py-1.5 text-xs"} onClick={() => useUi.getState().setDialog("profile")}>
          Profil öffnen
        </button>
      </Row>
    </>
  );
}

function TrashDays() {
  const [d, setD] = useState(30);
  useEffect(() => setD(trashDays()), []);
  return (
    <Pick
      aria-label="Papierkorb leeren nach"
      value={String(d)}
      data-testid="trash-days"
      onChange={(e) => {
        const v = Number(e.target.value);
        setD(v);
        try {
          localStorage.setItem(TRASH_KEY, String(v));
        } catch {}
      }}
    >
      <option value="7">Nach 7 Tagen</option>
      <option value="14">Nach 14 Tagen</option>
      <option value="30">Nach 30 Tagen</option>
      <option value="90">Nach 90 Tagen</option>
      <option value="0">Nie automatisch</option>
    </Pick>
  );
}

function StorageRow() {
  const [u, setU] = useState<{ used: number; quota: number } | null>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => e.usage !== undefined && e.quota !== undefined && setU({ used: e.usage, quota: e.quota }));
  }, []);
  if (!u) return null;
  const pct = Math.min(100, Math.max(1, Math.round((u.used / u.quota) * 100)));
  return (
    <div className="s-card" data-testid="storage-row">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">Speicher von Nodra</p>
        <p className="text-xs text-muted">{formatBytes(u.used)} von etwa {formatBytes(u.quota)}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-muted">Seiten, Anhänge und, falls geladen, das KI-Modell auf diesem Gerät. Unter „Anhänge aufräumen“ lässt sich Platz schaffen.</p>
    </div>
  );
}

function BackupRows() {
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ blob: Blob; name: string } | null>(null);
  const [incoming, setIncoming] = useState<BackupFile | null>(null);
  const [when, setWhen] = useState<number | null>(null);
  useEffect(() => setWhen(lastBackup()), []);
  const input = useRef<HTMLInputElement>(null);

  const save = async () => {
    setBusy(true);
    setErr(null);
    setMsg("Sicherung wird erstellt …");
    try {
      const b = await makeBackup();
      const r = await saveFile(b.blob, b.name);
      setLast({ blob: b.blob, name: b.name });
      markBackup();
      setWhen(Date.now());
      setMsg(`${b.pages} Seiten, ${b.attachments} Anhänge, ${b.versions} Verlaufsstände, ${formatBytes(b.blob.size)}. ${r?.where === "Teilen" ? "Zum Speichern geteilt." : `Gespeichert unter ${r?.where}: ${b.name}`}`);
    } catch (e) {
      setMsg(null);
      setErr(e instanceof Error ? e.message : "Sichern hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  };

  const pick = async (f: File) => {
    setErr(null);
    setMsg(null);
    try {
      setIncoming(await readBackup(f));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Die Datei ließ sich nicht lesen.");
    }
  };

  const restore = async (mode: "merge" | "replace") => {
    if (!incoming) return;
    setBusy(true);
    useUi.getState().setView("library");
    await new Promise((r) => setTimeout(r, 400));
    try {
      await busyWith("Sicherung wird eingespielt …", () => restoreBackup(incoming, mode));
      location.reload();
    } catch (e) {
      setBusy(false);
      setErr(e instanceof Error ? e.message : "Einspielen hat nicht geklappt.");
    }
  };

  const sum = incoming ? summary(incoming) : null;
  return (
    <>
      <Row title="Alle Daten sichern" desc={`Alle Workspaces, Seiten, Zeichnungen, Anhänge und der Seitenverlauf in einer Datei, zum Beispiel für den Umzug aufs andere Gerät. ${when ? `Letzte Sicherung: ${ago(when)}.` : "Noch keine Sicherung gemacht."}`}>
        <div className="flex gap-2">
          {last && canShare() && (
            <button type="button" className={ghostBtn + " !py-1.5 text-xs"} onClick={() => void shareFile(last.blob, last.name)}>
              Teilen
            </button>
          )}
          <button type="button" data-testid="backup-save" className={ghostBtn + " !py-1.5 text-xs"} disabled={busy} onClick={() => void save()}>
            Sichern
          </button>
        </div>
      </Row>
      <StorageRow />
      <Row title="Sicherung einspielen" desc="Eine .nodra-Datei von diesem oder einem anderen Gerät laden.">
        <button type="button" data-testid="backup-pick" className={ghostBtn + " !py-1.5 text-xs"} disabled={busy} onClick={() => input.current?.click()}>
          Datei wählen
        </button>
        <input
          ref={input}
          type="file"
          hidden
          data-testid="backup-file"
          accept=".nodra,application/gzip,application/json,application/octet-stream"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void pick(f);
          }}
        />
      </Row>
      {(msg || err) && <p className={"-mt-1 mb-3 text-sm " + (err ? "text-danger" : "text-muted")} data-testid="backup-msg">{err ?? msg}</p>}
      {sum && (
        <div className="mb-4 rounded-lg border border-accent bg-accent-soft/40 p-3.5 text-sm" data-testid="backup-confirm">
          <p>
            Sicherung vom <b>{sum.date}</b> (Nodra {sum.version}): {sum.workspaces} Workspace{sum.workspaces === 1 ? "" : "s"}, {sum.pages} Seiten, {sum.attachments} Anhänge{sum.versions ? `, ${sum.versions} Verlaufsstände` : ""}.
          </p>
          <p className="mt-2 text-xs text-muted">
            <b>Zusammenführen</b> behält alles hier und ergänzt die Sicherung. Bei gleichen Seiten werden beide Stände vereint, nichts geht verloren.{" "}
            <b>Ersetzen</b> löscht alles auf diesem Gerät und spielt nur die Sicherung ein.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={ghostBtn + " !py-1.5 text-xs"} onClick={() => setIncoming(null)} disabled={busy}>
              Abbrechen
            </button>
            <button type="button" data-testid="backup-replace" className={ghostBtn + " !py-1.5 text-xs hover:!text-danger"} onClick={() => void restore("replace")} disabled={busy}>
              Ersetzen
            </button>
            <button type="button" data-testid="backup-merge" className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-contrast" onClick={() => void restore("merge")} disabled={busy}>
              Zusammenführen
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function FeedbackRows() {
  const setDialog = useUi((s) => s.setDialog);
  return (
    <>
      <Row title="Rückmeldung geben" desc="Einen Fehler melden oder etwas vorschlagen, was Nodra besser machen könnte.">
        <button type="button" data-testid="open-feedback" className={ghostBtn + " !py-1.5 text-xs"} onClick={() => setDialog("feedback")}>
          Öffnen
        </button>
      </Row>
      <Row title="Was ist neu" desc="Die Neuerungen der letzten Versionen.">
        <button type="button" data-testid="open-whatsnew" className={ghostBtn + " !py-1.5 text-xs"} onClick={() => setDialog("whatsnew")}>
          Ansehen
        </button>
      </Row>
    </>
  );
}

function DemoRow() {
  const { active } = useWorkspaces();
  const setDialog = useUi((s) => s.setDialog);
  const openFolder = useUi((s) => s.openFolder);
  const [busy, setBusy] = useState(false);
  return (
    <div className="s-card flex items-center justify-between gap-3">
      <p className="min-w-0 text-sm">
        Beispielseiten
        <span className="block text-xs text-muted">Legt den Ordner „Willkommen“ mit Anleitung, Lernzettel und Beispiel-Zeichnung neu an.</span>
      </p>
      <button
        type="button"
        data-testid="demo-seed"
        className={ghostBtn + " !py-1.5 text-xs"}
        disabled={busy || !active}
        onClick={async () => {
          if (!active) return;
          setBusy(true);
          const r = await seedDemo(active.id);
          setDialog(null);
          openFolder(r.folder);
        }}
      >
        Anlegen
      </button>
    </div>
  );
}

function UpdateRow() {
  const u = useUpdate();
  const setDialog = useUi((s) => s.setDialog);
  return (
    <div className="s-card flex items-center justify-between gap-3">
      <p className="min-w-0 text-sm">
        {u.status === "checking"
          ? "Suche nach Updates …"
          : u.latest && u.newer
            ? `Version ${u.latest.version} ist verfügbar.`
            : u.status === "error"
              ? "Update-Server nicht erreichbar."
              : u.status === "off"
                ? "Updates sind noch nicht eingerichtet."
                : "Du hast die neueste Version."}
      </p>
      <div className="flex shrink-0 gap-2">
        {u.latest && u.newer ? (
          <button type="button" className={ghostBtn + " !py-1.5 text-xs"} onClick={() => setDialog("update")}>
            Ansehen
          </button>
        ) : (
          <button type="button" className={ghostBtn + " !py-1.5 text-xs"} disabled={u.status === "checking" || u.status === "off"} onClick={() => void u.check(true)}>
            Prüfen
          </button>
        )}
      </div>
    </div>
  );
}

function UeberTab() {
  const entries = Object.entries(features) as [FeatureKey, (typeof features)[FeatureKey]][];
  return (
    <>
      <div className="flex items-center gap-3 pb-4">
        <Logo size={44} />
        <div>
          <p className="font-semibold">Nodra</p>
          <p className="text-xs text-muted">Version {APP_VERSION}, alles lokal auf diesem Gerät gespeichert</p>
        </div>
      </div>
      <UpdateRow />
      <FeedbackRows />
      <DemoRow />
      <Head>Roadmap</Head>
      <p className="mb-3 text-xs text-muted">Was fertig ist, woran gerade gearbeitet wird und was als Nächstes kommt.</p>
      <div className="space-y-2" data-testid="roadmap">
        {roadmap.map((r) => (
          <details key={r.version} open={r.state === "jetzt"} className="s-card group !p-0">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm">
              <span className={"inline-flex h-2 w-2 shrink-0 rounded-full " + (r.state === "fertig" ? "bg-accent" : r.state === "jetzt" ? "animate-pulse bg-accent" : "bg-line")} aria-hidden="true" />
              <span className="font-mono text-xs text-muted">{r.version}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
              <span className="shrink-0 text-xs text-muted">{r.state === "fertig" ? "fertig" : r.state === "jetzt" ? "in Arbeit" : `${r.items.length} ${r.items.length === 1 ? "Punkt" : "Punkte"}`}</span>
            </summary>
            <ul className="space-y-2 border-t border-line px-4 py-3">
              {r.items.map((it) => (
                <li key={it.title} className="text-sm">
                  <span className="font-medium">{it.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">{it.text}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <Head>Noch Platzhalter in der App</Head>
      <div className="space-y-2">
        {versionOrder.map((v) => {
          const list = entries.filter(([, f]) => f.version === v);
          if (list.length === 0) return null;
          return (
            <div key={v} className="s-card">
              <p className="text-xs text-muted">{versionLabel(v)}</p>
              <ul className="mt-1 text-sm">
                {list.map(([key, f]) => (
                  <li key={key} className="py-0.5">{f.title}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function SettingsDialog() {
  const { setDialog, settingsTab, setSettingsTab } = useUi();
  const idx = Math.max(0, tabs.findIndex((t) => t.id === settingsTab));
  const cur = tabs[idx]!;
  const phone = usePhoneView();
  // am Handy erst die Liste, außer jemand hat gezielt einen Bereich geöffnet
  const [inside, setInside] = useState(() => useUi.getState().settingsJump);
  useEffect(() => () => useUi.setState({ settingsJump: false }), []);
  useBack(phone && inside, () => {
    setInside(false);
    return true;
  });
  const showList = !phone || !inside;
  const showPanel = !phone || inside;
  return (
    <Dialog title="Einstellungen" size="xl" flush tall onClose={() => setDialog(null)}>
      <div className="flex min-h-full flex-col sm:flex-row">
        {showList && (
          <nav className="shrink-0 sm:w-64" aria-label="Kategorien">
            <div role="tablist" aria-label="Kategorien" aria-orientation="vertical" className="relative flex flex-col gap-1 p-3 sm:sticky sm:top-0" style={{ "--i": idx } as CSSProperties}>
              <span className="s-indicator hidden sm:block" aria-hidden="true" />
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-label={t.label}
                    aria-selected={!phone && settingsTab === t.id}
                    onClick={() => {
                      setSettingsTab(t.id);
                      setInside(true);
                    }}
                    className="s-tab"
                  >
                    <span className="s-icon" style={{ background: t.color }}>
                      <Icon size={17} />
                    </span>
                    <span className="min-w-0 flex-1 text-left leading-tight">
                      <span className="block truncate">{t.label}</span>
                      <span className="block truncate text-xs font-normal text-muted">{t.desc}</span>
                    </span>
                    <ChevronRight size={17} className="shrink-0 text-muted sm:hidden" />
                  </button>
                );
              })}
            </div>
          </nav>
        )}
        {showPanel && (
          <div className={"min-w-0 flex-1 px-4 pb-6 pt-1 sm:px-6 sm:pt-3 " + (phone ? "nd-slide-in" : "")} role="tabpanel" aria-label={cur.label}>
            {phone && (
              <button type="button" data-testid="settings-back" onClick={() => setInside(false)} className="-ml-2 mb-2 inline-flex min-h-10 items-center gap-1 rounded-full px-2 text-sm text-muted">
                <ChevronLeft size={18} /> Alle Kategorien
              </button>
            )}
            <div key={settingsTab} className="s-panel">
              <header className="flex items-center gap-3">
                <span className="s-icon !h-12 !w-12 !rounded-2xl" style={{ background: cur.color }}>
                  <cur.icon size={23} />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-2xl font-semibold tracking-tight">{cur.label}</h3>
                  <p className="text-sm text-muted">{cur.desc}</p>
                </div>
              </header>
              {settingsTab === "erscheinung" && <Erscheinung />}
              {settingsTab === "start" && <StartTab />}
              {settingsTab === "ordnung" && <OrderTab />}
              {settingsTab === "editor" && <EditorTab />}
              {settingsTab === "tasten" && <KeysTab />}
              {settingsTab === "ki" && <KiTab />}
              {settingsTab === "daten" && <DatenTab />}
              {settingsTab === "ueber" && <UeberTab />}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
