"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, Camera, Cloud, CloudOff, FileText, Folder, HelpCircle, ImagePlus, Laptop, Loader2, LockKeyhole, MessageSquare, MoveVertical, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Avatar } from "@/components/ui/Avatar";
import { SyncCard } from "@/components/sync/SyncCard";
import { ghostBtn } from "@/components/ui/styles";
import { db } from "@/lib/db";
import { ColorPanel, MoreColors } from "@/components/ui/ColorPicker";
import { AVATAR_COLORS, saveProfile, setAvatarPhoto, setBannerPhoto, useProfile } from "@/lib/profile";
import { useSync } from "@/lib/sync/engine";
import { useUi } from "@/store/ui";
import { flyClone, marked, useFlyIn } from "@/lib/motion";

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
  <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface/60 px-3.5 py-3">
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
      <I size={17} />
    </span>
    <span className="min-w-0">
      <span className="block text-xl font-semibold leading-none tabular-nums">{n ?? "–"}</span>
      <span className="mt-1 block text-xs text-muted">{label}</span>
    </span>
  </div>
);

const Perk = ({ icon: I, title, text }: { icon: typeof Cloud; title: string; text: string }) => (
  <li className="flex items-start gap-3 rounded-xl bg-bg/50 p-3 sm:flex-col sm:gap-2.5">
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
      <I size={17} />
    </span>
    <span className="min-w-0">
      <span className="block text-sm font-medium">{title}</span>
      <span className="mt-0.5 block text-xs leading-relaxed text-muted">{text}</span>
    </span>
  </li>
);

const pill = "inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-bg/70 px-3 text-xs font-medium text-text backdrop-blur-md transition-colors hover:bg-surface2 disabled:opacity-50";
const FADE = "linear-gradient(to bottom, #000 0%, #000 42%, transparent 100%)";

