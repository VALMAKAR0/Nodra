"use client";

import { useEffect } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { JSONContent } from "@tiptap/core";
import { createPage } from "@/lib/actions";
import { addAttachment } from "@/lib/attachments";
import { useEditorStore } from "@/store/editor";
import { useUi } from "@/store/ui";
import { busy } from "@/store/busy";

// „Teilen an Nodra“: Text, Links und Bilder aus anderen Apps werden zu einer neuen Seite,
// Dokumente (Word, PDF, ZIP, Markdown, HTML, Text) werden wie beim Importieren zu eigenen Seiten.
// Android: Plugin NodraShare. Installierte Web-App: share_target im Manifest (Adresse mit ?title=&text=&url=).

export type Shared = { text?: string; subject?: string; files?: { path: string; name: string; mime: string }[] };

type SharePlugin = { consume: () => Promise<{ has: boolean; data?: Shared }> };
const NodraShare = registerPlugin<SharePlugin>("NodraShare");

const URL_RE = /https?:\/\/[^\s<>"]+/g;

/** Eine Zeile als Absatz; Adressen werden zu Links */
export function lineToParagraph(line: string): JSONContent {
  const content: JSONContent[] = [];
  let last = 0;
  for (const m of line.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;:!?)]+$/, "");
    const at = m.index ?? 0;
    if (at > last) content.push({ type: "text", text: line.slice(last, at) });
    content.push({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] });
    last = at + url.length;
  }
  if (last < line.length) content.push({ type: "text", text: line.slice(last) });
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
}

export function titleOf(d: Shared): string {
  const subject = d.subject?.trim();
  if (subject) return subject.slice(0, 80);
  const first = d.text?.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  if (first) {
    const u = /^https?:\/\/([^/\s]+)/.exec(first);
    return (u ? "Link: " + u[1] : first).slice(0, 80);
  }
  return d.files?.length ? "Geteiltes Foto" : "Geteilt";
}

export function bodyOf(d: Shared): JSONContent[] {
  const out: JSONContent[] = [];
  for (const line of (d.text ?? "").split(/\r?\n/)) out.push(lineToParagraph(line));
  return out;
}

async function readFile(path: string, name: string, mime: string): Promise<File> {
  const { Filesystem } = await import("@capacitor/filesystem");
  const r = await Filesystem.readFile({ path: "file://" + path });
  const bin = atob(typeof r.data === "string" ? r.data : await r.data.text());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  void Filesystem.deleteFile({ path: "file://" + path }).catch(() => {});
  const ext = mime.startsWith("image/") ? mime.split("/")[1]?.split("+")[0] : "";
  const named = name && name !== "Datei" ? name : (mime.startsWith("image/") ? "Foto-" : "Dokument-") + Date.now() + (ext ? "." + ext : "");
  return new File([bytes], named, { type: mime });
}

const DOC_NAME = /\.(docx|pdf|zip|md|markdown|html?|txt)$/i;
const DOC_MIME = /^(application\/(pdf|zip|vnd\.openxmlformats-officedocument\.wordprocessingml\.document)|text\/(markdown|html|plain))$/;

/** Fremde PDFs als Bilder zum Lesen und Ausfüllen, PDFs aus Nodra wieder als Zeichnung */
async function importDocument(file: File, workspaceId: string, onPage?: (i: number, n: number) => void) {
  const { importFile, importPdfPages } = await import("@/lib/export/import");
  const pdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  if (pdf && !new TextDecoder("latin1").decode(await file.arrayBuffer()).includes("/NodraBook")) return importPdfPages(file, workspaceId, null, onPage);
  return importFile(file, workspaceId, null);
}

/** Geteilten Inhalt anlegen und öffnen */
export async function importShared(workspaceId: string, d: Shared, files: File[]) {
  if (!files.length) return takeShared(workspaceId, d, files, () => {});
  return busy("Wird übernommen …", (update) => takeShared(workspaceId, d, files, update));
}

