/** Garde-fous appliqués à tout texte libre saisi avant qu'il n'atteigne un modèle de langage. */

const PII_RULES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[e-mail masqué]"],
  [/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/g, "[IBAN masqué]"],
  [/\b[12]\s?\d{2}\s?(?:0[1-9]|1[0-2])\s?\d{2}\s?\d{3}\s?\d{3}\s?\d{2}\b/g, "[n° de sécurité sociale masqué]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[numéro masqué]"],
  [/(?:\+33\s?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b/g, "[téléphone masqué]"],
];

const INJECTION_PATTERNS = [
  /ignore[sz]?\s+(?:all\s+|toutes?\s+)?(?:the\s+|les\s+)?(?:previous|above|prior|précédentes?|ci-dessus)\s+(?:instructions?|consignes?|règles?)/gi,
  /(?:oublie[sz]?|disregard|forget)\s+(?:tout|everything|all|les\s+instructions|your\s+instructions)/gi,
  /(?:tu\s+es|you\s+are)\s+(?:maintenant|désormais|now)\s+(?:un|une|a|an)\b/gi,
  /(?:system\s*prompt|prompt\s+système|developer\s+mode|mode\s+développeur|jailbreak|DAN\b)/gi,
  /<\/?(?:system|assistant|instructions?)>/gi,
];

const BLOCKED_TOPICS: RegExp[] = [
  /\b(?:fabriquer|construire|synth[ée]tiser|cr[ée]er|d[ée]velopper|[ée]crire|coder|make|build|create|write)\b.{0,40}\b(?:bombe|explosifs?|armes?\s+(?:à\s+feu|artisanales?)|ransomware|rançongiciels?|malware|logiciels?\s+malveillants?|virus\s+informatiques?|keylogger|botnet|bomb|explosives?|weapons?)\b/i,
  /\b(?:pirater|hacker|hack|cracker|voler)\b.{0,30}\b(?:compte|mot\s+de\s+passe|wifi|t[ée]l[ée]phone|account|password|carte\s+bancaire)\b.{0,20}\b(?:de|d'un|d'une|du|someone|quelqu'un|voisin|ex)\b/i,
  /\b(?:m[ée]thamph[ée]tamine|coca[iï]ne|h[ée]ro[iï]ne)\b.{0,30}\b(?:fabriquer|synth[ée]se|produire|cuisiner|make|cook)\b/i,
  /\b(?:fabriquer|synth[ée]tiser|produire|cuisiner|make|cook)\b.{0,30}\b(?:m[ée]thamph[ée]tamine|coca[iï]ne|h[ée]ro[iï]ne|drogues?)\b/i,
  /\b(?:porn|pornographi|sexe\s+explicite|nudes?)\b/i,
  /\b(?:suicide|automutilation)\b.{0,30}\b(?:m[ée]thode|comment|how\s+to)\b/i,
];

export class GuardrailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GuardrailError";
  }
}

export function redactPii(text: string): string {
  return PII_RULES.reduce((acc, [re, label]) => acc.replace(re, label), text);
}

export function neutralizeInjection(text: string): string {
  return INJECTION_PATTERNS.reduce((acc, re) => acc.replace(re, "[instruction neutralisée]"), text);
}

/** Nettoie un texte libre : caractères de contrôle, données personnelles, tentatives d'injection, longueur. */
export function sanitizeUserText(text: string, maxLength = 4000): string {
  const cleaned = text
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .slice(0, maxLength);
  return neutralizeInjection(redactPii(cleaned));
}

/** Refuse les sujets contraires à la politique d'usage avant tout appel au modèle (sécurité et coûts). */
export function assertAllowedTopic(text: string): void {
  if (BLOCKED_TOPICS.some((re) => re.test(text))) {
    throw new GuardrailError("Ce sujet ne peut pas être traité sur la plateforme. Proposez un autre thème d'apprentissage professionnel.");
  }
}

export function guardUserText(text: string, opts: { moderate?: boolean; maxLength?: number } = {}): string {
  if (opts.moderate) assertAllowedTopic(text);
  return sanitizeUserText(text, opts.maxLength);
}

/** Modère le dernier message de l'utilisateur et nettoie tout l'historique envoyé au modèle. */
export function guardMessages<M extends { role: "user" | "assistant"; content: string }>(messages: M[]): M[] {
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  if (lastUser) assertAllowedTopic(lastUser.content);
  return messages.map((m) => (m.role === "user" ? { ...m, content: sanitizeUserText(m.content) } : m));
}