/** Eigenes Profil: Banner und Profilbild, Name, Konto und Sync, Überblick über die eigenen Inhalte, Hilfe */
export function ProfileDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const profile = useProfile();
  const s = useSync();
  const signedIn = s.phase !== "off";
  const [counts, setCounts] = useState<{ pages: number; folders: number; files: number } | null>(null);
  const [imgErr, setImgErr] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const avatarIn = useRef<HTMLInputElement>(null);
  const bannerIn = useRef<HTMLInputElement>(null);
  // das Profilbild fliegt aus der Seitenleiste an seinen Platz und beim Schließen zurück
  const hero = useFlyIn<HTMLSpanElement>("avatar");
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [pages, folders, files] = await Promise.all([
        db.pages.filter((p) => !p.deleted_at).count(),
        db.folders.filter((f) => !f.deleted_at && !f.area).count(),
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
  const pick = (f: File | undefined, set: (f: File) => Promise<void>, input: HTMLInputElement | null) => {
    if (input) input.value = "";
    if (!f) return;
    setImgErr(null);
    void set(f).catch((e) => setImgErr(e instanceof Error ? e.message : "Das Bild ließ sich nicht laden."));
  };
  return (
    <Dialog title="Profil" size="lg" flush onClose={close} onLeave={() => { const from = marked("avatar"); if (hero.current && from) void flyClone(hero.current, from, { reverse: true }); }}>
      <div data-testid="profile">
        {/* Banner: Bild aus der Galerie, blendet nach unten in den Hintergrund aus */}
        <div className="relative h-40 overflow-hidden sm:h-52">
          <div
            data-testid="profile-banner-view"
            data-custom={profile.banner ? "1" : "0"}
            className="absolute inset-0"
            style={{
              maskImage: FADE,
              WebkitMaskImage: FADE,
              ...(profile.banner
                ? { backgroundImage: `url(${profile.banner})`, backgroundSize: "cover", backgroundPosition: `50% ${profile.bannerY}%` }
                : {
                    background: `radial-gradient(70% 90% at 15% 0%, color-mix(in srgb, ${profile.color} 55%, transparent), transparent 70%), radial-gradient(60% 80% at 90% 10%, color-mix(in srgb, ${profile.color} 28%, transparent), transparent 70%), linear-gradient(180deg, color-mix(in srgb, ${profile.color} 26%, transparent), transparent)`,
                  }),
            }}
          />
          <div className="absolute right-3 top-3 flex flex-wrap justify-end gap-2">
            <button type="button" data-testid="profile-banner" className={pill} onClick={() => bannerIn.current?.click()}>
              <ImagePlus size={14} /> {profile.banner ? "Banner ändern" : "Banner hinzufügen"}
            </button>
            {profile.banner && (
              <button type="button" data-testid="profile-banner-clear" aria-label="Banner entfernen" className={pill + " !px-2.5"} onClick={() => saveProfile({ banner: "" })}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
          {profile.banner && (
            <label className={pill + " absolute left-3 top-3 cursor-pointer"} title="Ausschnitt nach oben oder unten schieben">
              <MoveVertical size={14} />
              <input
                type="range"
                min={0}
                max={100}
                data-testid="profile-banner-y"
                aria-label="Ausschnitt des Banners"
                value={profile.bannerY}
                onChange={(e) => saveProfile({ bannerY: Number(e.target.value) })}
                className="h-1 w-24 accent-[var(--accent)]"
              />
            </label>
          )}
          <input ref={bannerIn} type="file" accept="image/*" hidden data-testid="profile-banner-input" onChange={(e) => pick(e.target.files?.[0], setBannerPhoto, e.target)} />
        </div>

        <div className="relative -mt-16 px-5 sm:-mt-20">
          <div className="flex items-end gap-4">
            <div className="relative shrink-0">
              <span ref={hero} className="block rounded-full ring-4 ring-[color:var(--surface)]">
                <Avatar name={profile.name} email={s.email} color={profile.color} src={profile.avatar} size={96} />
              </span>
              <button
                type="button"
                data-testid="profile-photo"
                aria-label={profile.avatar ? "Profilbild ändern" : "Profilbild aus der Galerie wählen"}
                onClick={() => avatarIn.current?.click()}
                className="absolute bottom-0.5 right-0.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-text shadow-[var(--shadow)] transition-colors hover:bg-surface2 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
              >
                <Camera size={15} />
              </button>
              <input ref={avatarIn} type="file" accept="image/*" hidden data-testid="profile-photo-input" onChange={(e) => pick(e.target.files?.[0], setAvatarPhoto, e.target)} />
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <input
                data-testid="profile-name"
                aria-label="Anzeigename"
                value={profile.name}
                maxLength={40}
                onChange={(e) => saveProfile({ name: e.target.value })}
                placeholder="Dein Name"
                className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-2xl font-semibold tracking-tight outline-none transition-colors placeholder:text-muted/70 hover:border-line focus:border-accent focus:bg-bg/60"
              />
              <p className="mt-0.5 truncate px-1.5 text-sm text-muted" data-testid="profile-mail">
                {signedIn && s.email ? s.email : "Nur auf diesem Gerät, ohne Konto"}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 px-0.5">
            <State phase={s.phase} />
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Farbe des Avatars">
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
              <MoreColors open={more} onToggle={() => setMore(!more)} value={profile.color} presets={AVATAR_COLORS} className="h-6 w-6 rounded-full ring-offset-2 ring-offset-surface [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8" />
            </div>
            {profile.avatar && (
              <button type="button" data-testid="profile-photo-clear" className="text-xs text-muted underline-offset-2 hover:text-danger hover:underline" onClick={() => saveProfile({ avatar: "" })}>
                Profilbild entfernen
              </button>
            )}
          </div>
          {more && (
            <div className="mt-3">
              <ColorPanel value={profile.color} onChange={(c) => saveProfile({ color: c })} onClose={() => setMore(false)} />
            </div>
          )}
          {imgErr && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {imgErr}
            </p>
          )}
        </div>

        <div className="nd-stagger space-y-6 px-5 pb-6 pt-6">
          <section aria-label="Überblick">
            <div className="grid grid-cols-3 gap-2.5">
              <Stat icon={FileText} n={counts?.pages ?? null} label="Seiten" />
              <Stat icon={Folder} n={counts?.folders ?? null} label="Ordner" />
              <Stat icon={Archive} n={counts?.files ?? null} label="Anhänge" />
            </div>
          </section>

          <section aria-label="Konto und Sync" className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Cloud size={16} className="text-accent" /> Konto und Sync
            </h3>
            {!signedIn && (
              <div className="relative overflow-hidden rounded-2xl border border-line p-4" style={{ background: "linear-gradient(150deg, color-mix(in srgb, var(--accent) 12%, transparent), transparent 65%)" }} data-testid="profile-perks-card">
                <p className="text-base font-semibold tracking-tight">Nodra auf all deinen Geräten</p>
                <p className="mt-1 max-w-md text-sm text-muted">Melde dich einmal an, dann liegen deine Notizen auf Tablet, Handy und Rechner. Alles bleibt zuerst bei dir auf dem Gerät.</p>
                <ul className="mt-3.5 grid gap-2.5 sm:grid-cols-3" data-testid="profile-perks">
                  <Perk icon={Laptop} title="Auf allen Geräten" text="Tablet, Handy und Rechner zeigen dieselben Notizen." />
                  <Perk icon={ShieldCheck} title="Ende-zu-Ende verschlüsselt" text="Alles wird auf dem Gerät verschlüsselt. Nur du kannst es lesen." />
                  <Perk icon={LockKeyhole} title="Ohne Passwort" text="Du bekommst einen Code per E-Mail. Offline geht alles wie gewohnt." />
                </ul>
              </div>
            )}
            <div className="rounded-2xl border border-line bg-surface/60 p-4">
              <SyncCard hideHead />
            </div>
          </section>

          <section aria-label="Hilfe" className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <HelpCircle size={16} className="text-accent" /> Hilfe und mehr
            </h3>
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
