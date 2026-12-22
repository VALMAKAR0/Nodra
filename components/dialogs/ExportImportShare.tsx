"use client";

import { busy as busyWith } from "@/store/busy";
import { useRef, useState } from "react";
import { Download, FileText, Link2, Loader2, Send, Upload, Users } from "lucide-react";
import { useUi } from "@/store/ui";
import { usePage, useWorkspaces } from "@/lib/hooks";
import { saveFile, shareFile } from "@/lib/saveFile";
import { safeName } from "@/lib/draw/export";
import { exportPage } from "@/lib/export";
import { IMPORT_TYPES, importFile, importPdfPages, type ImportResult } from "@/lib/export/import";
import type { PdfOpts } from "@/lib/export/pdf";
import { Dialog } from "@/components/ui/Dialog";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";

type Format = "pdf" | "docx" | "md" | "txt" | "html";
const formats: { id: Format; label: string; hint: string }[] = [
  { id: "pdf", label: "PDF", hint: "Zum Drucken und Weitergeben" },
  { id: "docx", label: "Word (.docx)", hint: "Für Word und Google Docs / Drive" },
  { id: "md", label: "Markdown", hint: "Für Obsidian, GitHub und andere Notiz-Apps" },
  { id: "txt", label: "Text", hint: "Nur der reine Text" },
  { id: "html", label: "HTML", hint: "Als Webseite, mit Bildern und Zeichnungen" },
];

const OPTS_KEY = "nodra-export";

