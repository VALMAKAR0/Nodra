import Dexie, { type Table } from "dexie";
import type { ImageEdit } from "@/lib/imageEdit";

export type PageKind = "text" | "freehand" | "drawing" | "mindmap";

type Base = {
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type Workspace = Base & { name: string; order: number };

export type Folder = Base & { workspace_id: string; parent_id: string | null; name: string };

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
  archived_at?: number | null;
};

export type Doc = { page_id: string; update: Uint8Array; updated_at: number };

export type Attachment = Base & { name: string; mime: string; size: number; blob: Blob; original?: Blob; edit?: ImageEdit };

export type Meta = { key: string; value: string };

class NodraDB extends Dexie {
  workspaces!: Table<Workspace, string>;
  pages!: Table<Page, string>;
  meta!: Table<Meta, string>;
  docs!: Table<Doc, string>;
  attachments!: Table<Attachment, string>;
  folders!: Table<Folder, string>;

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
  }
}

export const db = new NodraDB();
