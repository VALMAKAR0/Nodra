import { BookOpenCheck, FileText, Network, PenLine, Ruler, StickyNote, type LucideIcon } from "lucide-react";
import type { PageKind } from "@/lib/db";

export const kindIconFor = (kind: PageKind, note?: boolean): LucideIcon =>
  note && kind === "text" ? StickyNote : kind === "freehand" ? PenLine : kind === "drawing" ? Ruler : kind === "mindmap" ? Network : kind === "report" ? BookOpenCheck : FileText;

export function KindIcon({ kind, note, size = 16, className }: { kind: PageKind; note?: boolean; size?: number; className?: string }) {
  const Icon = kindIconFor(kind, note);
  return <Icon size={size} className={className} />;
}