export function ExportDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const target = useUi((s) => s.dialogTarget ?? s.pageId);
  const page = usePage(target);
  const [format, setFormat] = useState<Format>(() => {
    try {
      return (JSON.parse(localStorage.getItem(OPTS_KEY) ?? "{}").format as Format) || "pdf";
    } catch {
      return "pdf";
    }
  });
  const [opts, setOpts] = useState<PdfOpts & { scale: boolean }>(() => {
    try {
      return { title: true, pages: true, toc: false, scale: true, ...(JSON.parse(localStorage.getItem(OPTS_KEY) ?? "{}").opts ?? {}) };
    } catch {
      return { title: true, pages: true, toc: false, scale: true };
    }
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const drawing = page?.kind === "drawing";

  const run = async (share = false) => {
    if (!page) return;
    setBusy(true);
    setMsg(null);
    try {
      localStorage.setItem(OPTS_KEY, JSON.stringify({ format, opts }));
    } catch {}
    try {
      const { blob, ext } = await exportPage(page, format, opts);
      const name = `${safeName(page.title || "Seite")}.${ext}`;
      if (share) {
        await shareFile(blob, name);
        setMsg({ ok: true, text: "Geteilt. Im Auswahlfenster „Drive“ wählen, dann liegt die Datei in Google Drive." });
      } else {
        const r = await saveFile(blob, name);
        setMsg({ ok: true, text: r ? `Gespeichert: ${r.where}` : "Fertig." });
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Export fehlgeschlagen." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={page ? `„${page.title || "Ohne Titel"}“ exportieren` : "Seite exportieren"}
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>{msg?.ok ? "Fertig" : "Abbrechen"}</button>
          <button type="button" data-testid="export-share" disabled={busy || !page} className={ghostBtn + " disabled:opacity-60"} onClick={() => void run(true)}>
            Teilen / in Drive
          </button>
          <button type="button" data-testid="export-run" disabled={busy || !page} className={primaryBtn + " disabled:opacity-60"} onClick={() => void run()}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            {busy ? "Exportiert …" : "Exportieren"}
          </button>
        </>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Format">
        {formats.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            data-format={f.id}
            aria-checked={format === f.id}
            onClick={() => setFormat(f.id)}
            className={"rounded-lg border px-3.5 py-3 text-left " + (format === f.id ? "border-accent bg-accent-soft" : "border-line hover:bg-surface2")}
          >
            <span className="block text-sm font-medium">{f.label}</span>
            <span className="text-xs text-muted">{f.hint}</span>
          </button>
        ))}
      </div>
      {format === "pdf" && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">PDF-Optionen</legend>
          {(drawing
            ? ([["scale", "Maßstabsgetreu (jedes Blatt in echter Größe, 1:1 druckbar)"]] as const)
            : ([
                ["title", "Titel auf der ersten Seite"],
                ["pages", "Seitenzahlen"],
                ["toc", "Inhaltsverzeichnis (aus den Überschriften)"],
              ] as const)
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5 py-1.5 text-sm">
              <input type="checkbox" checked={opts[key]} onChange={(e) => setOpts((o) => ({ ...o, [key]: e.target.checked }))} className="h-4 w-4 accent-[var(--accent)]" />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {format === "docx" && <p className="mt-4 text-xs text-muted">Überschriften, Listen, Tabellen, Formatierung und Bilder bleiben erhalten; Zeichnungen, Freihand und Mindmaps stecken als Bild drin. Google Docs öffnet die Datei direkt (Drive → Hochladen → „Mit Google Docs öffnen“).</p>}
      {format === "md" && <p className="mt-4 text-xs text-muted">Bilder, Zeichnungen, Freihand und Mindmaps stecken als Bild in der Datei. Formeln als $…$, Seitenlinks als [[Titel]].</p>}
      {msg && (
        <p role="status" data-testid="export-msg" className={"mt-4 rounded-md px-3 py-2 text-sm " + (msg.ok ? "bg-accent-soft text-text" : "bg-danger/10 text-danger")}>
          {msg.text}
        </p>
      )}
    </Dialog>
  );
}

export function ImportDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const openPage = useUi((s) => s.openPage);
  const folderId = useUi((s) => s.folderId);
  const { active } = useWorkspaces();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [done, setDone] = useState<ImportResult[]>([]);
  const [errs, setErrs] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  const run = async (files: File[], asPages = false) => {
    if (!active || !files.length) return;
    setBusy(true);
    const ok: ImportResult[] = [];
    const bad: string[] = [];
    await busyWith("Wird importiert …", async (update) => {
      for (const [i, f] of files.entries()) {
        update({ label: `„${f.name}“ wird importiert`, done: i, total: files.length });
        const onPage = (p: number, n: number) => update({ label: `„${f.name}“: Seite ${p} von ${n}`, done: p - 1, total: n });
        try {
          ok.push(await (asPages ? importPdfPages(f, active.id, folderId, onPage) : importFile(f, active.id, folderId)));
        } catch (e) {
          bad.push(e instanceof Error ? e.message : `„${f.name}“ ließ sich nicht lesen.`);
        }
      }
    });
    setBusy(false);
    setDone((d) => [...d, ...ok]);
    setErrs([...bad, ...ok.flatMap((r) => r.warnings)]);
  };

  return (
    <Dialog
      title="Importieren"
      onClose={() => setDialog(null)}
      footer={done.length ? <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Fertig</button> : undefined}
    >
      <button
        type="button"
        data-testid="import-drop"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void run([...e.dataTransfer.files]);
        }}
        className={"flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center " + (over ? "border-accent bg-accent-soft" : "border-line hover:border-accent")}
      >
        {busy ? <Loader2 size={26} className="animate-spin text-accent" /> : <Upload size={26} className="text-accent" />}
        <span className="text-sm font-medium">{busy ? "Wird importiert …" : "Dateien hierher ziehen oder auswählen"}</span>
        <span className="text-xs text-muted">Text, Markdown, HTML, Word (.docx), ZIP aus Google Docs und PDF. Ein PDF aus Nodra kommt als Zeichnung mit allem zurück (weiterzeichnen), andere PDFs mit Vektorlinien als Linien. Jede Datei wird eine Seite{folderId ? " in diesem Ordner" : ""}.</span>
      </button>
      <button
        type="button"
        data-testid="import-pdf-pages"
        disabled={busy}
        onClick={() => pdfInput.current?.click()}
        className="mt-3 flex w-full items-center gap-3 rounded-xl border border-line px-4 py-3 text-left hover:border-accent disabled:opacity-60"
      >
        <FileText size={20} className="shrink-0 text-accent" />
        <span className="min-w-0">
          <span className="block text-sm font-medium">PDF zum Beschriften</span>
          <span className="block text-xs text-muted">Jede Seite wird ein Bild in einer neuen Seite, zum Beispiel ein Aufgabenblatt. Darauf schreiben und zeichnen wie auf einem Foto: Bild antippen, „Ausfüllen“.</span>
        </span>
      </button>
      <input ref={pdfInput} type="file" accept=".pdf,application/pdf" hidden data-testid="import-pdf-pages-input" onChange={(e) => void run([...(e.target.files ?? [])], true).then(() => (e.target.value = ""))} />
      <p className="mt-3 text-xs text-muted" data-testid="import-drive-hint">
        Aus Google Docs: ⋮ → Teilen und exportieren → Kopie senden → Word, dann Nodra antippen. Oder als Word-Datei speichern und hier auswählen.
      </p>
      <input ref={input} type="file" multiple accept={IMPORT_TYPES} hidden data-testid="import-input" onChange={(e) => void run([...(e.target.files ?? [])]).then(() => (e.target.value = ""))} />
      {done.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line" data-testid="import-done">
          {done.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface2"
                onClick={() => {
                  setDialog(null);
                  openPage(r.id, r.kind ?? "text");
                }}
              >
                <FileText size={15} className="text-accent" />
                <span className="min-w-0 flex-1 truncate">{r.title}</span>
                <span className="text-xs text-muted">Öffnen</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {errs.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-danger" role="status">
          {[...new Set(errs)].map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

export function ShareDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const pageId = useUi((s) => (s.view === "editor" ? s.pageId : null));
  return (
    <Dialog title="Teilen" size="sm" onClose={() => setDialog(null)}>
      <p className="rounded-lg bg-accent-soft px-3.5 py-2.5 text-sm">Als Datei weitergeben geht schon. Links und gemeinsames Bearbeiten gibt es noch nicht.</p>
      <div className="mt-4 space-y-2">
        {pageId && (
          <button type="button" data-testid="share-file" className={ghostBtn + " w-full !justify-start"} onClick={() => setDialog("export", pageId)}>
            <Send size={16} className="text-accent" /> Seite als Datei weitergeben (PDF, Word …)
          </button>
        )}
        <Planned k="share" className={ghostBtn + " w-full !justify-start"}>
          <Link2 size={16} className="text-accent" /> Link erstellen
        </Planned>
        <Planned k="share" className={ghostBtn + " w-full !justify-start"}>
          <Users size={16} className="text-accent" /> Zum gemeinsamen Bearbeiten einladen
        </Planned>
      </div>
    </Dialog>
  );
}
