import Dexie, { type Table } from "dexie";

export type PageKind = "text" | "freehand" | "drawing" | "mindmap";

type Base = {
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type Workspace = Base & { name: string; order: number };

export type Page = Base & {
  workspace_id: string;
  title: string;
  kind: PageKind;
  favorite: boolean;
  order: number;
  demo?: boolean;
};

export type Meta = { key: string; value: string };

class NodraDB extends Dexie {
  workspaces!: Table<Workspace, string>;
  pages!: Table<Page, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super("nodra");
    this.version(1).stores({
      workspaces: "id, order",
      pages: "id, workspace_id, order",
      meta: "key",
    });
  }
}

export const db = new NodraDB();
