import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { create } from "zustand";
import { APP_VERSION } from "@/lib/version";

export type Note = { version: string; date: string; notes: string[] };
export type Latest = { version: string; build: number; apk: string; date: string; history: Note[] };

type NodraUpdatePlugin = {
  install(o: { url: string }): Promise<{ started: boolean; needsPermission?: boolean }>;
  addListener(ev: "progress", cb: (e: { p: number }) => void): Promise<PluginListenerHandle>;
};

const NodraUpdate = registerPlugin<NodraUpdatePlugin>("NodraUpdate");

const REPO = process.env.NEXT_PUBLIC_RELEASES_REPO ?? "";

export const releasesUrl = REPO ? `https://github.com/${REPO}/releases` : "";

export function newer(a: string, b: string) {
  const pa = a.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

type UpdateState = {
  status: "idle" | "checking" | "ok" | "error" | "off";
  latest: Latest | null;
  newer: boolean;
  dismissed: boolean;
  progress: number | null;
  installError: string | null;
  check: (manual?: boolean) => Promise<void>;
  dismiss: () => void;
  install: () => Promise<void>;
};

const native = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export const useUpdate = create<UpdateState>((set, get) => ({
  status: REPO && typeof window !== "undefined" && native() ? "idle" : "off",
  latest: null,
  newer: false,
  dismissed: false,
  progress: null,
  installError: null,
  check: async () => {
    if (!REPO || !native() || get().status === "checking") return;
    set({ status: "checking" });
    try {
      const r = await fetch(`https://raw.githubusercontent.com/${REPO}/releases/latest.json?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const latest = (await r.json()) as Latest;
      set({ status: "ok", latest, newer: newer(latest.version, APP_VERSION) });
    } catch {
      set({ status: "error" });
    }
  },
  dismiss: () => set({ dismissed: true }),
  install: async () => {
    const l = get().latest;
    if (!l) return;
    set({ progress: 0, installError: null });
    let sub: PluginListenerHandle | null = null;
    try {
      sub = await NodraUpdate.addListener("progress", (e) => set({ progress: e.p }));
      const res = await NodraUpdate.install({ url: l.apk });
      if (res.needsPermission) set({ progress: null, installError: "Erlaube Nodra in den Android-Einstellungen, Apps zu installieren, und tippe dann noch einmal auf Installieren." });
    } catch {
      set({ progress: null });
      openExternal(l.apk);
    } finally {
      void sub?.remove();
    }
  },
}));

export function openExternal(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function notesSince(l: Latest, from: string): Note[] {
  const list = l.history.filter((n) => newer(n.version, from));
  return list.length ? list : l.history.slice(0, 1);
}
