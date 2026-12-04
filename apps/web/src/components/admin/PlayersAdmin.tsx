"use client";

import clsx from "clsx";
import { Ban, Gem, Search, ShieldCheck, Sparkles, Trophy, UserRound, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { Section } from "@/components/ui/Page";
import { idempotencyKey } from "@/lib/client/api";
import { formatDate } from "@/lib/client/labels";

type Call = <T>(path: string, init?: RequestInit & { json?: unknown }) => Promise<T>;

interface PlayerRow {
  id: string;
  displayName: string;
  avatar: string;
  xp: number;
  level: number;
  gems: number;
  lastActiveDate: string | null;
  banned: boolean;
}

interface PlayerDetail extends Omit<PlayerRow, "banned"> {
  levelTitle: string;
  streak: number;
  createdAt: string;
  team: string | null;
  ban: { reason: string; by: string; at: string } | null;
  banMode: "durable" | "demo" | null;
  season: { seasonId: string; name: string; finalized: boolean; xp: number; rank: number | null } | null;
  history: { action: string; detail: string; by: string; at: string }[];
}

const ACTION_ICONS: Record<string, string> = { gems: "💎", level: "⭐", season: "🏆", ban: "⛔", unban: "✅", chat: "💬" };

/** Recherche de joueurs puis actions de modération : gemmes, niveau, classement de saison, bannissement. */
export function PlayersAdmin({ call, myId }: { call: Call; myId: string | null }) {
  const { toast, refreshUser } = useApp();
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<PlayerRow[] | null>(null);
  const [selected, setSelected] = useState<PlayerDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [gems, setGems] = useState({ amount: 50, reason: "" });
  const [level, setLevel] = useState(1);
  const [seasonDelta, setSeasonDelta] = useState(100);
  const [banReason, setBanReason] = useState("");

  const search = useCallback(
    async (q: string) => {
      try {
        const res = await call<{ users: PlayerRow[] }>(`/admin/users?q=${encodeURIComponent(q)}&limit=30`);
        setRows(res.users);
      } catch (e) {
        toast((e as Error).message, "error");
      }
    },
    [call, toast],
  );

  useEffect(() => {
    const t = setTimeout(() => void search(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query, search]);

  const open = async (id: string) => {
    try {
      const detail = await call<PlayerDetail>(`/admin/users/${encodeURIComponent(id)}`);
      setSelected(detail);
      setLevel(detail.level);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const act = async (path: string, init: RequestInit & { json?: unknown }, success: string): Promise<boolean> => {
    if (!selected) return false;
    setBusy(true);
    try {
      const detail = await call<PlayerDetail>(`/admin/users/${encodeURIComponent(selected.id)}${path}`, init);
      setSelected(detail);
      setRows((r) => r?.map((p) => (p.id === detail.id ? { ...p, xp: detail.xp, level: detail.level, gems: detail.gems, banned: !!detail.ban } : p)) ?? r);
      toast(success, "success");
      if (detail.id === myId) void refreshUser();
      return true;
    } catch (e) {
      toast((e as Error).message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const moveGems = (sign: 1 | -1) =>
    act("/gems", { method: "POST", json: { amount: sign * Math.abs(gems.amount), reason: gems.reason }, headers: { "Idempotency-Key": idempotencyKey() } }, `${sign > 0 ? "+" : "−"}${Math.abs(gems.amount)} 💎 pour ${selected?.displayName}.`)    .then((ok) => ok && setGems((g) => ({ ...g, reason: "" })));

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <Users size={20} className="text-cyan-300" /> Joueurs
        </span>
      }
      subtitle="Recherchez un joueur pour créditer ou débiter des gemmes, modifier son niveau, ajuster son classement de saison ou le bannir. Chaque action est tracée."
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="glass flex max-h-[34rem] flex-col p-4">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-white/40" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} className="input py-2.5 pl-9 text-sm" placeholder="Nom ou identifiant…" aria-label="Rechercher un joueur" />
            </label>
            {myId && (
              <button type="button" className="btn-secondary shrink-0 py-2 text-sm" onClick={() => void open(myId)}>
                <UserRound size={15} /> Moi
              </button>
            )}
          </div>
          <ul className="mt-3 -mx-1 flex-1 space-y-1 overflow-y-auto px-1" aria-label="Résultats">
            {rows === null && <li className="skeleton h-12" />}
            {rows?.length === 0 && <li className="p-3 text-sm text-white/50">Aucun joueur trouvé.</li>}
            {rows?.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => void open(p.id)}
                  className={clsx("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/5", selected?.id === p.id && "bg-violet-500/15 ring-1 ring-violet-400/40")}
                >
                  <span className="text-2xl">{p.avatar}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 truncate font-semibold">
                      {p.displayName}
                      {p.id === myId && <span className="chip border-violet-400/40 py-0 text-[10px] text-violet-200">moi</span>}
                      {p.banned && <span className="chip border-rose-400/50 bg-rose-500/15 py-0 text-[10px] text-rose-200">banni</span>}
                    </span>
                    <span className="text-xs text-white/50">
                      Niv. {p.level} · {p.xp.toLocaleString("fr-FR")} XP · {p.gems.toLocaleString("fr-FR")} 💎
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass p-5">
          {!selected ? (
            <p className="flex h-full min-h-40 items-center justify-center text-center text-sm text-white/50">Sélectionnez un joueur dans la liste.</p>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <span className="text-4xl">{selected.avatar}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-xl font-bold">{selected.displayName}</p>
                  <p className="text-xs text-white/50">
                    Niv. {selected.level} ({selected.levelTitle}) · {selected.xp.toLocaleString("fr-FR")} XP · {selected.gems.toLocaleString("fr-FR")} 💎 · série {selected.streak} j{selected.team ? ` · ${selected.team}` : ""}
                  </p>
                  <p className="truncate font-mono text-[10px] text-white/35">{selected.id}</p>
                </div>
              </div>
              {selected.ban && (
                <p className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-sm text-rose-100">
                  ⛔ Banni le {formatDate(selected.ban.at)} par {selected.ban.by} : {selected.ban.reason}
                </p>
              )}

              <fieldset disabled={busy} className="space-y-2">
                <legend className="flex items-center gap-1.5 text-sm font-semibold">
                  <Gem size={14} className="text-cyan-300" /> Gemmes
                </legend>
                <div className="flex flex-wrap gap-2">
                  <input type="number" min={1} max={100000} value={gems.amount} onChange={(e) => setGems((g) => ({ ...g, amount: Math.max(1, Number(e.target.value) || 1) }))} className="input w-28 py-2 text-sm" aria-label="Nombre de gemmes" />
                  <input value={gems.reason} onChange={(e) => setGems((g) => ({ ...g, reason: e.target.value }))} className="input min-w-40 flex-1 py-2 text-sm" placeholder="Motif (visible dans son historique)" maxLength={120} />
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn-primary py-2 text-sm" disabled={gems.reason.trim().length < 3} onClick={() => void moveGems(1)}>
                    + Créditer
                  </button>
                  <button type="button" className="btn-secondary py-2 text-sm" disabled={gems.reason.trim().length < 3} onClick={() => void moveGems(-1)}>
                    − Débiter
                  </button>
                </div>
              </fieldset>

              <fieldset disabled={busy} className="space-y-2">
                <legend className="flex items-center gap-1.5 text-sm font-semibold">
                  <Sparkles size={14} className="text-amber-300" /> Niveau
                </legend>
                <div className="flex flex-wrap items-center gap-2">
                  <input type="number" min={1} max={200} value={level} onChange={(e) => setLevel(Math.min(200, Math.max(1, Number(e.target.value) || 1)))} className="input w-24 py-2 text-sm" aria-label="Niveau" />
                  <button type="button" className="btn-secondary py-2 text-sm" disabled={level === selected.level} onClick={() => void act("/level", { method: "POST", json: { level } }, `Niveau ${level} appliqué.`)}>
                    Définir le niveau
                  </button>
                  <span className="text-xs text-white/45">L&apos;XP totale est placée au début du niveau choisi.</span>
                </div>
              </fieldset>

              <fieldset disabled={busy || !selected.season || selected.season.finalized} className="space-y-2">
                <legend className="flex items-center gap-1.5 text-sm font-semibold">
                  <Trophy size={14} className="text-amber-300" /> Classement de saison
                </legend>
                {selected.season ? (
                  <>
                    <p className="text-xs text-white/55">
                      « {selected.season.name} » : {selected.season.xp.toLocaleString("fr-FR")} XP · {selected.season.rank ? `${selected.season.rank}e` : "pas encore classé"}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input type="number" min={1} max={100000} value={seasonDelta} onChange={(e) => setSeasonDelta(Math.max(1, Number(e.target.value) || 1))} className="input w-28 py-2 text-sm" aria-label="XP de saison" />
                      <button type="button" className="btn-secondary py-2 text-sm" onClick={() => void act("/season", { method: "POST", json: { xpDelta: seasonDelta } }, `+${seasonDelta} XP de saison.`)}>
                        + Bonus
                      </button>
                      <button type="button" className="btn-secondary py-2 text-sm" onClick={() => void act("/season", { method: "POST", json: { xpDelta: -seasonDelta } }, `−${seasonDelta} XP de saison.`)}>
                        − Pénalité
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-white/45">Aucune saison en cours.</p>
                )}
              </fieldset>

              <fieldset disabled={busy || selected.id === myId} className="space-y-2">
                <legend className="flex items-center gap-1.5 text-sm font-semibold">
                  <Ban size={14} className="text-rose-300" /> Bannissement
                </legend>
                {selected.ban ? (
                  <button type="button" className="btn-secondary py-2 text-sm" onClick={() => void act("/ban", { method: "DELETE" }, "Bannissement levé.")}>
                    <ShieldCheck size={15} /> Lever le bannissement
                  </button>
                ) : selected.id === myId ? (
                  <p className="text-xs text-white/45">Vous ne pouvez pas vous bannir vous-même.</p>
                ) : !selected.banMode ? (
                  <p className="text-xs text-amber-200/80">
                    Indisponible : les joueurs ont des identités anonymes (<code>AUTH_MODE=browser</code> ou <code>hybrid</code>) et un joueur banni en recréerait une en effaçant ses cookies. Activez <code>AUTH_MODE=sso</code> pour bannir durablement.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selected.banMode === "demo" && (
                      <p className="text-xs text-white/45">Démo locale : en déploiement, le bannissement n&apos;est disponible qu&apos;avec <code>AUTH_MODE=sso</code>.</p>
                    )}
                  <div className="flex flex-wrap gap-2">
                    <input value={banReason} onChange={(e) => setBanReason(e.target.value)} className="input min-w-40 flex-1 py-2 text-sm" placeholder="Motif du bannissement" maxLength={200} />
                    <button
                      type="button"
                      className="btn-secondary py-2 text-sm text-rose-200"
                      disabled={banReason.trim().length < 3}
                      onClick={() => {
                        if (!window.confirm(`Bannir ${selected.displayName} ? Il n'aura plus accès au site et disparaîtra des classements.`)) return;
                        void act("/ban", { method: "POST", json: { reason: banReason } }, `${selected.displayName} est banni.`).then((ok) => ok && setBanReason(""));
                      }}
                    >
                      <Ban size={15} /> Bannir
                    </button>
                  </div>
                  </div>
                )}
              </fieldset>

              {selected.history.length > 0 && (
                <div>
                  <p className="text-sm font-semibold">Historique administrateur</p>
                  <ul className="mt-1.5 max-h-40 space-y-1 overflow-y-auto text-xs text-white/60">
                    {selected.history.map((h, i) => (
                      <li key={`${h.at}-${i}`}>
                        {ACTION_ICONS[h.action] ?? "•"} {formatDate(h.at)} — {h.detail} <span className="text-white/35">({h.by})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
