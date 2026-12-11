// KI-Aufgaben: Anfrage bauen und Antwort auslesen. Gleich für alle Wege (Claude-App, Gerät, API).
export type TaskId = "zusammenfassen" | "verbessern" | "vereinfachen" | "erklaeren" | "uebersetzen" | "lernkarten" | "quiz" | "tags" | "mindmap" | "frage";
export type Card = { f: string; a: string };
export type QuizQ = { q: string; o: string[]; r: number; w?: string };
export type MindTree = { t: string; c?: MindTree[] };
export type Result =
  | { kind: "text"; text: string; replace: boolean }
  | { kind: "cards"; cards: Card[] }
  | { kind: "quiz"; qs: QuizQ[] }
  | { kind: "tags"; tags: string[] }
  | { kind: "mind"; tree: MindTree };

export const TASKS: { id: TaskId; label: string; hint: string; out: Result["kind"]; replace?: boolean }[] = [
  { id: "zusammenfassen", label: "Zusammenfassen", hint: "Das Wichtigste in Stichpunkten", out: "text" },
  { id: "verbessern", label: "Verbessern", hint: "Rechtschreibung, Grammatik, klarer", out: "text", replace: true },
  { id: "vereinfachen", label: "Einfacher", hint: "Leichter verständlich", out: "text", replace: true },
  { id: "erklaeren", label: "Erklären", hint: "Begriffe und Zusammenhänge", out: "text" },
  { id: "uebersetzen", label: "Englisch", hint: "Ins Englische übersetzen", out: "text", replace: true },
  { id: "lernkarten", label: "Lernkarten", hint: "Frage und Antwort zum Aufklappen", out: "cards" },
  { id: "quiz", label: "Quiz", hint: "Fragen mit vier Antworten und Lösung", out: "quiz" },
  { id: "tags", label: "Tags", hint: "Passende Tags vorschlagen", out: "tags" },
  { id: "mindmap", label: "Mindmap", hint: "Notiz als Mindmap", out: "mind" },
];

const SYS =
  "Du hilfst einem Auszubildenden (Tischler, Berufsschule) mit seinen Notizen. Antworte immer auf Deutsch mit echten Umlauten, sachlich und knapp. Erfinde keine Fakten; wenn etwas im Text fehlt, lass es weg.";

const JSON_RULE = "Antworte NUR mit gültigem JSON, ohne Erklärung davor oder danach, ohne Markdown-Codeblock.";

export function buildPrompt(id: TaskId, text: string, extra = ""): { system: string; user: string; maxTokens: number } {
  const src = `\n\n<notiz>\n${text.trim()}\n</notiz>`;
  switch (id) {
    case "zusammenfassen":
      return { system: SYS, user: "Fasse die Notiz in 3 bis 7 kurzen Stichpunkten zusammen. Nur die Stichpunkte, jeder beginnt mit „- “." + src, maxTokens: 700 };
    case "verbessern":
      return { system: SYS, user: "Verbessere Rechtschreibung, Grammatik und Ausdruck der Notiz. Inhalt, Fachbegriffe und Aufbau bleiben gleich. Gib nur den verbesserten Text zurück." + src, maxTokens: 2000 };
    case "vereinfachen":
      return { system: SYS, user: "Schreibe die Notiz einfacher und leichter verständlich, kurze Sätze, Fachbegriffe bleiben, werden aber kurz erklärt. Gib nur den neuen Text zurück." + src, maxTokens: 2000 };
    case "erklaeren":
      return { system: SYS, user: "Erkläre die wichtigsten Begriffe und Zusammenhänge der Notiz verständlich, wie für die Prüfungsvorbereitung. Höchstens 200 Wörter." + src, maxTokens: 900 };
    case "uebersetzen":
      return { system: SYS, user: "Übersetze die Notiz ins Englische. Gib nur die Übersetzung zurück." + src, maxTokens: 2000 };
    case "lernkarten":
      return { system: SYS, user: `Erstelle 5 bis 12 Lernkarten aus der Notiz. Jede Karte: kurze Frage, knappe Antwort. ${JSON_RULE} Format: [{"f":"Frage","a":"Antwort"}]` + src, maxTokens: 1600 };
    case "quiz":
      return { system: SYS, user: `Erstelle 4 bis 8 Prüfungsfragen aus der Notiz mit je 4 Antworten, genau eine richtig. "r" ist der Index der richtigen Antwort (0 bis 3), "w" eine kurze Begründung. ${JSON_RULE} Format: [{"q":"Frage","o":["A","B","C","D"],"r":0,"w":"Warum"}]` + src, maxTokens: 2000 };
    case "tags":
      return { system: SYS, user: `Schlage 3 bis 6 kurze Tags für die Notiz vor, kleingeschrieben, ohne #, ein Wort oder mit Bindestrich. ${JSON_RULE} Format: ["tag1","tag2"]` + src, maxTokens: 200 };
    case "mindmap":
      return { system: SYS, user: `Mach aus der Notiz eine Mindmap: ein Thema, 3 bis 6 Hauptäste, je bis zu 4 Unterpunkte, jeder Text höchstens 5 Wörter. ${JSON_RULE} Format: {"t":"Thema","c":[{"t":"Ast","c":[{"t":"Punkt"}]}]}` + src, maxTokens: 1200 };
    case "frage":
      return { system: SYS, user: `${extra.trim()}${text.trim() ? src : ""}`, maxTokens: 1200 };
  }
}