async function takeShared(workspaceId: string, d: Shared, files: File[], update: (p: { label?: string; done?: number; total?: number }) => void) {
  const notice = (e: unknown) => useEditorStore.getState().showNotice(e instanceof Error ? e.message : "Eine geteilte Datei ließ sich nicht lesen.");
  const docs = files.filter((f) => DOC_NAME.test(f.name) || DOC_MIME.test(f.type));
  const rest = files.filter((f) => !docs.includes(f));
  let last: { id: string; kind: "text" | "drawing" } | null = null;
  for (const [i, f] of docs.entries()) {
    update({ label: `„${f.name}“ wird importiert`, done: i, total: docs.length });
    try {
      const r = await importDocument(f, workspaceId, (p, n) => update({ label: `„${f.name}“: Seite ${p} von ${n}`, done: p - 1, total: n }));
      last = { id: r.id, kind: r.kind ?? "text" };
      for (const w of r.warnings) useEditorStore.getState().showNotice(w);
    } catch (e) {
      notice(e);
    }
  }
  // Begleittext neben einem Dokument ist meist nur der Dateiname: dafür keine zweite Seite
  if (!docs.length || rest.length) {
    const content = bodyOf(d);
    for (const file of rest) {
      try {
        const img = file.type.startsWith("image/");
        const att = await addAttachment(file, img ? "image" : "file");
        content.push(img ? { type: "image", attrs: { att: att.id, alt: file.name } } : { type: "fileAttachment", attrs: { att: att.id, name: att.name, size: att.size, mime: att.mime } });
      } catch (e) {
        notice(e);
      }
    }
    if (content.length) {
      const page = await createPage(workspaceId, titleOf(d), "text", null, { seedDoc: { type: "doc", content } });
      last = { id: page.id, kind: "text" };
    }
  }
  if (last) useUi.getState().openPage(last.id, last.kind);
  return last;
}

/** Aus der Adresse einer installierten Web-App (share_target) lesen und die Adressleiste säubern */
export function sharedFromUrl(search: string): Shared | null {
  const q = new URLSearchParams(search);
  const title = q.get("title") ?? undefined;
  const text = [q.get("text"), q.get("url")].filter(Boolean).join("\n") || undefined;
  if (!title && !text) return null;
  return { subject: title, text };
}

export function useShareInbox(workspaceId: string | undefined) {
  useEffect(() => {
    if (!workspaceId) return;
    let busy = false;
    const pull = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await NodraShare.consume();
        if (r.has && r.data) {
          const files: File[] = [];
          for (const f of r.data.files ?? []) {
            try {
              files.push(await readFile(f.path, f.name, f.mime));
            } catch (e) {
              useEditorStore.getState().showNotice(e instanceof Error ? e.message : "Eine geteilte Datei ließ sich nicht lesen.");
            }
          }
          await importShared(workspaceId, r.data, files);
        }
      } catch {
        // Plugin fehlt (Web) oder nichts zu holen
      } finally {
        busy = false;
      }
    };
    if (Capacitor.isNativePlatform()) {
      void pull();
      window.addEventListener("nodraShare", pull);
      return () => window.removeEventListener("nodraShare", pull);
    }
    // Dateien gibt es nur in der App; im Browser spielen Tests sie so ein
    const test = (e: Event) => {
      const { data, files } = (e as CustomEvent<{ data: Shared; files: File[] }>).detail;
      void importShared(workspaceId, data, files);
    };
    window.addEventListener("nodra-share-files", test);
    const off = () => window.removeEventListener("nodra-share-files", test);
    const d = sharedFromUrl(window.location.search);
    if (d && !sessionStorage.getItem("nodra-shared-seen:" + window.location.search)) {
      sessionStorage.setItem("nodra-shared-seen:" + window.location.search, "1");
      window.history.replaceState(null, "", window.location.pathname);
      void importShared(workspaceId, d, []);
    }
    return off;
  }, [workspaceId]);
}
