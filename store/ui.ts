import { create } from "zustand";
import type { FeatureKey } from "@/lib/plannedFeatures";
import type { PageKind } from "@/lib/db";

export type View = "library" | "notes" | "editor" | "search" | "trash" | "archive" | "tools" | "graph";
export type Mode = "schreiben" | "freihand" | "zeichnen";
export type Theme = "light" | "dark" | "system";
export type Dialog = null | "palette" | "settings" | "export" | "import" | "share" | "rename" | "move" | "newWorkspace" | "emptyTrash" | "link" | "formula" | "imageEdit" | "update" | "whatsnew" | "feedback" | "workspace" | "folder" | "tags" | "profile" | "area";
export type Panel = null | "ai" | "history" | "outline";
export type SettingsTab = "erscheinung" | "start" | "ordnung" | "editor" | "ki" | "daten" | "ueber" | "tasten";

type UiState = {
  view: View;
  pageId: string | null;
  /** Zähler, damit eine Seite nach dem Wiederherstellen neu geladen wird */
  docRev: number;
  bumpDoc: () => void;
  mode: Mode;
  ribbonOpen: boolean;
  layout: "cards" | "list";
  theme: Theme;
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  /** Fokusmodus: nur der Text, Leisten und Seitenleiste ausgeblendet */
  focus: boolean;
  setFocus: (on: boolean) => void;
  spellcheck: boolean;
  paper: boolean;
  folderId: string | null;
  tag: string | null;
  /** Mehrfachauswahl in der Bibliothek */
  picking: boolean;
  pickPages: string[];
  pickFolders: string[];
  dialog: Dialog;
  dialogTarget: string | null;
  focusTitle: boolean;
  /** Beim Öffnen gleich in den Text schreiben (neue Notiz) */
  focusBody: boolean;
  /** Zweite Seite im geteilten Bild (eigenes Fenster neben dem Text) */
  splitId: string | null;
  setSplit: (id: string | null) => void;
  /** Bild, das neben der offenen Seite steht (statt einer zweiten Seite) */
  beside: { att: string; ann: string | null } | null;
  setBeside: (b: { att: string; ann: string | null } | null) => void;
  panel: Panel;
  query: string;
  settingsTab: SettingsTab;
  /** wahr, wenn ein bestimmter Bereich gewünscht wurde (am Handy direkt dorthin) */
  settingsJump: boolean;
  installDismissed: boolean;
  feature: { key: FeatureKey; trigger: HTMLElement | null } | null;
  setView: (v: View) => void;
  openPage: (id: string, kind: PageKind, opts?: { focusTitle?: boolean; focusBody?: boolean }) => void;
  setMode: (m: Mode) => void;
  toggleRibbon: () => void;
  setLayout: (l: "cards" | "list") => void;
  setTheme: (t: Theme) => void;
  setSidebarOpen: (o: boolean) => void;
  setSidebarCollapsed: (c: boolean) => void;
  setSpellcheck: (on: boolean) => void;
  setPaper: (on: boolean) => void;
  openFolder: (id: string | null) => void;
  setTag: (t: string | null) => void;
  setPicking: (on: boolean) => void;
  togglePick: (kind: "page" | "folder", id: string) => void;
  clearPick: () => void;
  setDialog: (d: Dialog, target?: string | null) => void;
  setPanel: (p: Panel) => void;
  setQuery: (q: string) => void;
  setSettingsTab: (t: SettingsTab) => void;
  dismissInstall: () => void;
  clearFocusTitle: () => void;
  openFeature: (key: FeatureKey, trigger: HTMLElement | null) => void;
  closeFeature: () => void;
};

const modeForKind = (kind: PageKind): Mode =>
  kind === "freehand" ? "freihand" : kind === "drawing" ? "zeichnen" : "schreiben";

export const useUi = create<UiState>((set) => ({
  view: "library",
  pageId: null,
  docRev: 0,
  bumpDoc: () => set((s) => ({ docRev: s.docRev + 1 })),
  mode: "schreiben",
  ribbonOpen: true,
  layout: "cards",
  theme: "dark",
  sidebarOpen: false,
  sidebarCollapsed: false,
  focus: false,
  setFocus: (focus) => set({ focus, ...(focus ? { sidebarOpen: false, panel: null } : {}) }),
  spellcheck: true,
  paper: false,
  folderId: null,
  tag: null,
  dialog: null,
  dialogTarget: null,
  focusTitle: false,
  focusBody: false,
  splitId: null,
  setSplit: (splitId) => set({ splitId, beside: null }),
  beside: null,
  setBeside: (beside) => set(beside ? { beside, splitId: null } : { beside }),
  panel: null,
  query: "",
  settingsTab: "erscheinung",
  settingsJump: false,
  installDismissed: false,
  feature: null,
  setView: (view) => set({ view, sidebarOpen: false, panel: null, focus: false }),
  openPage: (id, kind, opts) =>
    set({
      view: "editor",
      pageId: id,
      mode: modeForKind(kind),
      ribbonOpen: true,
      sidebarOpen: false,
      dialog: null,
      dialogTarget: null,
      panel: null,
      focusTitle: opts?.focusTitle ?? false,
      focusBody: opts?.focusBody ?? false,
    }),
  setMode: (mode) => set((s) => ({ mode, ribbonOpen: s.mode === mode ? !s.ribbonOpen : true })),
  toggleRibbon: () => set((s) => ({ ribbonOpen: !s.ribbonOpen })),
  setLayout: (layout) => set({ layout }),
  setTheme: (theme) => {
    set({ theme });
    try {
      localStorage.setItem("nodra-theme", theme);
    } catch {}
  },
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setSidebarCollapsed: (sidebarCollapsed) => {
    set({ sidebarCollapsed });
    try {
      localStorage.setItem("nodra-sidebar", sidebarCollapsed ? "collapsed" : "open");
    } catch {}
  },
  setSpellcheck: (spellcheck) => {
    set({ spellcheck });
    try {
      localStorage.setItem("nodra-spell", spellcheck ? "on" : "off");
    } catch {}
  },
  setPaper: (paper) => {
    set({ paper });
    try {
      localStorage.setItem("nodra-paper", paper ? "on" : "off");
    } catch {}
  },
  openFolder: (folderId) => set({ folderId, view: "library", tag: null, sidebarOpen: false, panel: null }),
  setTag: (tag) => set({ tag, view: "library", sidebarOpen: false, panel: null }),
  picking: false,
  pickPages: [],
  pickFolders: [],
  setPicking: (on) => set(on ? { picking: true } : { picking: false, pickPages: [], pickFolders: [] }),
  togglePick: (kind, id) =>
    set((s) => {
      const k = kind === "page" ? "pickPages" : "pickFolders";
      const l = s[k];
      return { picking: true, [k]: l.includes(id) ? l.filter((x) => x !== id) : [...l, id] } as Partial<UiState>;
    }),
  clearPick: () => set({ picking: false, pickPages: [], pickFolders: [] }),
  setDialog: (dialog, target = null) => set({ dialog, dialogTarget: target, feature: null }),
  setPanel: (panel) => set({ panel, sidebarOpen: false }),
  setQuery: (query) => set({ query }),
  setSettingsTab: (settingsTab) => set({ settingsTab, settingsJump: true }),
  dismissInstall: () => set({ installDismissed: true }),
  clearFocusTitle: () => set({ focusTitle: false }),
  openFeature: (key, trigger) => set({ feature: { key, trigger } }),
  closeFeature: () => set({ feature: null }),
}));
