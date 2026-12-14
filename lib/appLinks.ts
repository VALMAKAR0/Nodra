"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { openDay } from "@/lib/daily";
import { quickNote } from "@/lib/quickNote";
import { newPageAndOpen } from "@/lib/uiActions";

// Verknüpfungen auf dem Android-Icon (langer Druck): nodra://quick, nodra://new, nodra://today

export type AppLink = "quick" | "new" | "today";

export function parseLink(url: string): AppLink | null {
  const m = /^nodra:\/\/\/?([a-z]+)/i.exec(url.trim());
  const k = m?.[1]?.toLowerCase();
  return k === "quick" || k === "new" || k === "today" ? k : null;
}

export async function runLink(link: AppLink, workspaceId: string) {
  if (link === "quick") await quickNote(workspaceId);
  else if (link === "today") await openDay(workspaceId);
  else await newPageAndOpen(workspaceId, "text", "Neue Seite", null);
}

/** Nimmt Verknüpfungen an: beim Start (kalt) und wenn die App schon läuft */
export function useAppLinks(workspaceId: string | undefined) {
  useEffect(() => {
    if (!workspaceId) return;
    if (!Capacitor.isNativePlatform()) {
      // installierte Web-App: Verknüpfungen aus dem Manifest (/?quick, /?new, /?today)
      const q = new URLSearchParams(window.location.search);
      const l: AppLink | null = q.has("quick") ? "quick" : q.has("new") ? "new" : q.has("today") ? "today" : null;
      if (l && !sessionStorage.getItem("nodra-launch-link")) {
        sessionStorage.setItem("nodra-launch-link", "1");
        window.history.replaceState(null, "", window.location.pathname);
        void runLink(l, workspaceId);
      }
      return;
    }
    let off: (() => void) | undefined;
    let dead = false;
    void import("@capacitor/app").then(async ({ App }) => {
      if (dead) return;
      const h = await App.addListener("appUrlOpen", ({ url }) => {
        const l = parseLink(url);
        if (l) void runLink(l, workspaceId);
      });
      off = () => void h.remove();
      if (dead) return off();
      const launch = await App.getLaunchUrl();
      const l = launch?.url ? parseLink(launch.url) : null;
      // der Startlink gilt nur einmal, nicht bei jedem Neuaufbau der Seite
      if (l && !sessionStorage.getItem("nodra-launch-link")) {
        sessionStorage.setItem("nodra-launch-link", "1");
        void runLink(l, workspaceId);
      }
    });
    return () => {
      dead = true;
      off?.();
    };
  }, [workspaceId]);
}
