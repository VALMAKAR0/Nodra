"use client";

import { useMemo, useState, type FormEvent } from "react";
import katex from "katex";
import { Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { prepTex } from "@/lib/texPrep";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

const snippets = [
  { label: "x²", tex: "x^{2}" },
  { label: "a/b", tex: "a/b" },
  { label: "xₖ", tex: '"k"' },
  { label: "·", tex: " * " },
  { label: "√", tex: "\\sqrt{x}" },
  { label: "Σ", tex: "\\sum_{i=1}^{n}" },
  { label: "π", tex: "\\pi" },
  { label: "α", tex: "\\alpha" },
  { label: "≤", tex: "\\leq" },
  { label: "°", tex: "^{\\circ}" },
];

export function FormulaDialog() {
  const editor = useEditorStore((s) => s.editor);
  const formula = useEditorStore((s) => s.formula);
  const setFormula = useEditorStore((s) => s.setFormula);
  const setDialog = useUi((s) => s.setDialog);
  const editing = formula?.pos != null;
  const [latex, setLatex] = useState(formula?.latex ?? "");
  const [block, setBlock] = useState(formula?.block ?? false);

  const html = useMemo(() => {
    if (!latex.trim()) return "";
    try {
      return katex.renderToString(prepTex(latex), { throwOnError: false, displayMode: block });
    } catch {
      return "";
    }
  }, [latex, block]);

  const close = () => {
    setFormula(null);
    setDialog(null);
    editor?.commands.focus();
  };

  const remove = () => {
    if (editor && formula?.pos != null) {
      const pos = formula.pos;
      if (formula.block) editor.chain().focus().deleteBlockMath({ pos }).run();
      else editor.chain().focus().deleteInlineMath({ pos }).run();
    }
    close();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const tex = prepTex(latex.trim());
    if (!editor || !tex) return close();
    if (editing && formula) {
      const pos = formula.pos as number;
      if (formula.block === block) {
        if (block) editor.chain().focus().updateBlockMath({ latex: tex, pos }).run();
        else editor.chain().focus().updateInlineMath({ latex: tex, pos }).run();
      } else {
        if (formula.block) editor.chain().focus().deleteBlockMath({ pos }).run();
        else editor.chain().focus().deleteInlineMath({ pos }).run();
        if (block) editor.chain().focus().insertBlockMath({ latex: tex }).run();
        else editor.chain().focus().insertInlineMath({ latex: tex }).run();
      }
    } else if (block) editor.chain().focus().insertBlockMath({ latex: tex }).run();
    else editor.chain().focus().insertInlineMath({ latex: tex }).run();
    close();
  };

  return (
    <Dialog
      title={editing ? "Formel bearbeiten" : "Formel einfügen"}
      size="sm"
      onClose={close}
      footer={
        <>
          {editing && (
            <button type="button" className={ghostBtn + " mr-auto"} onClick={remove}>
              <Trash2 size={15} /> Entfernen
            </button>
          )}
          <button type="submit" form="formula-form" className={primaryBtn} disabled={!latex.trim()}>
            {editing ? "Speichern" : "Einfügen"}
          </button>
        </>
      }
    >
      <form id="formula-form" onSubmit={submit} className="space-y-3">
        <textarea
          autoFocus
          rows={3}
          value={latex}
          onChange={(e) => setLatex(e.target.value)}
          aria-label="Formel in LaTeX"
          placeholder="zum Beispiel d/2 + n * 32 oder h&quot;k&quot; = 5"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="w-full resize-none rounded-md border border-line bg-bg px-3 py-2 font-mono text-sm outline-none placeholder:text-muted focus:border-accent"
        />
        <div className="flex flex-wrap gap-1.5" aria-label="Bausteine">
          {snippets.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setLatex((v) => v + s.tex)}
              className="h-9 min-w-9 rounded-md border border-line px-2.5 text-sm hover:bg-surface2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11"
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted">
          <code>a/b</code> wird ein Bruch, <code>*</code> ein Malpunkt, <code>h&quot;k&quot;</code> ein tiefgestelltes k in gerader Schrift. Mit <code>\/</code> bleibt es ein Schrägstrich. Echtes LaTeX geht weiter.
        </p>
        <label className="flex items-center gap-2.5 text-sm [@media(pointer:coarse)]:py-1">
          <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
          Eigene Zeile, groß dargestellt
        </label>
        <div
          aria-label="Vorschau"
          className="flex min-h-14 items-center justify-center overflow-x-auto rounded-md border border-dashed border-line bg-bg/50 px-3 py-3"
          {...(html ? { dangerouslySetInnerHTML: { __html: html } } : { children: <span className="text-xs text-muted">Vorschau erscheint hier</span> })}
        />
      </form>
    </Dialog>
  );
}
