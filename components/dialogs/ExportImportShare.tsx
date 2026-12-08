"use client";

import { useState } from "react";
import { Link2, Upload, Users } from "lucide-react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi } from "@/store/ui";
import { Dialog } from "@/components/ui/Dialog";
import { Planned } from "@/components/ui/Planned";
import { ghostBtn, primaryBtn } from "@/components/ui/styles";

type Format = "pdf" | "md" | "txt" | "html";
const formats: { id: Format; label: string; hint: string; k: FeatureKey }[] = [
  { id: "pdf", label: "PDF", hint: "Zum Drucken und Weitergeben", k: "exportPdf" },
  { id: "md", label: "Markdown", hint: "Für andere Notiz-Apps", k: "exportMarkdown" },
  { id: "txt", label: "Text", hint: "Nur der reine Text", k: "exportText" },
  { id: "html", label: "HTML", hint: "Als Webseite", k: "exportText" },
];

export function ExportDialog() {
  const setDialog = useUi((s) => s.setDialog);
  const [format, setFormat] = useState<Format>("pdf");
  const [opts, setOpts] = useState({ title: true, pages: true, toc: false });
  const current = formats.find((f) => f.id === format)!;

  return (
    <Dialog
      title="Seite exportieren"
      onClose={() => setDialog(null)}
      footer={
        <>
          <button type="button" className={ghostBtn} onClick={() => setDialog(null)}>Abbrechen</button>
          <Planned k={current.k} className={primaryBtn}>Exportieren</Planned>
        </>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Format">
        {formats.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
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
          {(
            [
              ["title", "Titel auf der ersten Seite"],
              ["pages", "Seitenzahlen"],
              ["toc", "Inhaltsverzeichnis"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5 py-1.5 text-sm">
              <input
                type="checkbox"
                checked={opts[key]}
                onChange={(e) => setOpts((o) => ({ ...o, [key]: e.target.checked }))}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}
    </Dialog>
  );
}

export function ImportDialog() {
  const setDialog = useUi((s) => s.setDialog);
  return (
    <Dialog title="Importieren" onClose={() => setDialog(null)}>
      <Planned as="div" k="importFiles" className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line px-6 py-12 text-center hover:border-accent">
        <Upload size={26} className="text-accent" />
        <p className="text-sm font-medium">Dateien hierher ziehen oder auswählen</p>
        <p className="text-xs text-muted">Text, Markdown und HTML</p>
      </Planned>
    </Dialog>
  );
}

export function ShareDialog() {
  const setDialog = useUi((s) => s.setDialog);
  return (
    <Dialog title="Teilen" size="sm" onClose={() => setDialog(null)}>
      <p className="rounded-lg bg-accent-soft px-3.5 py-2.5 text-sm">Teilen kommt später. Bis dahin bleiben alle Seiten bei dir.</p>
      <div className="mt-4 space-y-2">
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
