import { apiKey, LOCAL_MODELS, type ApiModel, type LocalSize } from "./settings";

// Anfragen ausführen: Claude API oder Modell auf dem Gerät (WebLLM, WebGPU)
export type Prompt = { system: string; user: string; maxTokens: number };
export type Usage = { inTok: number; outTok: number };

export async function runApi(p: Prompt, model: ApiModel, signal?: AbortSignal): Promise<{ text: string; usage: Usage }> {
  const key = apiKey();
  if (!key) throw new Error("Kein API-Schlüssel eingetragen (Einstellungen → KI).");
  let r: Response;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({ model, max_tokens: p.maxTokens, system: p.system, messages: [{ role: "user", content: p.user }] }),
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("Keine Verbindung zur Claude API. Bist du online?");
  }
  const j = (await r.json().catch(() => ({}))) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string; type?: string } };
  if (!r.ok) {
    const msg = j.error?.message ?? `Fehler ${r.status}`;
    if (r.status === 401) throw new Error("Der API-Schlüssel stimmt nicht.");
    if (r.status === 402 || /credit|balance/i.test(msg)) throw new Error("Kein Guthaben mehr auf dem API-Konto.");
    if (r.status === 429) throw new Error("Zu viele Anfragen, kurz warten.");
    throw new Error("Claude API: " + msg);
  }
  const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  return { text, usage: { inTok: j.usage?.input_tokens ?? 0, outTok: j.usage?.output_tokens ?? 0 } };
}

// ——— Modell auf dem Gerät ———
type Engine = {
  chat: { completions: { create: (r: unknown) => Promise<{ choices: { message: { content: string | null } }[]; usage?: { prompt_tokens: number; completion_tokens: number } }> } };
  interruptGenerate: () => void;
  unload: () => Promise<void>;
};
let engine: { id: string; e: Engine } | null = null;
let loading: Promise<Engine> | null = null;

export type GpuInfo = { ok: boolean; f16: boolean; why?: string };

export async function gpuInfo(): Promise<GpuInfo> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string> } | null> } }).gpu;
  if (!gpu) return { ok: false, f16: false, why: "Dieses Gerät oder dieser Browser kann kein WebGPU. Die KI auf dem Gerät braucht es." };
  try {
    const a = await gpu.requestAdapter();
    if (!a) return { ok: false, f16: false, why: "Keine passende Grafikeinheit gefunden (WebGPU)." };
    return { ok: true, f16: a.features.has("shader-f16") };
  } catch {
    return { ok: false, f16: false, why: "WebGPU ließ sich nicht starten." };
  }
}

export async function localModelId(size: LocalSize) {
  const g = await gpuInfo();
  return g.f16 ? LOCAL_MODELS[size].f16 : LOCAL_MODELS[size].f32;
}

export async function localCached(size: LocalSize): Promise<boolean> {
  try {
    const { hasModelInCache } = await import("@mlc-ai/web-llm");
    return await hasModelInCache(await localModelId(size));
  } catch {
    return false;
  }
}

export async function localDelete(size: LocalSize) {
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  const id = await localModelId(size);
  if (engine?.id === id) {
    await engine.e.unload().catch(() => {});
    engine = null;
  }
  await deleteModelAllInfoInCache(id);
}

/** Modell laden (beim ersten Mal herunterladen); progress 0…1 mit Text */
export async function localEngine(size: LocalSize, progress?: (p: number, text: string) => void): Promise<Engine> {
  const fake = (window as Window & { __nodraFakeLLM?: Engine }).__nodraFakeLLM;
  if (fake) return fake;
  const g = await gpuInfo();
  if (!g.ok) throw new Error(g.why);
  const id = g.f16 ? LOCAL_MODELS[size].f16 : LOCAL_MODELS[size].f32;
  if (engine?.id === id) return engine.e;
  if (loading) return loading;
  loading = (async () => {
    if (engine) await engine.e.unload().catch(() => {});
    engine = null;
    const { CreateMLCEngine } = await import("@mlc-ai/web-llm");
    const e = (await CreateMLCEngine(id, {
      initProgressCallback: (r: { progress: number; text: string }) => progress?.(r.progress, germanProgress(r.text, r.progress)),
    })) as unknown as Engine;
    engine = { id, e };
    return e;
  })();
  try {
    return await loading;
  } catch (err) {
    const m = String((err as Error)?.message ?? err);
    if (/memory|OOM|allocate/i.test(m)) throw new Error("Zu wenig Grafikspeicher für dieses Modell. Nimm „Klein“.");
    if (/fetch|network|Failed to fetch/i.test(m)) throw new Error("Download fehlgeschlagen. Für den ersten Start braucht es Internet.");
    throw new Error("Das Modell ließ sich nicht starten: " + m.slice(0, 160));
  } finally {
    loading = null;
  }
}

const germanProgress = (t: string, p: number) =>
  /fetch|download|Loading model from cache|param/i.test(t)
    ? /cache/i.test(t)
      ? `Lade Modell aus dem Speicher … ${Math.round(p * 100)} %`
      : `Lade Modell herunter … ${Math.round(p * 100)} %`
    : /shader|compil|gpu/i.test(t)
      ? "Bereite die Grafikeinheit vor …"
      : `Startet … ${Math.round(p * 100)} %`;

export async function runLocal(p: Prompt, size: LocalSize, progress?: (p: number, text: string) => void): Promise<{ text: string; usage: Usage }> {
  const e = await localEngine(size, progress);
  progress?.(1, "Schreibt …");
  const r = await e.chat.completions.create({
    messages: [
      { role: "system", content: p.system },
      { role: "user", content: p.user },
    ],
    max_tokens: p.maxTokens,
    temperature: 0.3,
    extra_body: { enable_thinking: false },
  });
  return { text: r.choices[0]?.message.content ?? "", usage: { inTok: r.usage?.prompt_tokens ?? 0, outTok: r.usage?.completion_tokens ?? 0 } };
}

export function stopLocal() {
  engine?.e.interruptGenerate();
}
