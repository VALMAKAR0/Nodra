"use client";

import { User } from "lucide-react";
import { inkOn } from "@/lib/color";
import { initialsOf } from "@/lib/profile";

/** Runder Avatar: Foto aus der Galerie, sonst Initialen (oder Personen-Symbol, solange es noch keinen Namen gibt) */
export function Avatar({ name, email, color, src, size = 36 }: { name: string; email?: string; color: string; src?: string; size?: number }) {
  const ini = initialsOf(name, email);
  return (
    <span
      aria-hidden="true"
      data-testid="avatar"
      className="inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.28)]"
      style={{ width: size, height: size, fontSize: size * 0.4, color: inkOn(color), background: `linear-gradient(145deg, ${color}, color-mix(in srgb, ${color} 62%, #000))` }}
    >
      {src ? <img src={src} alt="" draggable={false} className="h-full w-full rounded-full object-cover" /> : ini || <User size={size * 0.52} />}
    </span>
  );
}
