"use client";

import { useRef } from "react";
import { Bold, Camera, Mic, Square, Heading2, IndentDecrease, IndentIncrease, Keyboard, List, ListChecks, ListOrdered, Table } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEditorState } from "@tiptap/react";
import { useEditorStore } from "@/store/editor";
import { usePhoneView } from "@/lib/phoneView";
import { useKeyboard } from "@/lib/keyboard";
import { insertFiles } from "@/lib/insertFiles";
import { useVoice } from "@/lib/voice";
import { indentSel } from "@/components/editor/textExtras";

function K({ icon: Icon, label, active, onClick }: { icon: LucideIcon; label: string; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      // die Tastatur und der Textcursor bleiben, wo sie sind
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={"inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-lg transition-colors " + (active ? "bg-accent-soft text-accent" : "text-muted active:bg-surface2")}
    >
      <Icon size={20} />
    </button>
  );
}

/** Schreibleiste über der Bildschirmtastatur (nur am Handy): Überschrift, Listen, Einrücken, Foto */
export function KeyboardBar() {
  const phone = usePhoneView();
  const kb = useKeyboard();
  const editor = useEditorStore((s) => s.editor);
  const cam = useRef<HTMLInputElement>(null);
  const voice = useVoice(editor);
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && !e.isDestroyed
        ? { focused: e.isFocused, h: e.isActive("heading"), bold: e.isActive("bold"), bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), task: e.isActive("taskList") }
        : null,
  });
  if (!phone || !kb.open || !editor || !st) return null;
  const run = () => editor.chain().focus();
  return (
    <div
      role="toolbar"
      aria-label="Schreibleiste"
      data-testid="keyboard-bar"
      style={{ bottom: kb.bottom }}
      className="fixed inset-x-0 z-[60] flex items-center gap-0.5 overflow-x-auto border-t border-line bg-surface px-1.5 py-1 shadow-[0_-4px_14px_rgba(0,0,0,0.18)]"
    >
      <input
        ref={cam}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const fs = [...(e.target.files ?? [])];
          e.target.value = "";
          if (fs.length) void insertFiles(editor, fs, "image");
        }}
      />
      <K icon={Heading2} label="Überschrift" active={st.h} onClick={() => (st.h ? run().setParagraph().run() : run().setHeading({ level: 2 }).run())} />
      <K icon={Bold} label="Fett" active={st.bold} onClick={() => run().toggleBold().run()} />
      <K icon={List} label="Aufzählung" active={st.bullet} onClick={() => run().toggleBulletList().run()} />
      <K icon={ListOrdered} label="Nummerierung" active={st.ordered} onClick={() => run().toggleOrderedList().run()} />
      <K icon={ListChecks} label="Checkliste" active={st.task} onClick={() => run().toggleTaskList().run()} />
      <K icon={IndentIncrease} label="Einrücken" onClick={() => indentSel(editor, 1)} />
      <K icon={IndentDecrease} label="Ausrücken" onClick={() => indentSel(editor, -1)} />
      <K icon={Table} label="Tabelle einfügen" onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
      <K icon={Camera} label="Foto aufnehmen" onClick={() => cam.current?.click()} />
      {voice.supported && (
        <button
          type="button"
          aria-label={voice.on ? "Aufnahme beenden und einfügen" : "Sprachnotiz aufnehmen"}
          aria-pressed={voice.on}
          data-testid="voice-btn"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void voice.toggle()}
          className={"inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium transition-colors " + (voice.on ? "bg-danger text-white" : "text-muted active:bg-surface2")}
        >
          {voice.on ? <Square size={16} fill="currentColor" /> : <Mic size={20} />}
          {voice.on && <span className="tabular-nums">{Math.floor(voice.secs / 60)}:{String(voice.secs % 60).padStart(2, "0")}</span>}
        </button>
      )}
      <span className="flex-1" />
      <K icon={Keyboard} label="Tastatur schließen" onClick={() => editor.commands.blur()} />
    </div>
  );
}
