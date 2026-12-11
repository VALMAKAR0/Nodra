// KI-Einstellungen: nur auf diesem Gerät (localStorage), der API-Schlüssel nie in Sicherungen
export type Provider = "bruecke" | "lokal" | "api";
export type Scope = "auswahl" | "seite";
export type LocalSize = "klein" | "mittel" | "gross";
export type ApiModel = "claude-haiku-5-5" | "claude-sonnet-5-5" | "claude-opus-5-5";
export type AiSettings = { provider: Provider; scope: Scope; local: LocalSize; model: ApiModel; askCost: boolean };

const KEY = "nodra-ai";
const KEY_API = "nodra-ai-key";

export const DEFAULT_AI: AiSettings = { provider: "bruecke", scope: "auswahl", local: "mittel", model: "claude-haiku-5-5", askCost: true };

export function loadAi(): AiSettings {
  try {
    return { ...DEFAULT_AI, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<AiSettings>) };
  } catch {
    return DEFAULT_AI;
  }
}

export function saveAi(s: AiSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export const apiKey = () => {
  try {
    return localStorage.getItem(KEY_API) ?? "";
  } catch {
    return "";
  }
};
export const setApiKey = (k: string) => {
  try {
    if (k) localStorage.setItem(KEY_API, k.trim());
    else localStorage.removeItem(KEY_API);
  } catch {}
};

export const PROVIDERS: { id: Provider; label: string; hint: string }[] = [
  { id: "bruecke", label: "Claude-App (dein Abo)", hint: "Nodra baut die Anfrage, du schickst sie an die Claude-App und kopierst die Antwort zurück. Kostet nichts extra." },
  { id: "lokal", label: "Auf dem Gerät", hint: "Ein kleines offenes Modell läuft offline auf dem Tablet. Kostenlos, aber schwächer und je nach Gerät langsam." },
  { id: "api", label: "Claude API", hint: "Direkt mit eigenem API-Schlüssel. Beste Qualität ohne Umweg, kostet pro Anfrage (Guthaben auf console.anthropic.com)." },
];

/** Preise in US-Dollar je 1 Mio. Tokens (Stand Dezember 2026, Haiku bis 100 000 Tokens) */
export const API_MODELS: { id: ApiModel; label: string; inp: number; out: number }[] = [
  { id: "claude-haiku-5-5", label: "Haiku 5.5 (schnell, sehr günstig)", inp: 0.1, out: 0.5 },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5 (besser, teurer)", inp: 2, out: 10 },
  { id: "claude-opus-5-5", label: "Opus 5.5 (am besten, am teuersten)", inp: 4, out: 20 },
];

export const LOCAL_MODELS: Record<LocalSize, { label: string; f16: string; f32: string; dl: string; hint: string }> = {
  klein: { label: "Klein", f16: "Qwen3.5-0.8B-q4f16_1-MLC", f32: "Qwen3.5-0.8B-q4f32_1-MLC", dl: "etwa 0,5 GB", hint: "Schnell, für kurze Zusammenfassungen und Tags" },
  mittel: { label: "Mittel", f16: "Qwen3.5-2B-q4f16_1-MLC", f32: "Qwen3.5-2B-q4f32_1-MLC", dl: "etwa 1,3 GB", hint: "Guter Kompromiss, auch Lernkarten und Quiz" },
  gross: { label: "Groß", f16: "Qwen3.5-4B-q4f16_1-MLC", f32: "Qwen3.5-4B-q4f32_1-MLC", dl: "etwa 2,5 GB", hint: "Beste Qualität auf dem Gerät, braucht ein starkes Tablet" },
};

/** grobe Tokenzahl für die Kostenschätzung (deutsch: etwa 3,5 Zeichen je Token) */
export const estTokens = (s: string) => Math.ceil(s.length / 3.5);

export function costCents(model: ApiModel, inTok: number, outTok: number) {
  const m = API_MODELS.find((x) => x.id === model) ?? API_MODELS[0]!;
  return ((inTok * m.inp + outTok * m.out) / 1e6) * 100;
}

export const fmtCents = (c: number) => (c < 0.01 ? "unter 0,01 Cent" : c < 1 ? `etwa ${c.toFixed(2).replace(".", ",")} Cent` : `etwa ${c.toFixed(1).replace(".", ",")} Cent`) + " (USD)";
