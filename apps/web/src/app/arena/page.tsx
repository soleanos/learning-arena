"use client";

import clsx from "clsx";
import { ArrowRight, CalendarDays, Copy, Crown, Hourglass, LogIn, Plus, Radio, Shield, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { KnowledgeBoard, ThroneArt } from "@/components/arena/Art";
import { SpecialThronesPanel, type SpecialThrones } from "@/components/arena/SpecialThrones";
import { useApp } from "@/components/Providers";
import { BusyOverlay } from "@/components/ui/BusyOverlay";
import { PageHeader, Section } from "@/components/ui/Page";
import { v1 } from "@/lib/client/api";
import { appPath } from "@/lib/paths";
import { formatDate, LEVEL_META } from "@/lib/client/labels";
import { categoryEmoji, categoryLabel, type ArenaCategory } from "@arena/domain/arena/meta";
import { LEVELS, type Level } from "@arena/domain/schemas";

interface Throne {
  category: ArenaCategory;
  label: string;
  emoji: string;
  holder: { name: string; avatar: string } | null;
  score: number;
  since: string | null;
  defenses: number;
  challengeId: string;
  isMine: boolean;
  myStatus: "none" | "playing" | "finished";
}
interface ChallengeView {
  id: string;
  title: string;
  questionCount: number;
  attempt: { status: "none" | "playing" | "finished"; score: number; answers: { correct: boolean }[] };
  leaderboard: { rank: number; name: string; avatar: string; score: number; isMe: boolean }[];
}
interface Hub {
  thrones: Throne[];
  special: SpecialThrones;
  daily: ChallengeView;
  mine: { created: { id: string; title: string; code: string | null; category: ArenaCategory; expiresAt: string | null; createdAt: string }[]; played: { id: string; title: string; kind: string; score: number; finished: boolean; at: string }[] };
  categories: { id: ArenaCategory; label: string; emoji: string }[];
}

function CategorySelect({ value, onChange, categories }: { value: ArenaCategory; onChange: (c: ArenaCategory) => void; categories: Hub["categories"] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {categories.map((c) => (
        <button key={c.id} type="button" onClick={() => onChange(c.id)} className={clsx("chip px-3 py-1.5 transition", value === c.id ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/60 hover:text-white")}>
          {c.emoji} {c.label}
        </button>
      ))}
    </div>
  );
}

function LevelSelect({ value, onChange }: { value: Level; onChange: (l: Level) => void }) {
  return (
    <div className="flex gap-1.5">
      {LEVELS.map((l) => (
        <button key={l} type="button" onClick={() => onChange(l)} className={clsx("flex-1 rounded-xl border px-2 py-2 text-xs font-semibold transition", value === l ? "border-violet-400/60 bg-violet-500/15" : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white")}>
          {LEVEL_META[l].emoji} {LEVEL_META[l].label}
        </button>
      ))}
    </div>
  );
}

export default function ArenaPage() {
  const router = useRouter();
  const { toast } = useApp();
  const [hub, setHub] = useState<Hub | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [roomCategory, setRoomCategory] = useState<ArenaCategory>("mix");
  const [roomLevel, setRoomLevel] = useState<Level>("intermediaire");
  const [roomCount, setRoomCount] = useState(8);
  const [joinCode, setJoinCode] = useState("");
  const [chTitle, setChTitle] = useState("");
  const [chCategory, setChCategory] = useState<ArenaCategory>("mix");
  const [chLevel, setChLevel] = useState<Level>("intermediaire");
  const [created, setCreated] = useState<{ id: string; code: string } | null>(null);
  const [tableBest, setTableBest] = useState<{ score: number; rank: number } | null>(null);

  const load = useCallback(() => {
    v1<Hub>("/arena")
      .then(setHub)
      .catch((e: Error) => toast(e.message, "error"));
    v1<{ rows: { rank: number; score: number; isMe: boolean }[] }>("/leaderboards/table")
      .then((d) => {
        const me = d.rows.find((r) => r.isMe);
        setTableBest(me ? { score: me.score, rank: me.rank } : null);
      })
      .catch(() => undefined);
  }, [toast]);

  useEffect(load, [load]);

  const createRoom = async () => {
    setBusy("Préparation de la salle");
    try {
      const { code } = await v1<{ code: string }>("/rooms", { method: "POST", json: { category: roomCategory, level: roomLevel, questionCount: roomCount } });
      router.push(`/arena/room/${code}`);
    } catch (e) {
      setBusy(null);
      toast((e as Error).message, "error");
    }
  };

  const join = async () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 6) return toast("Le code comporte 6 caractères.", "error");
    try {
      await v1(`/rooms/${code}/join`, { method: "POST" });
      router.push(`/arena/room/${code}`);
    } catch {
      try {
        const { id } = await v1<{ id: string }>(`/challenges/by-code/${code}`);
        router.push(`/arena/challenge/${id}`);
      } catch (e) {
        toast((e as Error).message, "error");
      }
    }
  };

  const createChallenge = async () => {
    if (chTitle.trim().length < 3) return toast("Donnez un titre à votre défi (3 caractères minimum).", "error");
    setBusy("Préparation du défi");
    try {
      const res = await v1<{ id: string; code: string }>("/challenges", { method: "POST", json: { title: chTitle.trim(), category: chCategory, level: chLevel } });
      setCreated(res);
      setChTitle("");
      load();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const startTable = async () => {
    try {
      const { id } = await v1<{ id: string }>("/table", { method: "POST" });
      router.push(`/arena/table/${id}`);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text).then(() => toast("Lien copié : partagez-le avec vos collègues.", "success"));
  };

  const daily = hub?.daily;
  const dailyMe = daily?.leaderboard.find((r) => r.isMe);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <AnimatePresence>{busy && <BusyOverlay title={busy} messages={["Sélection des questions…", "Vérification des réponses…", "Mélange des propositions…"]} phases={["Questions", "Vérification", "Prêt"]} />}</AnimatePresence>
      <PageHeader eyebrow="Jouer" emoji="⚔️" title="L'Arène" subtitle="Affrontez vos collègues en direct ou en différé : défi du jour, salles multijoueur, Trônes à conquérir et Table du Savoir." />

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="glass-strong relative overflow-hidden p-6 lg:col-span-3">
          <div className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-amber-400/20 blur-3xl" />
          <p className="flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-amber-300 uppercase">
            <CalendarDays size={14} /> Défi du jour
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold">{daily?.title ?? "Défi du jour"}</h2>
          <p className="mt-1 text-sm text-white/60">Les mêmes {daily?.questionCount ?? 10} questions pour tout le monde, une seule tentative. La rapidité compte !</p>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            {daily?.attempt.status === "finished" ? (
              <div className="flex items-center gap-4">
                <div className="rounded-2xl bg-amber-500/15 px-5 py-3">
                  <p className="text-xs text-amber-200/80">Votre score</p>
                  <p className="font-display text-3xl font-bold text-amber-200 tabular-nums">{daily.attempt.score}</p>
                </div>
                {dailyMe && (
                  <div className="rounded-2xl bg-white/5 px-5 py-3">
                    <p className="text-xs text-white/50">Classement</p>
                    <p className="font-display text-3xl font-bold tabular-nums">#{dailyMe.rank}</p>
                  </div>
                )}
                <Link href={`/arena/challenge/${daily.id}`} className="btn-secondary">
                  Voir le classement
                </Link>
              </div>
            ) : (
              <Link href={daily ? `/arena/challenge/${daily.id}` : "#"} className="btn-primary px-8 py-4 text-lg">
                {daily?.attempt.status === "playing" ? "Reprendre le défi" : "Relever le défi"} <ArrowRight size={18} />
              </Link>
            )}
            <div className="flex -space-x-2">
              {daily?.leaderboard.slice(0, 5).map((r) => (
                <span key={r.rank} title={`${r.name} · ${r.score}`} className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink-900 bg-ink-700 text-lg">
                  {r.avatar}
                </span>
              ))}
              {daily && daily.leaderboard.length > 5 && <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink-900 bg-ink-700 text-xs font-bold">+{daily.leaderboard.length - 5}</span>}
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="glass p-6 lg:col-span-2">
          <p className="flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-rose-300 uppercase">
            <Radio size={14} /> En direct
          </p>
          <h2 className="mt-2 font-display text-xl font-bold">Rejoindre une partie</h2>
          <p className="mt-1 text-sm text-white/55">Saisissez le code d&apos;une salle ou d&apos;un défi partagé par un·e collègue.</p>
          <div className="mt-4 flex gap-2">
            <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} onKeyDown={(e) => e.key === "Enter" && join()} placeholder="CODE" className="input text-center font-mono text-xl font-bold tracking-[0.4em] uppercase" aria-label="Code de la salle ou du défi" />
            <button type="button" onClick={join} className="btn-primary px-4" aria-label="Rejoindre">
              <LogIn size={18} />
            </button>
          </div>
        </motion.div>
      </div>

      <Link href="/arena/million" className="glass-strong group relative mt-8 flex flex-wrap items-center gap-5 overflow-hidden p-6 transition hover:border-amber-300/40 sm:p-8">
        <div className="pointer-events-none absolute -top-20 -right-10 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl" />
        <span className="relative grid h-20 w-20 shrink-0 place-items-center rounded-3xl border border-amber-300/20 bg-amber-500/10 text-5xl" aria-hidden>🏆</span>
        <div className="relative min-w-0 flex-1">
          <p className="text-xs font-bold tracking-[0.2em] text-amber-300 uppercase">Nouveau · Solo</p>
          <h2 className="mt-1 font-display text-2xl font-bold">Le Million Tech</h2>
          <p className="mt-2 max-w-2xl text-sm text-white/60">15 questions, une difficulté croissante, 3 jokers gratuits. Sécurisez vos paliers ou repartez avec votre gain !</p>
          <p className="mt-2 text-xs text-amber-200/70">Jusqu&apos;à 1 000 000 de points fictifs · Aucune gemme · Reprise automatique</p>
        </div>
        <span className="btn-primary relative shrink-0">Jouer ou reprendre <ArrowRight size={17} className="transition group-hover:translate-x-1" /></span>
      </Link>

      <Section title={<span className="flex items-center gap-2"><Hourglass size={20} className="text-fuchsia-300" /> Trônes éphémères</span>} subtitle="Prenez la place du champion et gardez-la jusqu'à la fin du règne pour remporter une récompense aléatoire.">
        {hub?.special ? <SpecialThronesPanel data={hub.special} /> : <div className="skeleton h-56" aria-label="Chargement des trônes éphémères" />}
      </Section>

      <Section title={<span className="flex items-center gap-2"><Crown size={20} className="text-amber-300" /> Les Trônes</span>} subtitle="Battez le score du champion en place pour prendre sa couronne. Le champion gagne une défense à chaque échec.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(hub?.thrones ?? []).map((t, i) => (
            <motion.div key={t.category} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className={clsx("glass relative flex flex-col items-center overflow-hidden p-5 text-center", t.isMine && "border-amber-400/50")}>
              {t.isMine && <span className="absolute top-3 right-3 chip border-amber-400/50 bg-amber-500/20 text-amber-200">Votre trône</span>}
              <ThroneArt size={84} vacant={!t.holder} />
              <p className="mt-1 font-display font-bold">
                {t.emoji} {t.label}
              </p>
              {t.holder ? (
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <span className="text-xl">{t.holder.avatar}</span>
                  <span className="font-semibold">{t.holder.name}</span>
                </div>
              ) : (
                <p className="mt-2 text-sm text-white/50">Trône vacant</p>
              )}
              <div className="mt-2 flex gap-3 text-xs text-white/55">
                <span>🎯 {t.holder ? `${t.score} pts à battre` : "Premier arrivé"}</span>
                {t.holder && (
                  <span className="flex items-center gap-1">
                    <Shield size={12} /> {t.defenses}
                  </span>
                )}
              </div>
              <div className="mt-4 w-full">
                {t.isMine ? (
                  <span className="block text-xs text-amber-200/80">Défendez-le : vos collègues tentent leur chance.</span>
                ) : t.myStatus === "finished" ? (
                  <span className="block text-xs text-white/45">Tentative jouée sur ce défi</span>
                ) : (
                  <Link href={`/arena/challenge/${t.challengeId}`} className="btn-secondary w-full py-2 text-sm">
                    {t.myStatus === "playing" ? "Reprendre" : "Défier le trône"}
                  </Link>
                )}
              </div>
            </motion.div>
          ))}
          {!hub && Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-64" />)}
        </div>
      </Section>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="glass-strong relative overflow-hidden p-6">
          <div className="flex flex-wrap items-center gap-6">
            <KnowledgeBoard wedges={{ code: 2, archi: 1, data: 2, security: 0, devops: 1, agile: 2 }} size={150} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-[0.2em] text-fuchsia-300 uppercase">Solo · Stratégie</p>
              <h2 className="mt-1 font-display text-2xl font-bold">La Table du Savoir</h2>
              <p className="mt-1 text-sm text-white/60">Faites tourner la roue, gagnez les six parts du camembert avant de perdre vos trois vies. Jokers et secondes chances autorisés.</p>
              {tableBest && <p className="mt-2 text-sm text-amber-200">Votre record : {tableBest.score} pts · #{tableBest.rank}</p>}
              <button type="button" onClick={startTable} className="btn-primary mt-4">
                Nouvelle partie <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>

        <div className="glass p-6">
          <p className="flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-sky-300 uppercase">
            <Users size={14} /> Multijoueur en direct
          </p>
          <h2 className="mt-1 font-display text-xl font-bold">Créer une salle</h2>
          <div className="mt-4 space-y-3">
            <CategorySelect value={roomCategory} onChange={setRoomCategory} categories={hub?.categories ?? []} />
            <LevelSelect value={roomLevel} onChange={setRoomLevel} />
            <div className="flex items-center gap-3 text-sm">
              <span className="text-white/60">Questions</span>
              <input type="range" min={5} max={15} value={roomCount} onChange={(e) => setRoomCount(Number(e.target.value))} className="flex-1 accent-violet-500" aria-label="Nombre de questions" />
              <span className="w-6 font-semibold tabular-nums">{roomCount}</span>
            </div>
            <button type="button" onClick={createRoom} className="btn-primary w-full">
              <Plus size={16} /> Ouvrir la salle
            </button>
          </div>
        </div>
      </div>

      <Section title="Défis entre collègues" subtitle="Créez un défi de 10 questions, partagez son code : chacun joue quand il veut pendant 7 jours.">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="glass p-6">
            <input value={chTitle} onChange={(e) => setChTitle(e.target.value)} maxLength={80} placeholder="Titre du défi (ex. « Spécial sécurité de l'équipe Paiement »)" className="input" />
            <div className="mt-3 space-y-3">
              <CategorySelect value={chCategory} onChange={setChCategory} categories={hub?.categories ?? []} />
              <LevelSelect value={chLevel} onChange={setChLevel} />
              <button type="button" onClick={createChallenge} className="btn-primary w-full">
                Créer le défi
              </button>
            </div>
            <AnimatePresence>
              {created && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-center">
                  <p className="text-sm text-emerald-200">Défi créé ! Code à partager :</p>
                  <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em]">{created.code}</p>
                  <div className="mt-3 flex justify-center gap-2">
                    <button type="button" className="btn-secondary py-2 text-sm" onClick={() => copy(`${window.location.origin}${appPath(`/arena/challenge/${created.id}`)}`)}>
                      <Copy size={14} /> Copier le lien
                    </button>
                    <Link href={`/arena/challenge/${created.id}`} className="btn-primary py-2 text-sm">
                      Jouer maintenant
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="glass p-6">
            <p className="font-display font-bold">Mes défis</p>
            {hub && hub.mine.created.length + hub.mine.played.length > 0 ? (
              <ul className="mt-3 divide-y divide-white/5">
                {hub.mine.created.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <span className="text-xl">{categoryEmoji(c.category)}</span>
                    <Link href={`/arena/challenge/${c.id}`} className="min-w-0 flex-1 hover:underline">
                      <span className="block truncate text-sm font-semibold">{c.title}</span>
                      <span className="text-xs text-white/45">
                        Créé le {formatDate(c.createdAt)} · {categoryLabel(c.category)}
                      </span>
                    </Link>
                    {c.code && (
                      <button type="button" onClick={() => copy(`${window.location.origin}${appPath(`/arena/challenge/${c.id}`)}`)} className="chip border-white/10 bg-white/5 font-mono" title="Copier le lien">
                        {c.code} <Copy size={11} />
                      </button>
                    )}
                  </li>
                ))}
                {hub.mine.played
                  .filter((p) => !hub.mine.created.some((c) => c.id === p.id))
                  .slice(0, 8)
                  .map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2.5">
                      <span className="text-xl">{p.kind === "daily" ? "📅" : p.kind === "throne" ? "👑" : "🤝"}</span>
                      <Link href={`/arena/challenge/${p.id}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
                        {p.title}
                      </Link>
                      <span className="text-sm font-semibold tabular-nums">{p.finished ? `${p.score} pts` : "En cours"}</span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-white/50">Vos défis créés et joués apparaîtront ici.</p>
            )}
          </div>
        </div>
      </Section>
    </div>
  );
}
