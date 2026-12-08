import { FileText, Network, PenLine, Ruler } from "lucide-react";
import type { PageKind } from "@/lib/sampleData";

export function KindIcon({ kind, size = 16, className }: { kind: PageKind; size?: number; className?: string }) {
  const props = { size, className };
  if (kind === "freehand") return <PenLine {...props} />;
  if (kind === "drawing") return <Ruler {...props} />;
  if (kind === "mindmap") return <Network {...props} />;
  return <FileText {...props} />;
}
