import { Capacitor } from "@capacitor/core";

export const TOP_EXTRA = [0, 8, 16, 24, 32] as const;

export function readTopExtra(): number {
  try {
    const v = Number(localStorage.getItem("nodra-topgap"));
    return Number.isFinite(v) && v >= 0 && v <= 48 ? v : 0;
  } catch {
    return 0;
  }
}

export function setTopExtra(px: number) {
  try {
    localStorage.setItem("nodra-topgap", String(px));
  } catch {}
  document.documentElement.style.setProperty("--top-extra", `${px}px`);
}

function measure(): number {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;height:max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))";
  document.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h;
}

// Android ab 15 zeichnet randlos; meldet die WebView keinen Abstand, nehmen wir die übliche Statusleistenhöhe
export function setupInsets() {
  const root = document.documentElement.style;
  root.setProperty("--top-extra", `${readTopExtra()}px`);
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return () => {};
  const check = () => root.setProperty("--top-fallback", measure() > 0 ? "0px" : "28px");
  check();
  const t = setTimeout(check, 800);
  window.addEventListener("resize", check);
  return () => {
    clearTimeout(t);
    window.removeEventListener("resize", check);
  };
}
