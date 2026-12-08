"use client";

import { History, Layers, ListChecks, Network, Send, Sparkles, Tags, X, BookOpenCheck, Wand2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { history } from "@/lib/sampleData";
import { useUi } from "@/store/ui";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn, iconBtn, primaryBtn } from "@/components/ui/styles";

const actions: { k: FeatureKey; icon: LucideIcon; label: string }[] = [
  { k: "aiAsk", icon: ListChecks, label: "Zusammenfassen" },
  { k: "aiAsk", icon: Wand2, label: "Umformulieren" },
  { k: "aiAsk", icon: Sparkles, label: "Erklären" },
  { k: "aiFlashcards", icon: Layers, label: "Lernkarten" },
  { k: "aiQuiz", icon: BookOpenCheck, label: "Quiz" },
  { k: "aiTags", icon: Tags, label: "Tags vorschlagen" },
  { k: "aiMindmap", icon: Network, label: "Zu Mindmap" },
];

function Shell({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const setPanel = useUi((s) => s.setPanel);
  return (
    <aside
      aria-label={title}
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:inset-auto lg:z-auto lg:w-[360px] lg:shrink-0 lg:border-l lg:border-line"
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-4 pt-[env(safe-area-inset-top)]">
        {icon}
        <h2 className="flex-1 text-sm font-semibold">{title}</h2>
        <button type="button" aria-label="Schließen" onClick={() => setPanel(null)} className={iconBtn}>
          <X size={18} />
        </button>
      </div>
      {children}
    </aside>
  );
}

export function SidePanel() {
  const panel = useUi((s) => s.panel);
  if (panel === "ai") {
    return (
      <Shell title="Claude" icon={<Sparkles size={18} className="text-accent" />}>
        <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <p className="text-sm leading-relaxed text-muted">
            Claude hilft dir beim Schreiben, Lernen und Ordnen. Standardmäßig geht nur der markierte Text an Claude.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {actions.map(({ k, icon: Icon, label }) => (
              <Planned key={label} k={k} className={ghostBtn + " !justify-start"}>
                <Icon size={15} className="text-accent" /> {label}
              </Planned>
            ))}
          </div>
        </div>
        <div className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <textarea
            rows={2}
            placeholder="Frag Claude etwas zu dieser Seite"
            aria-label="Nachricht an Claude"
            className="min-w-0 flex-1 resize-none rounded-md border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <Planned k="aiAsk" label="Senden" className={primaryBtn + " self-end !px-3"}>
            <Send size={16} />
          </Planned>
        </div>
      </Shell>
    );
  }
  if (panel === "history") {
    return (
      <Shell title="Seitenverlauf" icon={<History size={18} className="text-accent" />}>
        <ul className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2">
          {history.map((h, i) => (
            <li key={h.when} className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-surface2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{h.when}</span>
                <span className="block truncate text-xs text-muted">{h.what}</span>
              </span>
              {i > 0 && (
                <Planned k="historyRestore" className={ghostBtn + " !px-2.5 !py-1 text-xs"}>
                  Wiederherstellen
                </Planned>
              )}
            </li>
          ))}
        </ul>
      </Shell>
    );
  }
  return null;
}
