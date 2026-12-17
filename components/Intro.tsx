"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, Mail, MoonStar, NotebookPen, Palette, PencilRuler, PenLine, Sun, SunMedium, UserRound } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { useBack } from "@/lib/back";
import { loadLook, saveLook } from "@/lib/appearance";
import { AVATAR_COLORS, saveProfile, useProfile } from "@/lib/profile";
import { useUi } from "@/store/ui";

// Einleitung beim ersten Öffnen: Willkommen, Schreiben, Freihand und Zeichnen, Profil, Aussehen.
// Einmalig (localStorage „nodra-intro“). Erneut: Profil → Einführung ansehen, oder die Adresse mit ?intro öffnen.

const KEY = "nodra-intro";
const STEPS = 5;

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

function Tile({ icon: I }: { icon: typeof Sun }) {
  return (
    <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
      <span className="intro-ring absolute inset-0 rounded-[28px] border border-accent/40" />
      <span className="intro-ring absolute inset-0 rounded-[28px] border border-accent/30" style={{ animationDelay: "1.1s" }} />
      <span className="relative flex h-20 w-20 items-center justify-center rounded-[24px] border border-line bg-surface text-accent shadow-[var(--shadow)]">
        <I size={34} strokeWidth={1.6} />
      </span>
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
      else if (e.key === "ArrowRight" || (e.key === "Enter" && !(e.target instanceof HTMLInputElement))) step < STEPS - 1 ? go(1) : finish();
      else if (e.key === "ArrowLeft") go(-1);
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
        <div key={step} data-testid="intro-step" data-step={step} className="mx-auto w-full max-w-md space-y-6 text-center" style={{ animation: `nodra-intro-in .42s cubic-bezier(.2,.7,.2,1) both`, ["--dx" as string]: `${dir * 28}px` }}>
          {step === 0 && (
            <>
              <Tile icon={NotebookPen} />
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight">Willkommen bei Nodra</h1>
                <p className="text-sm text-muted">Notizen, Freihand und technisches Zeichnen in einer App. Alles liegt zuerst auf deinem Gerät und läuft auch ohne Internet.</p>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <Tile icon={PenLine} />
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">Schreiben</h1>
                <ul className="space-y-2.5">
                  <Tip>Tippe <kbd className="rounded border border-line px-1 text-xs">/</kbd> am Zeilenanfang und wähle Überschriften, Listen, Tabellen, Bilder und mehr.</Tip>
                  <Tip>Markierter Text öffnet ein Menü: Überschrift oder Text, Farben, Formel und <em>Side Note</em>.</Tip>
                  <Tip>Mit <span className="font-mono text-xs">((Stand 2026))</span> wird ein Hinweis klein, grau und kursiv, auch in Überschriften.</Tip>
                </ul>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <Tile icon={PencilRuler} />
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">Freihand und Zeichnen</h1>
                <ul className="space-y-2.5">
                  <Tip>Freihand-Flächen öffnest du mit Doppeltipp im Vollbild: Stifte, Marker, Radierer, Formen und Text.</Tip>
                  <Tip>Bilder füllst du aus, entzerrst Fotos von Blättern und beschriftest sie mit Pfeilen und Textfeldern.</Tip>
                  <Tip>Der Zeichner arbeitet nach DIN, mit Maßstab, Bemaßung und Stückliste.</Tip>
                </ul>
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <Tile icon={UserRound} />
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">Dein Profil</h1>
                <p className="text-sm text-muted">Wie sollen wir dich nennen? Das bleibt auf deinem Gerät.</p>
                <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left">
                  <Avatar name={profile.name} color={profile.color} size={48} />
                  <input
                    data-testid="intro-name"
                    aria-label="Dein Name"
                    value={profile.name}
                    maxLength={40}
                    onChange={(e) => saveProfile({ name: e.target.value })}
                    placeholder="Dein Name"
                    className="h-10 min-w-0 flex-1 rounded-md border border-line bg-bg px-3 text-sm outline-none focus:border-accent"
                  />
                </div>
                <div className="flex justify-center gap-2" role="radiogroup" aria-label="Avatar-Farbe">
                  {AVATAR_COLORS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={profile.color === c} aria-label={`Farbe ${c}`} onClick={() => saveProfile({ color: c })} className="h-7 w-7 rounded-full ring-offset-2 ring-offset-bg aria-checked:ring-2 aria-checked:ring-text" style={{ background: c }} />
                  ))}
                </div>
                <p className="text-xs text-muted">Mit einem Konto gleichst du Geräte ab, verschlüsselt und ohne Passwort. Das geht auch später im Profil.</p>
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
          {step === 4 && (
            <>
              <Tile icon={Palette} />
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">Dein Aussehen</h1>
                <p className="text-sm text-muted">Dunkel schont die Augen. Draußen hilft Sonnenlicht mit hellen Flächen und klaren Linien.</p>
                <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Aussehen">
                  {([["light", "Hell", Sun], ["dark", "Dunkel", MoonStar], ["sun", "Sonnenlicht", SunMedium]] as const).map(([k, l, I]) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={look === k}
                      data-testid={`intro-look-${k}`}
                      onClick={() => pickLook(k)}
                      className={"flex flex-col items-center gap-2 rounded-xl border px-2 py-3.5 text-sm transition-colors " + (look === k ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface hover:bg-surface2")}
                    >
                      <I size={22} />
                      {l}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted">Alles Weitere, Farbwelten, Schrift und Tastenkürzel, findest du in den Einstellungen.</p>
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
        <div className="flex w-full max-w-md items-center gap-2">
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
              Los geht’s
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
