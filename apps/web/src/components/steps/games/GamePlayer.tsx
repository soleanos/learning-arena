"use client";

import { motion } from "motion/react";
import { useCallback, useState } from "react";
import type { GameContent } from "@arena/domain/schemas";
import { GAME_META } from "@arena/domain/theme";
import { ResultPanel, type PlayerProps } from "@/components/steps/common";
import { AnagramGame } from "@/components/steps/games/AnagramGame";
import { CategorizeGame } from "@/components/steps/games/CategorizeGame";
import { FillBlankGame } from "@/components/steps/games/FillBlankGame";
import { MemoryGame } from "@/components/steps/games/MemoryGame";
import { OrderGame } from "@/components/steps/games/OrderGame";
import { SpotBugGame } from "@/components/steps/games/SpotBugGame";
import { TrueFalseGame } from "@/components/steps/games/TrueFalseGame";

const RULES: Record<GameContent["game"]["kind"], string> = {
  memory: "Retournez les cartes deux par deux : un terme bleu s'associe à sa définition orange, pas à une carte identique. Moins d'erreurs, plus d'étoiles.",
  order: "Glissez-déposez (ou utilisez les flèches) pour remettre les éléments dans le bon ordre.",
  truefalse: "Une affirmation, un chrono, une décision : vrai ou faux ? Enchaînez les bonnes réponses pour lancer une série.",
  fillblank: "Sélectionnez un trou puis le mot qui convient pour compléter le texte. Attention aux intrus.",
  categorize: "Glissez chaque carte dans la bonne catégorie. Les bonnes réponses s'enchaînent, les erreurs sont expliquées.",
  anagram: "Retrouvez le mot caché derrière la définition en assemblant les lettres. Chaque indice coûte un point.",
  spotbug: "Chaque extrait contient au moins une ligne erronée. Repérez-la, validez, puis découvrez la correction.",
};

export function GamePlayer({ content, onComplete, completing }: PlayerProps<GameContent>) {
  const [phase, setPhase] = useState<"intro" | "play" | "result">("intro");
  const [round, setRound] = useState(0);
  const [result, setResult] = useState({ score: 0, max: 1, perfect: false });
  const meta = GAME_META[content.game.kind];

  const finish = useCallback((score: number, max: number, perfect: boolean) => {
    setResult({ score, max, perfect });
    setPhase("result");
  }, []);

  if (phase === "intro") {
    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-strong mx-auto max-w-2xl p-8 text-center sm:p-12">
        <motion.div animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 2.4 }} className="text-7xl">
          {meta.emoji}
        </motion.div>
        <p className="mt-4 text-xs font-bold tracking-widest text-fuchsia-300 uppercase">Mini-jeu · {meta.label}</p>
        <p className="mt-3 font-display text-2xl leading-snug font-bold">{content.intro}</p>
        <p className="mx-auto mt-4 max-w-md text-white/60">{RULES[content.game.kind]}</p>
        <button className="btn-primary mt-8 px-10 py-4 text-lg" onClick={() => setPhase("play")}>
          🎮 Jouer
        </button>
      </motion.div>
    );
  }

  if (phase === "result") {
    const ratio = result.score / result.max;
    return (
      <ResultPanel
        score={result.score}
        maxScore={result.max}
        passed
        title={result.perfect ? "Sans faute ! 🏆" : ratio >= 0.7 ? "Bien joué ! 🎉" : "Bonne progression 💪"}
        subtitle={result.perfect ? "Maîtrise complète de cette activité." : "Vous pouvez rejouer pour viser les 3 étoiles."}
        onValidate={() => onComplete(result.score, result.max)}
        onRetry={() => {
          setRound((r) => r + 1);
          setPhase("play");
        }}
        completing={completing}
      />
    );
  }

  const game = content.game;
  return (
    <div key={round} className="glass-strong mx-auto max-w-3xl p-5 sm:p-8">
      {game.kind === "memory" && <MemoryGame pairs={game.pairs} onFinish={finish} />}
      {game.kind === "order" && <OrderGame prompt={game.prompt} items={game.items} explanation={game.explanation} onFinish={finish} />}
      {game.kind === "truefalse" && <TrueFalseGame statements={game.statements} secondsPerStatement={game.secondsPerStatement} onFinish={finish} />}
      {game.kind === "fillblank" && <FillBlankGame text={game.text} distractors={game.distractors} explanation={game.explanation} onFinish={finish} />}
      {game.kind === "categorize" && <CategorizeGame prompt={game.prompt} categories={game.categories} items={game.items} onFinish={finish} />}
      {game.kind === "anagram" && <AnagramGame words={game.words} onFinish={finish} />}
      {game.kind === "spotbug" && <SpotBugGame rounds={game.rounds} onFinish={finish} />}
    </div>
  );
}
