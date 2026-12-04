import { ChevronRight, Monitor } from "lucide-react";
import Link from "next/link";
import type { PublicConfig } from "@arena/domain/schemas";

type Features = PublicConfig["features"];

interface QuickItem {
  href: string;
  emoji: string;
  title: string;
  text: string;
  enabled: (f: Features) => boolean;
}

const QUICK: QuickItem[] = [
  { href: "/arena", emoji: "🗓️", title: "Défi du jour", text: "10 questions, une seule tentative", enabled: (f) => f.arena },
  { href: "/arena/million", emoji: "💰", title: "Le Million Tech", text: "15 questions de difficulté croissante", enabled: (f) => f.arena },
  { href: "/cards", emoji: "🃏", title: "Quiz des cartes concepts", text: "Ouvrez votre booster et maîtrisez chaque carte", enabled: (f) => f.cards },
  { href: "/scenarios", emoji: "🎭", title: "Mise en situation", text: "Décidez et dialoguez avec les personnages", enabled: (f) => f.scenarios },
];

/** Formats courts mis en avant sur téléphone, à la place des entraînements qui demandent un clavier. */
export function QuickPlay({ features }: { features: Features }) {
  const items = QUICK.filter((q) => q.enabled(features));
  if (!items.length && !features.reviewDojo) return null;

  return (
    <section className="mt-14 md:hidden" aria-labelledby="quickplay-title">
      <h2 id="quickplay-title" className="font-display text-2xl font-bold">
        Cinq minutes devant vous ?
      </h2>
      <p className="mt-1 text-sm text-white/60">Des quiz et des jeux courts, pensés pour le téléphone.</p>
      <ul className="glass mt-5 divide-y divide-white/5 overflow-hidden p-0">
        {items.map((q) => (
          <li key={q.href + q.title}>
            <Link href={q.href} className="flex min-h-16 items-center gap-3.5 px-4 py-3 transition active:bg-white/5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/[0.06] text-2xl" aria-hidden>
                {q.emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{q.title}</span>
                <span className="block text-sm text-white/55">{q.text}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-white/35" aria-hidden />
            </Link>
          </li>
        ))}
        {features.reviewDojo && (
          <li>
            <Link href="/review" className="flex min-h-16 items-center gap-3.5 px-4 py-3 text-white/70 transition active:bg-white/5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-dashed border-white/15 text-2xl" aria-hidden>
                🔎
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Dojo de revue de code</span>
                <span className="flex items-center gap-1.5 text-sm text-white/50">
                  <Monitor size={13} aria-hidden /> Plus confortable sur ordinateur
                </span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-white/30" aria-hidden />
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
