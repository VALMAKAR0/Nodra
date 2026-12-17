"use client";

import { useEffect, useState } from "react";
import { Check, Circle, Cloud, CloudOff, Copy, Download, KeyRound, Loader2, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { createKey, disable, enable, login, requestCode, syncNow, unlock, useSync, wipeCloud } from "@/lib/sync/engine";
import { getProfile } from "@/lib/sync/api";
import { syncUser } from "@/lib/sync/engine";

const input = "h-10 w-full rounded-md border border-line bg-bg px-3 text-sm outline-none focus:border-accent [@media(pointer:coarse)]:h-11";

const when = (t?: number) => {
  if (!t) return "noch nie";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return "gerade eben";
  if (s < 3600) return `vor ${Math.round(s / 60)} Min`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} Std`;
  return new Date(t).toLocaleDateString("de-DE");
};

type Step = "email" | "code" | "unlock" | "create" | "recovery";

const STEPS = ["E-Mail", "Code", "Passphrase", "Schlüssel"];
const stepNo = (s: Step) => (s === "email" ? 0 : s === "code" ? 1 : s === "recovery" ? 3 : 2);

/** Kleine Schrittanzeige oben im Einrichten */
function Stepper({ at }: { at: number }) {
  return (
    <ol className="flex items-center gap-1.5 text-[11px] text-muted" aria-label="Fortschritt der Einrichtung" data-testid="sync-steps">
      {STEPS.map((n, i) => (
        <li key={n} className="flex min-w-0 flex-1 flex-col gap-1" aria-current={i === at ? "step" : undefined}>
          <span className={"h-1 rounded-full transition-colors duration-300 " + (i < at ? "bg-accent" : i === at ? "bg-accent/60" : "bg-line")} />
          <span className={"truncate " + (i === at ? "font-medium text-fg" : "")}>{i + 1}. {n}</span>
        </li>
      ))}
    </ol>
  );
}

/** Balken mit Text; ohne bekannte Gesamtzahl läuft er unbestimmt */
function Progress({ label, done, total }: { label: string; done?: number; total?: number }) {
  const known = !!total && total > 0;
  const pct = known ? Math.min(100, Math.round(((done ?? 0) / total!) * 100)) : 0;
  return (
    <div className="space-y-1.5" role="status" aria-live="polite" data-testid="sync-progress">
      <div className="flex items-center justify-between gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> {label} …</span>
        <span className="tabular-nums">{known ? `${done ?? 0} von ${total}` : done ? `${done} geholt` : ""}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        {known ? (
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.max(pct, 4)}%` }} />
        ) : (
          <div className="h-full w-1/3 animate-pulse rounded-full bg-accent/70" />
        )}
      </div>
    </div>
  );
}

const Btn = ({ busy, text, busyText, icon }: { busy: boolean; text: string; busyText: string; icon?: React.ReactNode }) =>
  busy ? (
    <>
      <Loader2 size={15} className="animate-spin" /> {busyText}
    </>
  ) : (
    <>
      {icon} {text}
    </>
  );

function strength(p: string): { score: number; label: string } {
  let sc = 0;
  if (p.length >= 8) sc++;
  if (p.length >= 12) sc++;
  const kinds = [/[a-zäöüß]/, /[A-ZÄÖÜ]/, /\d/, /[^\wäöüßÄÖÜ]/].filter((r) => r.test(p)).length;
  if (kinds >= 2) sc++;
  if (kinds >= 3 && p.length >= 10) sc++;
  return { score: sc, label: ["zu kurz", "schwach", "okay", "gut", "stark"][p.length < 8 ? 0 : Math.max(1, sc)]! };
}

const Check1 = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <li className={"flex items-center gap-1.5 text-xs transition-colors " + (ok ? "text-accent" : "text-muted")}>
    {ok ? <Check size={13} /> : <Circle size={13} />} {children}
  </li>
);

