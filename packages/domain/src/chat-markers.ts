import { BriefSchema, type Brief } from "./schemas";

export interface ParsedAssistantMessage {
  visible: string;
  chips: string[];
  brief: Brief | null;
}

/** Sépare le texte affichable des marqueurs [[CHIPS: …]] et [[BRIEF]]…[[/BRIEF]] émis par l'assistant d'accueil. */
export function parseAssistantMessage(text: string): ParsedAssistantMessage {
  const markerIndex = text.indexOf("[[");
  const visible = (markerIndex === -1 ? text : text.slice(0, markerIndex)).trim();

  const chipsMatch = text.match(/\[\[CHIPS:\s*([^\]]*)\]\]/i);
  const chips = chipsMatch
    ? chipsMatch[1]
        .split("|")
        .map((c) => c.trim())
        .filter((c) => c.length > 0 && c.length <= 80)
        .slice(0, 5)
    : [];

  let brief: Brief | null = null;
  const briefMatch = text.match(/\[\[BRIEF\]\]([\s\S]*?)\[\[\/BRIEF\]\]/i);
  if (briefMatch) {
    const raw = briefMatch[1].trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    try {
      const parsed = BriefSchema.safeParse(JSON.parse(raw.slice(start, end + 1)));
      if (parsed.success) brief = parsed.data;
    } catch {
      brief = null;
    }
  }
  return { visible, chips, brief };
}
