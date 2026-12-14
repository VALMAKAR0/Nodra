/** Letzte Fehler dieser Sitzung (nur im Speicher), für die Rückmeldung */
type Entry = { t: number; msg: string };
const buf: Entry[] = [];
let on = false;

const push = (msg: string) => {
  buf.push({ t: Date.now(), msg: msg.slice(0, 300) });
  if (buf.length > 20) buf.shift();
};

export function initErrorLog() {
  if (on || typeof window === "undefined") return;
  on = true;
  window.addEventListener("error", (e) => push(e.message || "Fehler"));
  window.addEventListener("unhandledrejection", (e) => push("Abgelehnt: " + String((e.reason as Error | undefined)?.message ?? e.reason)));
}

export const recentErrors = () => buf.map((e) => `${new Date(e.t).toLocaleTimeString("de-DE")} ${e.msg}`);