/** Cloud-Sync einrichten und verwalten (Einstellungen → Daten & Sync) */
export function SyncCard({ hideHead = false }: { hideHead?: boolean } = {}) {
  const s = useSync();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [recovery, setRecovery] = useState("");
  const [saved, setSaved] = useState(false);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wait, setWait] = useState(0); // Sekunden bis „Code noch mal schicken“

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // Angemeldet, aber ohne Schlüssel (zum Beispiel neues Gerät): gleich zur richtigen Eingabe
  useEffect(() => {
    if (s.phase !== "locked" || step === "unlock" || step === "create" || step === "recovery") return;
    let alive = true;
    void getProfile(syncUser())
      .then((p) => alive && (setJoined(!!p), setStep(p ? "unlock" : "create")))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [s.phase, step]);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await f();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  };

  const head = (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <Cloud size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">Cloud-Sync</p>
        <p className="mt-0.5 text-xs text-muted">Deine Notizen auf allen Geräten. Alles wird auf dem Gerät verschlüsselt, nur du kannst es lesen. Lokal bleibt die Grundlage, es geht auch offline.</p>
      </div>
    </div>
  );
  const error = err && (
    <p role="alert" data-testid="sync-error" className="text-sm text-danger">
      {err}
    </p>
  );

  const active = s.phase === "idle" || s.phase === "syncing" || s.phase === "offline" || (s.phase === "error" && step !== "recovery");
  if (active && step !== "recovery") {
    const label = s.phase === "syncing" ? "Gleicht ab …" : s.phase === "offline" ? "Offline" : s.phase === "error" ? "Fehler" : "Synchron";
    return (
      <div className={(hideHead ? "" : "s-card ") + "space-y-3.5"} data-testid="sync-card" data-phase={s.phase}>
        {!hideHead && head}
        <div className="flex items-center gap-3.5 rounded-xl border border-line p-3.5" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--accent) 10%, transparent), transparent 70%)" }}>
          <span className={"inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full " + (s.phase === "offline" || s.phase === "error" ? "bg-danger/10 text-danger" : "bg-accent-soft text-accent")}>
            {s.phase === "syncing" ? <Loader2 size={20} className="animate-spin" /> : s.phase === "offline" || s.phase === "error" ? <CloudOff size={20} /> : <Check size={20} />}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold" data-testid="sync-status">
              {label}
            </p>
            <p className="truncate text-muted">{s.email}</p>
            <p className="text-xs text-muted">
              Zuletzt {when(s.last)}
              {s.pending > 0 ? ` · ${s.pending} offen` : ""}
            </p>
          </div>
        </div>
        {s.phase === "syncing" && <Progress label={s.step ?? "Gleicht ab"} done={s.done} total={s.total} />}
        {s.error && <p className="text-sm text-danger">{s.error}</p>}
        {error}
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="sync-now" className={ghostBtn} disabled={s.phase === "syncing"} onClick={() => void syncNow({ rescan: true })}>
            <RefreshCw size={15} /> Jetzt abgleichen
          </button>
          <button type="button" data-testid="sync-off" className={ghostBtn} onClick={() => void run(disable)}>
            Dieses Gerät abmelden
          </button>
        </div>
        <div className="border-t border-line pt-3">
          {!confirmWipe ? (
            <button type="button" className="text-xs text-muted underline-offset-2 hover:text-danger hover:underline" onClick={() => setConfirmWipe(true)}>
              Alles in der Cloud löschen …
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-sm">Löscht alle Daten und den Schlüssel in der Cloud. Auf deinen Geräten bleibt alles, es gleicht nur nichts mehr ab.</p>
              <div className="flex gap-2">
                <button type="button" data-testid="sync-wipe" className={ghostBtn + " !border-danger !text-danger"} onClick={() => void run(async () => { await wipeCloud(); setConfirmWipe(false); setStep("email"); })}>
                  Ja, in der Cloud löschen
                </button>
                <button type="button" className={ghostBtn} onClick={() => setConfirmWipe(false)}>
                  Abbrechen
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={(hideHead ? "" : "s-card ") + "space-y-3"} data-testid="sync-card" data-phase={s.phase} data-step={step}>
      {!hideHead && head}
      <Stepper at={stepNo(step)} />

      {step === "email" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await requestCode(email);
              setStep("code");
              setWait(30);
            });
          }}
        >
          <label className="block text-xs text-muted">
            E-Mail-Adresse
            <input type="email" required autoComplete="email" data-testid="sync-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="du@beispiel.de" className={input + " mt-1"} />
          </label>
          {error}
          <button type="submit" data-testid="sync-send" className={primaryBtn} disabled={busy || !email.includes("@")}>
            <Btn busy={busy} busyText="Schicke den Code …" text="Code per E-Mail schicken" icon={<Mail size={15} />} />
          </button>
          <p className="text-xs text-muted">Du brauchst kein Passwort. Wir schicken dir einen Code per E-Mail.</p>
        </form>
      )}

      {step === "code" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const r = await login(email, code);
              setJoined(r.hasProfile);
              setStep(r.hasProfile ? "unlock" : "create");
            });
          }}
        >
          <p className="text-sm">Wir haben einen Code an <strong>{email}</strong> geschickt. Er gilt kurz.</p>
          <div className="flex items-start gap-2.5 rounded-lg border border-line bg-bg px-3 py-2.5" data-testid="sync-spam-hint">
            <Mail size={16} className="mt-0.5 shrink-0 text-accent" />
            <p className="text-sm">
              <strong>Schau auch im Spam-Ordner nach.</strong> Die Mail kommt meist in ein bis zwei Minuten, beim ersten Mal landet sie oft dort.
            </p>
          </div>
          <input inputMode="numeric" autoComplete="one-time-code" required data-testid="sync-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code aus der E-Mail" className={input + " tracking-widest"} />
          {error}
          {busy && <Progress label="Prüfe den Code" />}
          <div className="flex flex-wrap gap-2">
            <button type="submit" data-testid="sync-verify" className={primaryBtn} disabled={busy || code.replace(/\s/g, "").length < 6}>
              <Btn busy={busy} busyText="Prüfe den Code …" text="Anmelden" />
            </button>
            <button
              type="button"
              className={ghostBtn}
              disabled={busy || wait > 0}
              data-testid="sync-resend"
              onClick={() => void run(async () => { await requestCode(email); setWait(30); })}
            >
              {wait > 0 ? `Noch mal schicken (${wait})` : "Code noch mal schicken"}
            </button>
            <button type="button" className={ghostBtn} onClick={() => { setStep("email"); setCode(""); setErr(null); }}>
              Andere Adresse
            </button>
          </div>
        </form>
      )}

      {step === "create" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (pass !== pass2) throw new Error("Die beiden Passphrasen sind nicht gleich.");
              setRecovery(await createKey(pass));
              setStep("recovery");
            });
          }}
        >
          <p className="text-sm">
            <ShieldCheck size={15} className="mr-1 inline text-accent" />
            Lege eine Passphrase fest. Sie verschlüsselt deine Daten, auch wir können sie nicht lesen. Auf jedem neuen Gerät brauchst du sie wieder.
          </p>
          <input type="password" autoComplete="new-password" required minLength={8} data-testid="sync-pass" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passphrase (mindestens 8 Zeichen)" className={input} />
          <input type="password" autoComplete="new-password" required minLength={8} data-testid="sync-pass2" value={pass2} onChange={(e) => setPass2(e.target.value)} placeholder="Passphrase wiederholen" className={input} />
          {(() => {
            const st = strength(pass);
            const long = pass.length >= 8;
            const same = pass2.length > 0 && pass === pass2;
            return (
              <div className="space-y-1.5" data-testid="sync-pass-check">
                <div className="flex items-center gap-2">
                  <div className="flex flex-1 gap-1" aria-hidden>
                    {[1, 2, 3, 4].map((n) => (
                      <span key={n} className={"h-1 flex-1 rounded-full transition-colors " + (pass && n <= (long ? Math.max(1, st.score) : 1) ? (long ? "bg-accent" : "bg-danger") : "bg-line")} />
                    ))}
                  </div>
                  <span className="w-12 text-right text-[11px] text-muted" data-testid="sync-strength">{pass ? st.label : ""}</span>
                </div>
                <ul className="space-y-0.5">
                  <Check1 ok={long}>Mindestens 8 Zeichen</Check1>
                  <Check1 ok={same}>{pass2 && !same ? "Die beiden Eingaben sind noch nicht gleich" : "Beide Eingaben sind gleich"}</Check1>
                </ul>
              </div>
            );
          })()}
          {error}
          {busy && <Progress label="Erzeuge den Schlüssel, das dauert einen Moment" />}
          <button type="submit" data-testid="sync-create" className={primaryBtn} disabled={busy || pass.length < 8 || pass !== pass2}>
            <Btn busy={busy} busyText="Verschlüssele …" text="Schlüssel anlegen" icon={<KeyRound size={15} />} />
          </button>
        </form>
      )}

      {step === "recovery" && (
        <div className="space-y-2" data-testid="sync-recovery">
          <p className="text-sm font-medium">Dein Wiederherstellungsschlüssel</p>
          <p className="text-sm text-muted">Wenn du die Passphrase vergisst, kommst du nur damit wieder an deine Daten in der Cloud. Er wird nur jetzt gezeigt. Schreib ihn auf oder speichere ihn an einem sicheren Ort.</p>
          <code data-testid="sync-recovery-key" className="block select-all rounded-lg bg-bg px-3 py-3 text-center text-base font-semibold tracking-wider">
            {recovery}
          </code>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={ghostBtn} onClick={() => void navigator.clipboard?.writeText(recovery)}>
              <Copy size={15} /> Kopieren
            </button>
            <button
              type="button"
              className={ghostBtn}
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([`Nodra Wiederherstellungsschlüssel\n\n${recovery}\n\nKonto: ${s.email ?? ""}\nBewahre diese Datei sicher auf. Wer sie hat und dein Konto kennt, kommt an deine Daten.\n`], { type: "text/plain" }));
                a.download = "nodra-wiederherstellungsschluessel.txt";
                a.click();
                URL.revokeObjectURL(a.href);
              }}
            >
              <Download size={15} /> Als Datei speichern
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" data-testid="sync-saved" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> Ich habe den Schlüssel sicher aufbewahrt
          </label>
          {error}
          {busy && <Progress label={s.phase === "syncing" ? s.step ?? "Gleicht ab" : "Richte den Sync ein"} done={s.done} total={s.total} />}
          <button
            type="button"
            data-testid="sync-start"
            className={primaryBtn}
            disabled={!saved || busy}
            onClick={() => void run(async () => {
              setRecovery("");
              await enable(false);
              setStep("email");
            })}
          >
            <Btn busy={busy} busyText="Starte …" text="Sync starten" />
          </button>
        </div>
      )}

      {step === "unlock" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await unlock(useRecovery ? recovery : pass, useRecovery);
              setPass("");
              setRecovery("");
              await enable(joined);
              setStep("email");
            });
          }}
        >
          <p className="text-sm">In deinem Konto liegen schon Daten. {useRecovery ? "Gib den Wiederherstellungsschlüssel ein." : "Gib deine Passphrase ein."}</p>
          {useRecovery ? (
            <input data-testid="sync-recovery-in" value={recovery} onChange={(e) => setRecovery(e.target.value)} placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" className={input + " uppercase tracking-wider"} />
          ) : (
            <input type="password" autoComplete="current-password" data-testid="sync-pass" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passphrase" className={input} />
          )}
          {error}
          {busy && <Progress label={s.phase === "syncing" ? s.step ?? "Gleicht ab" : "Prüfe die Passphrase"} done={s.done} total={s.total} />}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" data-testid="sync-unlock" className={primaryBtn} disabled={busy || !(useRecovery ? recovery : pass)}>
              <Btn busy={busy} busyText="Entsperre …" text="Entsperren" />
            </button>
            <button type="button" className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => { setUseRecovery(!useRecovery); setErr(null); }}>
              {useRecovery ? "Doch mit Passphrase" : "Passphrase vergessen?"}
            </button>
            <button type="button" className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => void run(disable).then(() => setStep("email"))}>
              Abmelden
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
