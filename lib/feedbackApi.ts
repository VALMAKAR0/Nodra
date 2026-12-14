/**
 * Rückmeldungen zu uns schicken. Ein einfacher POST an die Supabase-Schnittstelle, ohne SDK,
 * damit die App nicht größer wird. Der Schlüssel ist der öffentliche („publishable“) Schlüssel:
 * Er darf nur Einträge anlegen, lesen kann ihn niemand (siehe Tabelle `feedback`, Zeilen-Sicherheit).
 */
const URL = "https://tqiymwcjchizslknctmi.supabase.co/rest/v1/feedback";
const KEY = "sb_publishable_EGpJWfQznXWRTFqIwn3AJw_pEIjHHjh";

export type FeedbackPayload = {
  kind: "fehler" | "vorschlag";
  title: string;
  body: string;
  priority?: "nice" | "wichtig";
  app_version: string;
  device?: string;
  log?: string;
};

/** zufällige, anonyme Kennung dieser Installation, damit zusammengehörige Meldungen erkennbar sind */
export function installId(): string {
  try {
    let id = localStorage.getItem("nodra-install-id");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("nodra-install-id", id);
    }
    return id;
  } catch {
    return "";
  }
}

export async function sendFeedback(p: FeedbackPayload): Promise<void> {
  const clip = (s: string | undefined, n: number) => (s ? s.slice(0, n) : undefined);
  const res = await fetch(URL, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({
      kind: p.kind,
      title: p.title.slice(0, 200),
      body: p.body.slice(0, 8000),
      priority: p.priority,
      app_version: clip(p.app_version, 20),
      device: clip(p.device, 2000),
      log: clip(p.log, 4000),
      install_id: installId(),
    }),
  });
  if (!res.ok) throw new Error(res.status === 400 ? "Die Rückmeldung ist zu lang oder unvollständig." : "Senden hat nicht geklappt.");
}
