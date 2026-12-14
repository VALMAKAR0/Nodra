import type { DragEndEvent } from "@dnd-kit/core";

type Moved = Pick<DragEndEvent, "activatorEvent" | "delta">;

/** Zeigerposition am Ende eines Ziehens (Maus oder Finger) */
export function endPoint(e: Moved): { x: number; y: number } | null {
  const a = e.activatorEvent as (MouseEvent & TouchEvent) | null;
  if (!a) return null;
  const t = a.touches?.[0] ?? a.changedTouches?.[0];
  const x = t ? t.clientX : a.clientX;
  const y = t ? t.clientY : a.clientY;
  if (typeof x !== "number" || typeof y !== "number") return null;
  return { x: x + e.delta.x, y: y + e.delta.y };
}
