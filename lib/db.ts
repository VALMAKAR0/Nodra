import Dexie, { type Table } from "dexie";
import type { ImageEdit } from "@/lib/imageEdit";

export type PageKind = "text" | "freehand" | "drawing" | "mindmap" | "report";

type Base = {
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type Workspace = Base & { name: string; order: number };

export type Folder = Base & {
  workspace_id: string;
  parent_id: string | null;
  name: string;
  order?: number;
  /** Bereich: oberste Ebene, fasst Ordner zusammen (Seitenleiste, Startseite) */
  area?: boolean;
  /** Farbe des Bereichs */
  color?: string;
};

/** Aufgabe aus einer Checkliste (i = Reihenfolge im Text, raw = Text mit @-Fälligkeit, due = aufgelöstes Datum) */
export type TaskRef = { i: number; raw: string; done: boolean; due?: string };

export type Page = Base & {
  workspace_id: string;
  title: string;
  kind: PageKind;
  favorite: boolean;
  order: number;
  seed?: "welcome";
  seedDoc?: unknown;
  preview?: string;
  thumb?: string;
  folder_id?: string | null;
  tags?: string[];
  htags?: string[];
  links?: string[];
  text?: string;
  /** Aufgaben (Checklisten) der Seite, für die Sammlung auf der Startseite */
  tasks?: TaskRef[];
  /** Tagesseite: Datum „JJJJ-MM-TT“ */
  daily?: string;
  /** Notiz: eigene Art von Seite für Kurzes, mit eigenem Icon; im Bereich „Notizen“ */
  note?: boolean;
  /** Notiz: Titel kommt aus der ersten Zeile (aus, sobald man einen eigenen setzt) */
  autoTitle?: boolean;
  archived_at?: number | null;
  /** Blattvorlage der Textseite */
  sheet?: { bg?: "blank" | "lines" | "grid" | "dots"; paged?: boolean };
};

export type Doc = { page_id: string; update: Uint8Array; updated_at: number };

export type Attachment = Base & { name: string; mime: string; size: number; blob: Blob; original?: Blob; edit?: ImageEdit; /** Seite, in der er eingefügt wurde */ page?: string };

export type Meta = { key: string; value: string };

/** Berichtsheft: ein Eintrag pro Tag (id = Seite:Datum) */
export type ReportPlace = "betrieb" | "schule" | "ueb" | "frei" | "krank";
export type ReportDay = { id: string; page_id: string; date: string; place: ReportPlace; hours: number | null; text: string; updated_at: number };
/** Berichtsheft: eine Woche (id = Seite:Montag) mit Status und Wochenbericht */
export type ReportWeekState = "offen" | "fertig" | "abgegeben";
export type ReportWeek = { id: string; page_id: string; week: string; state: ReportWeekState; summary: string; submitted_at?: number; updated_at: number };

/** Gespeicherter Stand einer Seite (Seitenverlauf) */
export type Version = { id: string; page_id: string; created_at: number; update: Uint8Array; words: number; preview: string; text?: string; reason: "auto" | "manual" | "restore" };

class NodraDB extends Dexie {
  workspaces!: Table<Workspace, string>;
  pages!: Table<Page, string>;
  meta!: Table<Meta, string>;
  docs!: Table<Doc, string>;
  attachments!: Table<Attachment, string>;
  folders!: Table<Folder, string>;
  versions!: Table<Version, string>;
  reportDays!: Table<ReportDay, string>;
  reportWeeks!: Table<ReportWeek, string>;

  constructor() {
    super("nodra");
    this.version(1).stores({
      workspaces: "id, order",
      pages: "id, workspace_id, order",
      meta: "key",
    });
    this.version(2)
      .stores({ docs: "page_id" })
      .upgrade((tx) =>
        tx
          .table("pages")
          .toCollection()
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .modify((p: any) => {
            if (p.demo) p.seed = "welcome";
            delete p.demo;
          }),
      );
    this.version(3).stores({ attachments: "id" });
    this.version(4).stores({ folders: "id, workspace_id", pages: "id, workspace_id, order, *links" });
    this.version(5).stores({ versions: "id, page_id, created_at" });
    this.version(6).stores({ reportDays: "id, page_id, date", reportWeeks: "id, page_id, week" });
  }
}

export const db = new NodraDB();