/** Komplette Anfrage als ein Text (für die Claude-App) */
export const bridgeText = (p: { system: string; user: string }) => `${p.system}\n\n${p.user}`;

function jsonIn(s: string): unknown {
  const t = s.replace(/```(?:json)?/gi, "").trim();
  const starts = [t.indexOf("["), t.indexOf("{")].filter((i) => i >= 0);
  if (!starts.length) throw new Error("In der Antwort steht kein JSON.");
  const i = Math.min(...starts);
  const close = t[i] === "[" ? "]" : "}";
  const j = t.lastIndexOf(close);
  if (j <= i) throw new Error("Das JSON in der Antwort ist unvollständig.");
  return JSON.parse(t.slice(i, j + 1));
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** Antwort in ein Ergebnis wandeln; Fehler mit verständlicher Meldung */
export function parseResult(id: TaskId, answer: string): Result {
  const a = answer.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!a) throw new Error("Die Antwort ist leer.");
  const t = TASKS.find((x) => x.id === id);
  switch (t?.out ?? "text") {
    case "cards": {
      const raw = jsonIn(a);
      const arr = Array.isArray(raw) ? raw : (raw as { karten?: unknown[]; cards?: unknown[] }).karten ?? (raw as { cards?: unknown[] }).cards ?? [];
      const cards = (arr as Record<string, unknown>[]).map((c) => ({ f: str(c.f ?? c.frage ?? c.q), a: str(c.a ?? c.antwort) })).filter((c) => c.f && c.a);
      if (!cards.length) throw new Error("Keine Lernkarten in der Antwort gefunden.");
      return { kind: "cards", cards };
    }
    case "quiz": {
      const raw = jsonIn(a);
      const arr = (Array.isArray(raw) ? raw : (raw as { fragen?: unknown[] }).fragen ?? []) as Record<string, unknown>[];
      const qs = arr
        .map((q) => {
          const o = (Array.isArray(q.o ?? q.antworten) ? ((q.o ?? q.antworten) as unknown[]) : []).map(str).filter(Boolean);
          const r = Math.max(0, Math.min(o.length - 1, Number(q.r ?? q.richtig) || 0));
          return { q: str(q.q ?? q.frage), o, r, w: str(q.w ?? q.warum) || undefined };
        })
        .filter((q) => q.q && q.o.length >= 2);
      if (!qs.length) throw new Error("Keine Quizfragen in der Antwort gefunden.");
      return { kind: "quiz", qs };
    }
    case "tags": {
      let list: string[] = [];
      try {
        const raw = jsonIn(a);
        list = (Array.isArray(raw) ? raw : []).map(str);
      } catch {
        list = a.split(/[,\n]/).map((x) => x.replace(/^[-*\s#]+/, "").trim());
      }
      const tags = [...new Set(list.map((x) => x.replace(/^#/, "").trim().toLowerCase().replace(/\s+/g, "-")).filter((x) => /^[\p{L}][\p{L}\p{N}_-]{0,39}$/u.test(x)))].slice(0, 8);
      if (!tags.length) throw new Error("Keine Tags in der Antwort gefunden.");
      return { kind: "tags", tags };
    }
    case "mind": {
      const raw = jsonIn(a) as Record<string, unknown>;
      const walk = (n: Record<string, unknown>, depth: number): MindTree => ({
        t: str(n.t ?? n.text ?? n.titel ?? n.thema).slice(0, 80) || "…",
        ...(depth < 3 && Array.isArray(n.c ?? n.children) ? { c: ((n.c ?? n.children) as Record<string, unknown>[]).slice(0, 10).map((x) => walk(x, depth + 1)) } : {}),
      });
      const tree = walk(raw, 0);
      if (!tree.c?.length) throw new Error("Die Mindmap hat keine Äste.");
      return { kind: "mind", tree };
    }
    default:
      return { kind: "text", text: a, replace: !!t?.replace };
  }
}
