import { BookOpenCheck, FileText, Network, PenLine, Ruler, type LucideIcon } from "lucide-react";
import type { PageKind } from "@/lib/db";

export const kindIconFor = (kind: PageKind): LucideIcon =>
  kind === "freehand" ? PenLine : kind === "drawing" ? Ruler : kind === "mindmap" ? Network : kind === "report" ? BookOpenCheck : FileText;

export function KindIcon({ kind, size = 16, className }: { kind: PageKind; size?: number; className?: string }) {
  const Icon = kindIconFor(kind);
  return <Icon size={size} className={className} />;
}
