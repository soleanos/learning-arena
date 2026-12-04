"use client";

import clsx from "clsx";
import { BookOpen, Check, Copy, Eye, EyeOff, FlaskConical, Gem, KeyRound, LogOut, Megaphone, Paintbrush, Pencil, RotateCcw, Shield, ShieldCheck, Trophy, Users } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { CompanionPanel } from "@/components/companions/CompanionPanel";
import { useApp, type ProfileView } from "@/components/Providers";
import { Avatar } from "@/components/ui/Avatar";
import { api, v1 } from "@/lib/client/api";
import { appPath } from "@/lib/paths";
import { formatDate } from "@/lib/client/labels";
import type { BadgeView, MeView, PublicConfig, UserView } from "@arena/domain/schemas";
import { SHOP_ITEMS } from "@arena/domain/economy/catalog";
import { parseTheme, THEMES } from "@arena/domain/themes";

const AVATARS = ["🦊", "🦦", "🐼", "🦉", "🐨", "🐬", "🐱", "🐦", "🐯", "🐧", "🦎", "🦅", "🐙", "🐸", "🐝", "🐢", "🦔", "🐳"];

const STAT_LABELS: [keyof MeView["stats"], string, string][] = [
  ["stepsCompleted", "Étapes terminées", "✅"],
  ["coursesCompleted", "Parcours terminés", "🎓"],
  ["perfectQuizzes", "Quiz parfaits", "🎯"],
  ["codePassed", "Exercices de code", "💻"],
  ["bossesBeaten", "Examens réussis", "🐉"],
  ["reviewsDone", "Revues de code", "🔎"],
  ["scenariosDone", "Mises en situation", "🎭"],
  ["tutorQuestions", "Questions au tuteur", "🦉"],
  ["arenaChallenges", "Défis de l'arène", "⚔️"],
  ["cardsMastered", "Cartes maîtrisées", "💡"],
  ["battlesWon", "Duels gagnés", "🤺"],
  ["coursesPublished", "Parcours publiés", "✍️"],
];

const BADGE_GROUPS: [BadgeView["category"], string][] = [
  ["apprentissage", "📚 Apprentissage"],
  ["regularite", "🔥 Régularité & niveaux"],
  ["pratique", "🎭 Revues & mises en situation"],
  ["arene", "⚔️ Arène"],
  ["cartes", "🃏 Cartes"],
  ["collection", "✨ Collection"],
];

const STORE_LABELS: Record<PublicConfig["storeMode"], string> = { postgres: "🐘 PostgreSQL", mongodb: "🍃 MongoDB", pglite: "💾 PGlite (local, persistant)", memory: "⚡ Mémoire (éphémère)" };

interface LedgerEntry {
  amount: number;
  balanceAfter: number;
  reason: string;
  at: string;
}

