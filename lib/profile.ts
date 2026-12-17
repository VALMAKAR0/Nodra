"use client";

import { useEffect, useState } from "react";

// Eigenes Profil auf diesem Gerät: Anzeigename und Farbe des Avatars. Die E-Mail-Adresse kommt vom Cloud-Konto (Sync), falls angemeldet.

export type Profile = { name: string; color: string };
export const AVATAR_COLORS = ["#64748b", "#2563eb", "#0f9d8a", "#16a34a", "#d97706", "#dc2626", "#c026d3", "#7c3aed"];
const KEY = "nodra-profile";
const DEFAULT: Profile = { name: "", color: AVATAR_COLORS[1]! };

export function loadProfile(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Profile>;
    return { name: String(p.name ?? "").slice(0, 40), color: AVATAR_COLORS.includes(String(p.color)) ? String(p.color) : DEFAULT.color };
  } catch {
    return DEFAULT;
  }
}

export function saveProfile(p: Partial<Profile>) {
  const next = { ...loadProfile(), ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event("nodra-profile"));
}

export function useProfile(): Profile {
  const [p, setP] = useState<Profile>(DEFAULT);
  useEffect(() => {
    const r = () => setP(loadProfile());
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
