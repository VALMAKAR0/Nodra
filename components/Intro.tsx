"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Camera, Check, Mail, MoonStar, Sun, SunMedium } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { useBack } from "@/lib/back";
import { loadLook, saveLook } from "@/lib/appearance";
import { AVATAR_COLORS, saveProfile, setAvatarPhoto, useProfile } from "@/lib/profile";
import { DrawDemo, FreehandDemo, LookDemo, SyncDemo, WriteDemo } from "@/components/introDemos";
import { useUi } from "@/store/ui";

// Einleitung beim ersten Öffnen: Willkommen mit Namen, dann kleine Vorführungen zu Schreiben, Freihand, Zeichnen, Konto und Aussehen.
// Einmalig (localStorage „nodra-intro“). Erneut: Profil → Einführung ansehen, oder die Adresse mit ?intro öffnen.

const KEY = "nodra-intro";
const STEPS = 6;

/** Soll die Einleitung jetzt von selbst erscheinen? In automatischen Tests nur mit ?intro. */
export function introDue(): boolean {
  try {
    const forced = location.search.includes("intro");
    if (navigator.webdriver && !forced) return false;
    return forced || !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

/** Tageszeit für die Begrüßung */
const hello = () => {
  const h = new Date().getHours();
  return h < 5 ? "Hallo" : h < 11 ? "Guten Morgen" : h < 17 ? "Guten Tag" : h < 22 ? "Guten Abend" : "Hallo";
};

/** Das Nodra-Zeichen, das in der Begrüßung sanft atmet */
function Hello() {
  return (
    <div className="relative mx-auto mb-3 flex h-24 w-24 items-center justify-center">
      <span className="intro-ring absolute inset-0 rounded-[28px] border border-accent/40" />
      <span className="intro-ring absolute inset-0 rounded-[28px] border border-accent/30" style={{ animationDelay: "1.1s" }} />
      <img src="/icon-192.png" alt="" width={80} height={80} className="relative h-20 w-20 rounded-[24px] border border-line shadow-[var(--shadow)]" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
    </div>
  );
}

const Tip = ({ children }: { children: React.ReactNode }) => (
  <li className="flex items-start gap-2.5 text-left text-sm text-text/90">
    <Check size={15} className="mt-0.5 shrink-0 text-accent" />
    <span>{children}</span>
  </li>
);

export function Intro({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const profile = useProfile();
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const [lift, setLift] = useState(() => loadLook().lift);
  const photo = useRef<HTMLInputElement>(null);
  const who = profile.name.trim().split(/\s+/)[0] ?? "";
  const finish = (after?: () => void) => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    onClose();
    after?.();
  };
  useBack(true, () => {
    finish();
    return true;
  });
  const go = (d: number) => {
    setDir(d);
    setStep((s) => Math.max(0, Math.min(STEPS - 1, s + d)));
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" && !(e.target instanceof HTMLInputElement)) step < STEPS - 1 ? go(1) : finish();
      else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) step < STEPS - 1 ? go(1) : finish();
      else if (e.key === "ArrowLeft" && !(e.target instanceof HTMLInputElement)) go(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  const dark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const pickLook = (t: "light" | "dark" | "sun") => {
    if (t === "light") {
      setTheme("light");
      return;
    }
    setTheme("dark");
    const l = loadLook();
    saveLook({ ...l, lift: t === "sun" ? "sonne" : "normal" });
    setLift(t === "sun" ? "sonne" : "normal");
  };
  const look = !dark ? "light" : lift === "sonne" ? "sun" : "dark";
  const comma = who ? `, ${who}` : "";

  return (
    <div role="dialog" aria-modal="true" aria-label="Einführung" data-testid="intro" className="nodra-fade fixed inset-0 z-[120] flex flex-col bg-bg">
      <div className="pointer-events-none absolute inset-0 opacity-70" style={{ background: "radial-gradient(60% 45% at 50% 0%, var(--glow-1), transparent 70%), radial-gradient(50% 40% at 85% 100%, var(--glow-2), transparent 70%)" }} />
      <div className="relative flex items-center justify-between px-5 pt-[max(1rem,var(--sat))]">
        <span className="text-sm font-semibold tracking-tight">Nodra</span>
        <button type="button" data-testid="intro-skip" onClick={() => finish()} className="rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-surface2 hover:text-text">
          Überspringen
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-4">
        <div key={step} data-testid="intro-step" data-step={step} className="mx-auto w-full max-w-lg space-y-5 text-center" style={{ animation: `nodra-intro-in .42s cubic-bezier(.2,.7,.2,1) both`, ["--dx" as string]: `${dir * 28}px` }}>
          {step === 0 && (
            <>
              <Hello />
              <div className="space-y-2">
                <h1 className="text-3xl font-semibold tracking-tight" data-testid="intro-hello">
                  {hello()}
                  {comma}!
                </h1>
                <p className="mx-auto max-w-sm text-sm text-muted">
                  Schön, dass du da bist. Nodra ist dein Platz für Notizen, Freihand und technisches Zeichnen. Alles liegt zuerst auf deinem Gerät und läuft auch ohne Internet.
                </p>
              </div>
              <label className="mx-auto block max-w-xs text-left text-xs text-muted">
                Wie darf ich dich nennen?
                <input
                  data-testid="intro-name"
                  aria-label="Dein Name"
                  value={profile.name}
                  maxLength={40}
                  autoFocus
                  onChange={(e) => saveProfile({ name: e.target.value })}
                  placeholder="Dein Name"
                  className="mt-1 h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base text-text outline-none placeholder:text-muted/70 focus:border-accent"
                />
              </label>
              <p className="text-xs text-muted">Das bleibt auf deinem Gerät. Du kannst es jederzeit im Profil ändern.</p>
            </>
          )}
          {step === 1 && (
            <>
              <WriteDemo />
              <div className="space-y-2.5">
                <h1 className="text-2xl font-semibold tracking-tight">Schreib einfach los{comma}</h1>
                <ul className="space-y-2 text-left">
                  <Tip>Tippe <kbd className="rounded border border-line px-1 text-xs">/</kbd> am Zeilenanfang und wähle Überschriften, Listen, Tabellen, Bilder und mehr.</Tip>
                  <Tip>Mit <span className="font-mono text-xs">((Stand 2026))</span> wird ein Hinweis klein, grau und kursiv: eine <em>Side Note</em>, die nicht stört.</Tip>
                </ul>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <FreehandDemo />
              <div className="space-y-2.5">
                <h1 className="text-2xl font-semibold tracking-tight">Skizzen mit dem Stift</h1>
                <ul className="space-y-2 text-left">
                  <Tip>Freihand-Flächen öffnest du mit Doppeltipp im Vollbild: Stifte, Marker, Radierer, Formen und Text.</Tip>
                  <Tip>Bilder füllst du aus: Fotos von Blättern entzerren, mit Pfeilen und Textfeldern beschriften.</Tip>
                </ul>
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <DrawDemo />
              <div className="space-y-2.5">
                <h1 className="text-2xl font-semibold tracking-tight">Zeichnen wie in der Werkstatt</h1>
                <ul className="space-y-2 text-left">
                  <Tip>Der Zeichner arbeitet nach DIN, mit Maßstab, Fang, Bemaßung, Schraffur und Schriftfeld.</Tip>
                  <Tip>Aus der Zeichnung entstehen Stückliste und Zuschnitt. Nichts davon musst du doppelt pflegen.</Tip>
                </ul>
              </div>
            </>
          )}
          {step === 4 && (
            <>
              <SyncDemo />
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">Überall dabei{comma}</h1>
                <p className="mx-auto max-w-sm text-sm text-muted">Mit einem Konto liegen deine Notizen auf Tablet, Handy und Rechner. Verschlüsselt, ohne Passwort, offline wie gewohnt.</p>
                <div className="mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left">
                  <div className="relative shrink-0">
                    <Avatar name={profile.name} color={profile.color} src={profile.avatar} size={56} />
                    <button
                      type="button"
                      data-testid="intro-photo"
                      aria-label="Profilbild aus der Galerie wählen"
                      onClick={() => photo.current?.click()}
                      className="absolute -bottom-1 -right-1 inline-flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-text shadow-[var(--shadow)] hover:bg-surface2"
                    >
                      <Camera size={13} />
                    </button>
                    <input
                      ref={photo}
                      type="file"
                      accept="image/*"
                      hidden
                      data-testid="intro-photo-input"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void setAvatarPhoto(f).catch(() => {});
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{profile.name.trim() || "Dein Profil"}</p>
                    <p className="text-xs text-muted">Foto aus der Galerie oder eine Farbe</p>
                    <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Avatar-Farbe">
                      {AVATAR_COLORS.map((c) => (
                        <button key={c} type="button" role="radio" aria-checked={profile.color === c} aria-label={`Farbe ${c}`} onClick={() => saveProfile({ color: c })} className="h-5 w-5 rounded-full ring-offset-2 ring-offset-surface aria-checked:ring-2 aria-checked:ring-text" style={{ background: c }} />
                      ))}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="intro-login"
                  className={ghostBtn + " mx-auto"}
                  onClick={() => finish(() => setTimeout(() => useUi.getState().setDialog("profile"), 150))}
                >
                  <Mail size={15} /> Jetzt mit E-Mail anmelden
                </button>
              </div>
            </>
          )}
          {step === 5 && (
            <>
              <LookDemo />
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">Dein Aussehen</h1>
                <p className="mx-auto max-w-sm text-sm text-muted">Dunkel schont die Augen. Draußen hilft Sonnenlicht mit hellen Flächen und klaren Linien. Wähle, was dir gefällt.</p>
                <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Aussehen">
                  {([["light", "Hell", Sun], ["dark", "Dunkel", MoonStar], ["sun", "Sonnenlicht", SunMedium]] as const).map(([k, l, I]) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={look === k}
                      data-testid={`intro-look-${k}`}
                      onClick={() => pickLook(k)}
                      className={"flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-sm transition-colors " + (look === k ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface hover:bg-surface2")}
                    >
                      <I size={20} />
                      {l}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted">Farbwelten, Schrift und Tastenkürzel findest du später in den Einstellungen.</p>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="relative flex flex-col items-center gap-4 px-6 pb-[max(1.25rem,var(--sab))] pt-2">
        <div className="flex items-center gap-2" role="tablist" aria-label="Schritte">
          {Array.from({ length: STEPS }, (_, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === step} aria-label={`Schritt ${i + 1}`} onClick={() => (setDir(i > step ? 1 : -1), setStep(i))} className={"h-2 rounded-full transition-all duration-300 " + (i === step ? "w-6 bg-accent" : "w-2 bg-line hover:bg-muted")} />
          ))}
        </div>
        <div className="flex w-full max-w-lg items-center gap-2">
          <button type="button" data-testid="intro-back" className={ghostBtn + (step === 0 ? " invisible" : "")} onClick={() => go(-1)} disabled={step === 0}>
            Zurück
          </button>
          <span className="flex-1" />
          {step < STEPS - 1 ? (
            <button type="button" data-testid="intro-next" className={primaryBtn + " min-w-28"} onClick={() => go(1)}>
              Weiter <ArrowRight size={15} />
            </button>
          ) : (
            <button type="button" data-testid="intro-done" className={primaryBtn + " min-w-28"} onClick={() => finish()}>
              Los geht’s{who ? `, ${who}` : ""}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