function Heatmap({ days }: { days: { date: string; xp: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.xp));
  const firstDay = (new Date(days[0]?.date ?? Date.now()).getUTCDay() + 6) % 7;
  const cells: ({ date: string; xp: number } | null)[] = [...Array(firstDay).fill(null), ...days];
  const weeks: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return (
    <div className="flex gap-1 overflow-x-auto pb-1">
      {weeks.map((w, wi) => (
        <div key={wi} className="flex flex-col gap-1">
          {w.map((d, di) =>
            d ? (
              <div
                key={di}
                title={`${new Date(d.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} : ${d.xp} XP`}
                className="h-3.5 w-3.5 rounded-[4px]"
                style={{ background: d.xp === 0 ? "color-mix(in oklab, var(--color-white) 7%, transparent)" : `color-mix(in oklab, var(--color-violet-400) ${Math.round(30 + (d.xp / max) * 70)}%, transparent)` }}
              />
            ) : (
              <div key={di} className="h-3.5 w-3.5" />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

export default function ProfilePage() {
  const { setUser, config, setConfig, toast, economy, setEconomy, refreshUser, theme, setTheme } = useApp();
  const [me, setMe] = useState<MeView | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [pickAvatar, setPickAvatar] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [restoreCode, setRestoreCode] = useState("");
  const [team, setTeam] = useState("");
  const [teams, setTeams] = useState<string[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [resetting, setResetting] = useState(false);
  const [demoSwitching, setDemoSwitching] = useState(false);
  const [appearanceSaving, setAppearanceSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await api<MeView>("/api/me");
    setMe(data);
    setName(data.user.displayName);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => toast(e.message, "error"));
    v1<{ teams: string[] }>("/teams").then((d) => setTeams(d.teams)).catch(() => undefined);
    v1<{ ledger: LedgerEntry[] }>("/me/wallet?limit=12").then((d) => setLedger(d.ledger)).catch(() => undefined);
  }, [load, toast]);

  useEffect(() => {
    setTeam(economy?.profile.team ?? "");
  }, [economy?.profile.team]);

  async function save(patch: { displayName?: string; avatar?: string }) {
    try {
      const { user } = await api<{ user: UserView }>("/api/me", { method: "PATCH", json: patch });
      setUser(user);
      setMe((m) => (m ? { ...m, user } : m));
      setEditing(false);
      setPickAvatar(false);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function saveProfile(patch: Partial<Pick<ProfileView, "team" | "shareAchievements">>) {
    try {
      await v1<{ profile: ProfileView }>("/me/profile", { method: "PATCH", json: patch });
      await refreshUser();
      toast("Préférences enregistrées.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function saveAppearance(slot: "frame" | "palette", itemId: string) {
    setAppearanceSaving(true);
    try {
      const { profile } = await v1<{ profile: ProfileView }>("/me/equip", { method: "POST", json: { slot, itemId: itemId || null } });
      setEconomy((current) => ({ ...current, profile }));
      toast("Apparence enregistrée.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setAppearanceSaving(false);
    }
  }

  async function toggleLlm(mode: PublicConfig["llmMode"]) {
    try {
      const next = await api<PublicConfig>("/api/config", { method: "POST", json: { llmMode: mode } });
      setConfig(next);
      toast(mode === "mock" ? "Mode démo activé : réponses IA simulées." : "Modèle d'IA activé.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function restore() {
    try {
      const { user } = await api<{ user: UserView }>("/api/me/restore", { method: "POST", json: { code: restoreCode } });
      setUser(user);
      setRestoreCode("");
      toast(`Bon retour, ${user.displayName} !`, "success");
      await load();
      await refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function toggleDemoAdmin(active: boolean) {
    setDemoSwitching(true);
    try {
      await v1("/demo/admin", { method: "POST", json: { active } });
      await refreshUser();
      toast(active ? "Rôle administrateur de démo activé." : "Vous êtes de nouveau apprenant.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setDemoSwitching(false);
    }
  }

  async function resetProgress() {
    if (!window.confirm("Effacer toute votre progression ? Parcours, entraînements, XP, séries, badges, gemmes, achats, cartes et scores seront supprimés définitivement. Votre identité et les données des autres joueurs sont conservées.")) return;
    setResetting(true);
    try {
      await v1("/me/reset", { method: "POST", json: { confirmation: "RESET" } });
      window.location.reload();
    } catch (e) {
      toast((e as Error).message, "error");
      setResetting(false);
    }
  }

  if (!me) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
        <div className="skeleton h-48 rounded-3xl" />
        <div className="skeleton h-32 rounded-3xl" />
      </div>
    );
  }

  const { user, stats, badges, heatmap } = me;
  const progress = Math.round((user.levelProgress.current / user.levelProgress.needed) * 100);
  const earned = badges.filter((b) => b.awardedAt).length;
  const profile = economy?.profile;
  const ownedCosmetics = SHOP_ITEMS.filter((item) => (economy?.inventory[item.id] ?? 0) > 0);
  const boosts = Object.entries(economy?.inventory ?? {}).filter(([id, n]) => n > 0 && ["streak-freeze", "joker-5050", "free-hint", "second-chance", "card-booster", "card-booster-prestige", "card-booster-festive"].includes(id));
  const BOOST_LABELS: Record<string, string> = { "streak-freeze": "🧊 Gel de série", "joker-5050": "🎭 Joker 50/50", "free-hint": "💡 Indice offert", "second-chance": "❤️‍🩹 Seconde chance", "card-booster": "🃏 Booster", "card-booster-prestige": "💎 Booster Prestige", "card-booster-festive": "🎁 Booster de Noël" };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <section className="glass relative z-20 p-6 sm:p-8">
        {/* Décor isolé dans son propre calque rogné : la section ne doit pas rogner le sélecteur d'avatar. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-gradient-to-br from-violet-500/30 to-fuchsia-500/30 blur-3xl" />
        </div>
        <div className="relative flex flex-col items-center gap-6 sm:flex-row">
          <div className="relative shrink-0 p-2">
            <button onClick={() => setPickAvatar((p) => !p)} className="block transition hover:scale-105" aria-label="Changer d'avatar" aria-expanded={pickAvatar}>
              <Avatar emoji={user.avatar} frame={profile?.frame} size={112} rounded="rounded-[2rem]" />
            </button>
            {pickAvatar && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-strong absolute top-full left-1/2 z-30 mt-2 w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2 p-2 shadow-2xl sm:left-0 sm:translate-x-0"
              >
                <div className="grid grid-cols-6 gap-1">
                  {AVATARS.map((a) => (
                    <button key={a} onClick={() => save({ avatar: a })} className="grid aspect-square place-items-center rounded-lg text-2xl leading-none hover:bg-white/10" aria-label={`Avatar ${a}`}>
                      {a}
                    </button>
                  ))}
                </div>
                <Link href="/shop" className="mt-2 block rounded-lg px-2 py-1.5 text-center text-xs text-violet-200 hover:bg-white/5">
                  Plus d&apos;avatars dans la boutique →
                </Link>
              </motion.div>
            )}
          </div>
          <div className="flex-1 text-center sm:text-left">
            {editing ? (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save({ displayName: name });
                }}
              >
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={40} autoFocus aria-label="Pseudo" />
                <button className="btn-primary" type="submit" aria-label="Enregistrer">
                  <Check size={18} />
                </button>
              </form>
            ) : (
              <h1 className="flex items-center justify-center gap-2 font-display text-3xl font-bold sm:justify-start">
                {user.displayName}
                <button onClick={() => setEditing(true)} className="btn-ghost p-1.5" aria-label="Modifier le pseudo">
                  <Pencil size={16} />
                </button>
              </h1>
            )}
            <p className="mt-1 text-violet-200">
              Niveau {user.level} · {user.levelTitle}
              {profile?.team && <span className="text-white/50"> · {profile.team}</span>}
            </p>
            <a href="#apparence" className="btn-ghost mt-2 inline-flex items-center gap-2 text-sm">
              <Paintbrush size={15} /> Personnaliser mon apparence
            </a>
            <div className="mt-4">
              <div className="flex justify-between text-xs text-white/55">
                <span>{user.xp} XP au total</span>
                <span>
                  {user.levelProgress.current}/{user.levelProgress.needed} vers le niveau {user.level + 1}
                </span>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/10">
                <motion.div initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 1 }} className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-1 lg:grid-cols-3">
            <div className="rounded-2xl bg-orange-500/10 px-4 py-3 text-center">
              <p className="font-display text-2xl font-bold text-orange-200">🔥 {user.streak}</p>
              <p className="text-[11px] text-white/55">série</p>
            </div>
            <div className="rounded-2xl bg-amber-500/10 px-4 py-3 text-center">
              <p className="font-display text-2xl font-bold text-amber-200">🏅 {user.bestStreak}</p>
              <p className="text-[11px] text-white/55">record</p>
            </div>
            <Link href="/shop" className="rounded-2xl bg-cyan-500/10 px-4 py-3 text-center transition hover:bg-cyan-500/20">
              <p className="font-display text-2xl font-bold text-cyan-200">💎 {economy?.balance ?? 0}</p>
              <p className="text-[11px] text-white/55">gemmes</p>
            </Link>
          </div>
        </div>
      </section>

      <CompanionPanel xp={user.xp} level={user.level} shop={!!config?.features.shop} />

      <section id="apparence" className="glass scroll-mt-24 p-6">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Paintbrush size={20} /> Apparence
        </h2>
        <p className="mt-1 text-sm text-white/55">Changez le fond de l&apos;application avec un thème et équipez vos objets achetés ou gagnés.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {config?.features.themeSwitch && (
            <label className="space-y-2 text-sm font-semibold">
              <span className="block">Thème et fond</span>
              <select className="input w-full" value={theme} onChange={(e) => {
                const next = parseTheme(e.target.value);
                if (next) setTheme(next);
              }}>
                {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
          )}
          <label className="space-y-2 text-sm font-semibold">
            <span className="block">Cadre de profil</span>
            <select className="input w-full" value={profile?.frame ?? ""} disabled={!economy || appearanceSaving} onChange={(e) => void saveAppearance("frame", e.target.value)}>
              <option value="">Aucun cadre</option>
              {ownedCosmetics.filter((item) => item.category === "frame").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm font-semibold">
            <span className="block">Palette de fond</span>
            <select className="input w-full" value={profile?.palette ?? ""} disabled={!economy || appearanceSaving} aria-describedby="palette-help" onChange={(e) => void saveAppearance("palette", e.target.value)}>
              <option value="">Couleurs du thème</option>
              {ownedCosmetics.filter((item) => item.category === "palette").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <p id="palette-help" className="mt-3 text-sm text-white/60">
          Les palettes de la boutique sont visibles uniquement avec le thème Dark. Votre choix reste enregistré lorsque vous utilisez un autre thème.
        </p>
        {profile?.palette && theme !== "academy" && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm">
            <p>Votre palette est équipée, mais le thème actuel masque ses couleurs.</p>
            {config?.features.themeSwitch && <button type="button" className="btn-secondary py-2 text-sm" onClick={() => setTheme("academy")}>Activer le thème Dark</button>}
          </div>
        )}
        {config?.features.shop && (
          <Link href="/shop" className="btn-secondary mt-4 inline-flex py-2 text-sm">Obtenir des cadres et des palettes dans la boutique →</Link>
        )}
        <p className="mt-3 text-xs text-white/50" role="status">{appearanceSaving ? "Enregistrement de l’apparence…" : "Les cadres et palettes possédés sont disponibles dans les listes ci-dessus."}</p>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {STAT_LABELS.map(([key, label, emoji], i) => (
          <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="glass p-4">
            <p className="text-2xl">{emoji}</p>
            <p className="mt-1 font-display text-3xl font-bold">{stats[key]}</p>
            <p className="text-xs text-white/55">{label}</p>
          </motion.div>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="glass p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <Users size={20} className="text-sky-300" /> Équipe et partage
          </h2>
          <p className="mt-1 text-sm text-white/55">Votre équipe cumule l&apos;XP de ses membres dans le classement des équipes.</p>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveProfile({ team: team.trim() || null });
            }}
          >
            <input className="input py-2.5 text-sm" list="known-teams" value={team} onChange={(e) => setTeam(e.target.value)} maxLength={60} placeholder="Ex. Squad Paiement" aria-label="Équipe" />
            <datalist id="known-teams">
              {teams.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <button className="btn-secondary shrink-0" type="submit">
              Enregistrer
            </button>
          </form>
          {config?.features.teams && (
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <input type="checkbox" checked={profile?.shareAchievements ?? false} onChange={(e) => void saveProfile({ shareAchievements: e.target.checked })} className="mt-1 accent-violet-500" />
              <span>
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Megaphone size={15} className="text-violet-300" /> Publier mes réussites sur le canal Teams de l&apos;équipe
                </span>
                <span className="mt-0.5 block text-xs text-white/50">Niveaux, badges, Trônes conquis et parcours terminés. Sans votre accord, vous apparaissez de façon anonyme.</span>
              </span>
            </label>
          )}
        </section>

        <section className="glass p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <Gem size={20} className="text-cyan-300" /> Portefeuille
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {boosts.length > 0 ? (
              boosts.map(([id, n]) => (
                <span key={id} className="chip border-white/10 bg-white/5 py-1.5">
                  {BOOST_LABELS[id]} ×{n}
                </span>
              ))
            ) : (
              <span className="text-sm text-white/50">Aucun bonus en réserve.</span>
            )}
          </div>
          <ul className="mt-4 max-h-56 divide-y divide-white/5 overflow-y-auto text-sm">
            {ledger.length === 0 && <li className="py-2 text-white/50">Aucun mouvement pour l&apos;instant.</li>}
            {ledger.map((l, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 truncate">{l.reason}</span>
                <span className="text-xs text-white/40">{formatDate(l.at)}</span>
                <span className={clsx("w-14 text-right font-semibold tabular-nums", l.amount >= 0 ? "text-emerald-300" : "text-rose-300")}>
                  {l.amount >= 0 ? "+" : ""}
                  {l.amount}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="glass p-6">
        <h2 className="font-display text-xl font-bold">📅 Votre activité sur 12 semaines</h2>
        <div className="mt-4">
          <Heatmap days={heatmap} />
        </div>
      </section>

      <section className="glass p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">
            🏆 Badges <span className="text-sm font-normal text-white/50">({earned}/{badges.length})</span>
          </h2>
          {config?.features.leaderboard && (
            <Link href="/leaderboard" className="btn-ghost text-sm">
              <Trophy size={15} /> Voir les classements
            </Link>
          )}
        </div>
        <div className="mt-4 space-y-5">
          {BADGE_GROUPS.map(([cat, label]) => {
            const group = badges.filter((b) => b.category === cat);
            if (group.length === 0) return null;
            return (
              <div key={cat}>
                <h3 className="mb-2 text-sm font-semibold text-white/70">
                  {label} <span className="font-normal text-white/45">({group.filter((b) => b.awardedAt).length}/{group.length})</span>
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {group.map((b) => (
                    <div key={b.id} className={clsx("rounded-2xl border p-4 text-center transition", b.awardedAt ? "border-fuchsia-400/30 bg-gradient-to-br from-violet-500/15 to-fuchsia-500/10" : "border-white/5 bg-white/[0.02] opacity-50 grayscale")}>
                      <p className="text-4xl">{b.emoji}</p>
                      <p className="mt-2 text-sm font-bold">{b.name}</p>
                      <p className="mt-0.5 text-[11px] text-white/55">{b.description}</p>
                      {b.awardedAt && <p className="mt-1 text-[10px] text-fuchsia-200/70">{new Date(b.awardedAt).toLocaleDateString("fr-FR")}</p>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section id="laboratoire" className="glass scroll-mt-24 p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <FlaskConical size={20} /> Laboratoire
          </h2>
          <p className="mt-1 text-sm text-white/55">Configuration et fonctionnalités actives sur cette instance.</p>
          {config && (
            <>
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-sm font-semibold">Moteur d&apos;IA</p>
                <div className="mt-2 flex gap-1 rounded-xl bg-black/20 p-1">
                  {(["litellm", "mock"] as const).map((m) => (
                    <button
                      key={m}
                      disabled={!config.features.runtimeToggle}
                      onClick={() => toggleLlm(m)}
                      className={clsx("min-w-0 flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed", config.llmMode === m ? "on-accent bg-violet-500 text-white" : "text-white/60 hover:text-white")}
                    >
                      {m === "litellm" ? `🧠 ${config.llmProvider === "copilot" ? "Copilot local" : "IA générative"}` : "🎭 Démo (simulé)"}
                    </button>
                  ))}
                </div>
                {!config.features.runtimeToggle && <p className="mt-2 text-xs text-white/40">Bascule à chaud désactivée (FEATURE_RUNTIME_TOGGLE=false).</p>}
              </div>
              {config.llmMode === "mock" && (
                <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/5 p-4">
                  <p className="text-sm font-semibold">Repartir de zéro en démo</p>
                  <p className="mt-1 text-xs text-white/60">Efface vos parcours, entraînements, XP, séries, badges, gemmes, achats, cartes et scores. Votre identité reste la même. Les autres joueurs ne sont pas réinitialisés.</p>
                  <button type="button" className="btn-secondary mt-3 border-rose-400/40 py-2 text-sm" disabled={resetting} onClick={() => void resetProgress()}>
                    <RotateCcw size={15} /> {resetting ? "Réinitialisation…" : "Réinitialiser ma progression"}
                  </button>
                </div>
              )}
              {economy?.demoAdmin.available && (
                <div className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/5 p-4">
                  <p className="text-sm font-semibold">Administrateur de démo (poste local)</p>
                  <p className="mt-1 text-xs text-white/60">
                    Donne le rôle administrateur à ce navigateur pour tester l&apos;administration (saisons, publication, date simulée). Disponible uniquement en local : jamais sur une instance
                    déployée.
                  </p>
                  <button type="button" className="btn-secondary mt-3 border-amber-400/40 py-2 text-sm" disabled={demoSwitching} onClick={() => void toggleDemoAdmin(!economy.demoAdmin.active)}>
                    <Shield size={15} /> {economy.demoAdmin.active ? "Redevenir apprenant" : "Passer administrateur"}
                  </button>
                </div>
              )}
              <ul className="mt-4 space-y-1.5 text-sm">
                <li className="flex justify-between">
                  <span className="text-white/60">Stockage</span>
                  <span className="font-mono">{STORE_LABELS[config.storeMode]}</span>
                </li>
                {Object.entries(config.features).map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span className="text-white/60">{k}</span>
                    <span className={v ? "text-emerald-300" : "text-white/35"}>{v ? "● actif" : "○ inactif"}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                {economy?.isAdmin && (
                  <Link href="/admin" className="btn-secondary py-2 text-sm">
                    <Shield size={15} /> Administration
                  </Link>
                )}
                {config.features.publicApi && (
                  <Link href="/developers" className="btn-secondary py-2 text-sm">
                    <BookOpen size={15} /> API et intégrations
                  </Link>
                )}
              </div>
            </>
          )}
        </section>

        {economy?.identity.via === "sso" ? (
          <section className="glass p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <ShieldCheck size={20} /> Connexion d&apos;entreprise
            </h2>
            <p className="mt-1 text-sm text-white/55">Votre progression est rattachée à votre compte SSO : elle vous suit sur tous vos navigateurs, sans code à conserver.</p>
            <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-4">
              <p className="text-xs text-white/50 uppercase">Identité</p>
              <p className="mt-1 truncate font-mono text-sm">{economy.identity.email}</p>
              <p className="mt-2 text-xs text-white/55">Rôle : {economy.isAdmin ? "Administrateur" : "Apprenant"}</p>
            </div>
            {config?.auth.logoutUrl && (
              <a href={appPath(config.auth.logoutUrl)} className="btn-secondary mt-4 py-2 text-sm">
                <LogOut size={15} /> Se déconnecter
              </a>
            )}
          </section>
        ) : (
        <section className="glass p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <KeyRound size={20} /> Code de récupération
          </h2>
          <p className="mt-1 text-sm text-white/55">Ce code personnel permet de retrouver votre progression sur un autre navigateur. Ne le partagez pas.</p>
          {config?.auth.mode === "hybrid" && config.auth.loginUrl && (
            <a href={`${appPath(config.auth.loginUrl)}?returnTo=${encodeURIComponent(appPath("/profile"))}`} className="btn-primary mt-4 w-full justify-center py-2.5 text-sm">
              <ShieldCheck size={16} /> Se connecter avec le SSO d&apos;entreprise
            </a>
          )}
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-white/10 bg-black/30 p-3 font-mono text-sm">
            <span className={clsx("flex-1 truncate", !showCode && "blur-sm select-none")}>{user.id}</span>
            <button className="btn-ghost p-1.5" onClick={() => setShowCode((s) => !s)} aria-label={showCode ? "Masquer le code" : "Afficher le code"}>
              {showCode ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button
              className="btn-ghost p-1.5"
              onClick={async () => {
                await navigator.clipboard.writeText(user.id);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              aria-label="Copier le code"
            >
              {copied ? <Check size={16} className="text-emerald-300" /> : <Copy size={16} />}
            </button>
          </div>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void restore();
            }}
          >
            <input className="input py-2.5 font-mono text-sm" placeholder="Coller un code pour restaurer" value={restoreCode} onChange={(e) => setRestoreCode(e.target.value)} aria-label="Code de récupération" />
            <button className="btn-secondary shrink-0" disabled={restoreCode.trim().length < 36}>
              Restaurer
            </button>
          </form>
        </section>
        )}
      </div>

      <div className="flex justify-center pt-6">
        <Mascot size={70} accessory={profile?.mascot} />
      </div>
    </div>
  );
}
