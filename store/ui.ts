import { create } from "zustand";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { pages } from "@/lib/sampleData";

export type View = "library" | "editor" | "search" | "trash" | "archive";
export type Mode = "schreiben" | "freihand" | "zeichnen";
export type Theme = "light" | "dark" | "system";
export type Dialog = null | "palette" | "settings" | "export" | "import" | "share";
export type Panel = null | "ai" | "history";
export type SettingsTab = "erscheinung" | "editor" | "ki" | "daten" | "ueber";

type UiState = {
  view: View;
  pageId: string;
  mode: Mode;
  ribbonOpen: boolean;
  layout: "cards" | "list";
  theme: Theme;
  sidebarOpen: boolean;
  dialog: Dialog;
  panel: Panel;
  query: string;
  settingsTab: SettingsTab;
  installDismissed: boolean;
  feature: { key: FeatureKey; trigger: HTMLElement | null } | null;
  setView: (v: View) => void;
  openPage: (id: string) => void;
  setMode: (m: Mode) => void;
  toggleRibbon: () => void;
  setLayout: (l: "cards" | "list") => void;
  setTheme: (t: Theme) => void;
  setSidebarOpen: (o: boolean) => void;
  setDialog: (d: Dialog) => void;
  setPanel: (p: Panel) => void;
  setQuery: (q: string) => void;
  setSettingsTab: (t: SettingsTab) => void;
  dismissInstall: () => void;
  openFeature: (key: FeatureKey, trigger: HTMLElement | null) => void;
  closeFeature: () => void;
};

const modeForKind = (kind: string): Mode =>
  kind === "freehand" ? "freihand" : kind === "drawing" ? "zeichnen" : "schreiben";

export const useUi = create<UiState>((set) => ({
  view: "library",
  pageId: "p1",
  mode: "schreiben",
  ribbonOpen: true,
  layout: "cards",
  theme: "system",
  sidebarOpen: false,
  dialog: null,
  panel: null,
  query: "",
  settingsTab: "erscheinung",
  installDismissed: false,
  feature: null,
  setView: (view) => set({ view, sidebarOpen: false, panel: null }),
  openPage: (id) => {
    const page = pages.find((p) => p.id === id);
    set({
      view: "editor",
      pageId: id,
      mode: modeForKind(page?.kind ?? "text"),
      ribbonOpen: true,
      sidebarOpen: false,
      dialog: null,
      panel: null,
    });
  },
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
  setDialog: (dialog) => set({ dialog, feature: null }),
  setPanel: (panel) => set({ panel, sidebarOpen: false }),
  setQuery: (query) => set({ query }),
  setSettingsTab: (settingsTab) => set({ settingsTab }),
  dismissInstall: () => set({ installDismissed: true }),
  openFeature: (key, trigger) => set({ feature: { key, trigger } }),
  closeFeature: () => set({ feature: null }),
}));
