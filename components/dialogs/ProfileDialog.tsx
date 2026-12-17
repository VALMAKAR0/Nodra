"use client";

import { useEffect, useState } from "react";
import { Archive, Cloud, CloudOff, FileText, Folder, HelpCircle, Laptop, Loader2, LockKeyhole, MessageSquare, ShieldCheck, Sparkles } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Avatar } from "@/components/ui/Avatar";
import { SyncCard } from "@/components/sync/SyncCard";
import { ghostBtn } from "@/components/ui/styles";
import { db } from "@/lib/db";
import { AVATAR_COLORS, saveProfile, useProfile } from "@/lib/profile";
import { useSync } from "@/lib/sync/engine";
import { useUi } from "@/store/ui";

/** Status des Cloud-Kontos als kleine Pille */
function State({ phase }: { phase: string }) {
  const map: Record<string, [string, string]> = {
    off: ["Nicht angemeldet", "text-muted"],
    login: ["Anmeldung nötig", "text-danger"],
    locked: ["Gesperrt", "text-danger"],
    syncing: ["Gleicht ab …", "text-accent"],
    idle: ["Synchron", "text-accent"],
    offline: ["Offline", "text-danger"],
    error: ["Problem", "text-danger"],
  };
  const [t, c] = map[phase] ?? map.off!;
  return (
    <span data-testid="profile-state" data-phase={phase} className={"inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/70 px-2.5 py-0.5 text-xs font-medium " + c}>
      {phase === "syncing" ? <Loader2 size={12} className="animate-spin" /> : phase === "off" ? <CloudOff size={12} /> : phase === "offline" || phase === "error" || phase === "locked" || phase === "login" ? <CloudOff size={12} /> : <Cloud size={12} />}
      {t}
    </span>
  );
}

const Stat = ({ icon: I, n, label }: { icon: typeof FileText; n: number | null; label: string }) => (
  <div className="rounded-xl border border-line bg-surface/60 px-3 py-2.5">
    <I size={15} className="text-muted" />
    <p className="mt-1.5 text-xl font-semibold tabular-nums">{n ?? "–"}</p>
    <p className="text-xs text-muted">{label}</p>
  </div>
);

const Perk = ({ icon: I, title, text }: { icon: typeof Cloud; title: string; text: string }) => (
  <li className="flex items-start gap-3">
    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
      <I size={16} />
    </span>
    <span className="min-w-0">
      <span className="block text-sm font-medium">{title}</span>
      <span className="block text-xs text-muted">{text}</span>
    </span>
  </li>
);

/** Eigenes Profil: Name und Avatar, Konto und Sync, Überblick über die eigenen Inhalte, Hilfe */
export function ProfileDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const profile = useProfile();
  const s = useSync();
  const signedIn = s.phase !== "off";
  const [counts, setCounts] = useState<{ pages: number; folders: number; files: number } | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [pages, folders, files] = await Promise.all([
        db.pages.filter((p) => !p.deleted_at).count(),
        db.folders.filter((f) => !f.deleted_at).count(),
        db.attachments.filter((a) => !a.deleted_at).count(),
      ]);
      if (alive) setCounts({ pages, folders, files });
    })();
    return () => {
      alive = false;
    };
  }, []);
  const close = () => setDialog(null);
  const go = (d: "whatsnew" | "feedback" | "settings") => setDialog(d);
  return (
    <Dialog title="Profil" size="lg" flush onClose={close}>
      <div data-testid="profile">
        <div className="relative overflow-hidden border-b border-line px-5 pb-5 pt-6" style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${profile.color} 22%, transparent), transparent 70%)` }}>
          <div className="flex items-center gap-4">
            <Avatar name={profile.name} email={s.email} color={profile.color} size={72} />
            <div className="min-w-0 flex-1">
              <input
                data-testid="profile-name"
                aria-label="Anzeigename"
                value={profile.name}
                maxLength={40}
                onChange={(e) => saveProfile({ name: e.target.value })}
                placeholder="Dein Name"
                className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-xl font-semibold outline-none transition-colors placeholder:text-muted/70 hover:border-line focus:border-accent focus:bg-bg/60"
              />
              <p className="mt-0.5 truncate px-1.5 text-sm text-muted" data-testid="profile-mail">
                {signedIn && s.email ? s.email : "Nur auf diesem Gerät, ohne Konto"}
              </p>
              <div className="mt-2 px-1.5">
                <State phase={s.phase} />
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 px-0.5" role="radiogroup" aria-label="Farbe des Avatars">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={profile.color === c}
                aria-label={`Farbe ${c}`}
                onClick={() => saveProfile({ color: c })}
                className="h-6 w-6 rounded-full ring-offset-2 ring-offset-surface transition-transform aria-checked:ring-2 aria-checked:ring-text [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8"
                style={{ background: c }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-5 px-5 py-5">
          <section aria-label="Überblick">
            <div className="grid grid-cols-3 gap-2.5">
              <Stat icon={FileText} n={counts?.pages ?? null} label="Seiten" />
              <Stat icon={Folder} n={counts?.folders ?? null} label="Ordner" />
              <Stat icon={Archive} n={counts?.files ?? null} label="Anhänge" />
            </div>
          </section>

          <section aria-label="Konto und Sync" className="space-y-3">
            <h3 className="text-sm font-semibold">Konto und Sync</h3>
            {!signedIn && (
              <ul className="space-y-3 rounded-xl border border-line bg-surface/60 p-4" data-testid="profile-perks">
                <Perk icon={Laptop} title="Auf allen Geräten" text="Tablet, Handy und Rechner zeigen dieselben Notizen." />
                <Perk icon={ShieldCheck} title="Ende-zu-Ende verschlüsselt" text="Alles wird auf dem Gerät verschlüsselt. Nur du kannst es lesen." />
                <Perk icon={LockKeyhole} title="Ohne Passwort anmelden" text="Du bekommst einen Code per E-Mail. Offline arbeitest du wie gewohnt weiter." />
              </ul>
            )}
            <SyncCard hideHead={!signedIn} />
          </section>

          <section aria-label="Hilfe" className="space-y-2">
            <h3 className="text-sm font-semibold">Hilfe und mehr</h3>
            <div className="flex flex-wrap gap-2">
              <button type="button" data-testid="profile-intro" className={ghostBtn} onClick={() => (setDialog(null), window.dispatchEvent(new Event("nodra-intro")))}>
                <HelpCircle size={15} /> Einführung ansehen
              </button>
              <button type="button" className={ghostBtn} onClick={() => go("whatsnew")}>
                <Sparkles size={15} /> Was ist neu
              </button>
              <button type="button" className={ghostBtn} onClick={() => go("feedback")}>
                <MessageSquare size={15} /> Rückmeldung geben
              </button>
              <button type="button" className={ghostBtn} onClick={() => go("settings")}>
                Einstellungen
              </button>
            </div>
          </section>
        </div>
      </div>
    </Dialog>
  );
}
