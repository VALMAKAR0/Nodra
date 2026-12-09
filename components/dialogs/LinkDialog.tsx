"use client";

import { useState, type FormEvent } from "react";
import { ExternalLink, FileSymlink, Link2Off } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";

const normalize = (raw: string) => {
  const v = raw.trim();
  if (!v) return "";
  return /^(https?:|mailto:|tel:)/i.test(v) ? v : `https://${v}`;
};

export function LinkDialog() {
  const editor = useEditorStore((s) => s.editor);
  const setDialog = useUi((s) => s.setDialog);
  const existing = (editor?.getAttributes("link").href as string | undefined) ?? "";
  const [url, setUrl] = useState(existing);

  const close = () => {
    setDialog(null);
    editor?.commands.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const href = normalize(url);
    if (editor) {
      if (!href) editor.chain().focus().extendMarkRange("link").unsetLink().run();
      else if (editor.state.selection.empty && !existing)
        editor.chain().focus().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
      else editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
    setDialog(null);
  };

  return (
    <Dialog
      title={existing ? "Link bearbeiten" : "Link einfügen"}
      size="sm"
      onClose={close}
      footer={
        <>
          {existing && (
            <>
              <a href={existing} target="_blank" rel="noopener noreferrer" className={ghostBtn + " mr-auto"}>
                <ExternalLink size={15} /> Öffnen
              </a>
              <button
                type="button"
                className={ghostBtn}
                onClick={() => {
                  editor?.chain().focus().extendMarkRange("link").unsetLink().run();
                  setDialog(null);
                }}
              >
                <Link2Off size={15} /> Entfernen
              </button>
            </>
          )}
          <button type="submit" form="link-form" className={primaryBtn}>Speichern</button>
        </>
      }
    >
      <form id="link-form" onSubmit={submit}>
        <input
          autoFocus
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="Adresse"
          placeholder="https://beispiel.de"
          className="h-11 w-full rounded-md border border-line bg-bg px-3 text-sm outline-none placeholder:text-muted focus:border-accent"
        />
        <p className="mt-2 text-xs text-muted">Markiere vorher den Text, der zum Link werden soll.</p>
        <button
          type="button"
          data-testid="link-page"
          onClick={() => {
            setDialog(null);
            if (!editor) return;
            const { from, to, empty } = editor.state.selection;
            const picked = empty ? "" : editor.state.doc.textBetween(from, to, " ");
            editor.chain().focus().insertContent("[[" + picked).run();
          }}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-sm text-accent hover:bg-accent-soft"
        >
          <FileSymlink size={15} /> Auf eine Seite in Nodra verlinken
        </button>
        <p className="mt-1.5 text-xs text-muted">Geht auch direkt beim Schreiben: [[ tippen und Seite wählen.</p>
      </form>
    </Dialog>
  );
}
