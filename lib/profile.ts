"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { normalizeHex } from "@/lib/color";

// Eigenes Profil auf diesem Gerät: Anzeigename und Farbe des Avatars. Die E-Mail-Adresse kommt vom Cloud-Konto (Sync), falls angemeldet.

export type Profile = {
  name: string;
  color: string;
  /** Profilbild aus der Galerie (verkleinert, als Datenadresse) */
  avatar: string;
  /** Banner hinter dem Profil; blendet nach unten aus */
  banner: string;
  /** Ausschnitt des Banners von oben (0) bis unten (100) */
  bannerY: number;
};
export const AVATAR_COLORS = ["#64748b", "#2563eb", "#0f9d8a", "#16a34a", "#d97706", "#dc2626", "#c026d3", "#7c3aed"];
const KEY = "nodra-profile";
const KEY_AVATAR = "nodra-profile-avatar";
const KEY_BANNER = "nodra-profile-banner";
const DEFAULT: Profile = { name: "", color: AVATAR_COLORS[1]!, avatar: "", banner: "", bannerY: 50 };
const img = (k: string) => {
  const v = localStorage.getItem(k) ?? "";
  return v.startsWith("data:image/") ? v : "";
};

export function loadProfile(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Profile>;
    const y = Number(p.bannerY);
    return {
      name: String(p.name ?? "").slice(0, 40),
      color: normalizeHex(String(p.color)) ?? DEFAULT.color,
      avatar: img(KEY_AVATAR),
      banner: img(KEY_BANNER),
      bannerY: Number.isFinite(y) ? Math.max(0, Math.min(100, y)) : 50,
    };
  } catch {
    return DEFAULT;
  }
}

export function saveProfile(p: Partial<Profile>) {
  const next = { ...loadProfile(), ...p };
  try {
    // Bilder liegen in eigenen Einträgen, damit die Angaben klein bleiben
    localStorage.setItem(KEY, JSON.stringify({ name: next.name, color: next.color, bannerY: next.bannerY }));
    for (const [k, v] of [[KEY_AVATAR, next.avatar], [KEY_BANNER, next.banner]] as const) {
      if (v) localStorage.setItem(k, v);
      else localStorage.removeItem(k);
    }
  } catch {
    // Speicher voll: das Bild bleibt nur bis zum Neuladen
  }
  window.dispatchEvent(new Event("nodra-profile"));
}

/**
 * Bild aus der Galerie verkleinern. Mit `square` wird mittig quadratisch zugeschnitten (Profilbild),
 * sonst bleibt das Seitenverhältnis, nur die Breite ist begrenzt (Banner).
 */
export async function shrinkPhoto(file: File, opt: { w: number; maxH?: number; square?: boolean; quality?: number }): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Das ist kein Bild.");
  const bmp = await createImageBitmap(file);
  try {
    let sx = 0;
    let sy = 0;
    let sw = bmp.width;
    let sh = bmp.height;
    let w = opt.w;
    let h: number;
    if (opt.square) {
      const m = Math.min(sw, sh);
      sx = (sw - m) / 2;
      sy = (sh - m) / 2;
      sw = sh = m;
      h = w;
    } else {
      w = Math.min(opt.w, sw);
      h = Math.round((w * sh) / sw);
      if (opt.maxH && h > opt.maxH) {
        // zu hoch: oben und unten abschneiden
        const keep = (sw * opt.maxH) / w;
        sy = (sh - keep) / 2;
        sh = keep;
        h = opt.maxH;
      }
    }
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const g = c.getContext("2d");
    if (!g) throw new Error("Das Bild ließ sich nicht verarbeiten.");
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", opt.quality ?? 0.86);
  } finally {
    bmp.close();
  }
}

export const setAvatarPhoto = async (f: File) => saveProfile({ avatar: await shrinkPhoto(f, { w: 320, square: true, quality: 0.88 }) });
export const setBannerPhoto = async (f: File) => saveProfile({ banner: await shrinkPhoto(f, { w: 1200, maxH: 800, quality: 0.82 }), bannerY: 50 });

// einmal gelesen, steht das Profil in jedem weiteren Fenster sofort da (wichtig für den Flug des Profilbilds)
let cache: Profile | null = null;

/** Banner als Hintergrund: eigenes Bild oder ein Verlauf in der Profilfarbe (Profilfenster und Seitenleiste) */
export function bannerStyle(p: Profile): CSSProperties {
  const tint = (n: number) => `color-mix(in srgb, ${p.color} ${n}%, transparent)`;
  return p.banner
    ? { backgroundImage: `url(${p.banner})`, backgroundSize: "cover", backgroundPosition: `50% ${p.bannerY}%` }
    : { background: `radial-gradient(70% 90% at 15% 0%, ${tint(55)}, transparent 70%), radial-gradient(60% 80% at 90% 10%, ${tint(28)}, transparent 70%), linear-gradient(180deg, ${tint(26)}, transparent)` };
}

export function useProfile(): Profile {
  const [p, setP] = useState<Profile>(() => cache ?? DEFAULT);
  useEffect(() => {
    const r = () => setP((cache = loadProfile()));
    r();
    window.addEventListener("nodra-profile", r);
    return () => window.removeEventListener("nodra-profile", r);
  }, []);
  return p;
}

/** Ein bis zwei Buchstaben für den Avatar: aus dem Namen, sonst aus der E-Mail-Adresse */
export function initialsOf(name: string, email?: string): string {
  const src = name.trim() || (email ?? "").split("@")[0] || "";
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  const s = parts.length >= 2 ? parts[0]![0]! + parts[1]![0]! : (parts[0] ?? "").slice(0, 2);
  return s.toUpperCase();
}
