"use client";

import clsx from "clsx";
import { ArrowRightLeft, Check, Gift, GraduationCap, Package, Recycle, Search, Store, Swords, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { BoosterOpening, type DrawnCard } from "@/components/cards/BoosterOpening";
import { CardQuiz } from "@/components/cards/CardQuiz";
import { ConceptCardView, RARITY_STYLE } from "@/components/cards/ConceptCard";
import { useApp } from "@/components/Providers";
import { EmptyState, PageHeader } from "@/components/ui/Page";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { v1 } from "@/lib/client/api";
import { formatDate } from "@/lib/client/labels";
import { CARD_DOMAINS, CARDS, DOMAIN_META, FAMILY_META, familiesOf, MASTERY_REWARDS, RARITIES, RARITY_META, type CardDomain, type CardFamily, type ConceptCard, type Rarity } from "@arena/domain/cards/catalog";

interface Collection {
  cards: Record<string, number>;
  mastered: Record<string, string>;
  owned: number;
  masteredCount: number;
  total: number;
  completion: number;
  mastery: number;
  toMaster: number;
  dailyAvailable: boolean;
  boostersOpened: number;
  battleRewardsLeft: number;
}
interface TradeView {
  id: string;
  from: { name: string; avatar: string };
  toName: string | null;
  offer: ConceptCard;
  request: ConceptCard;
  status: "open" | "accepted" | "declined" | "cancelled";
  createdAt: string;
  mine: boolean;
}

const TABS = [
  { id: "album", label: "Album", icon: Package },
  { id: "trades", label: "Échanges", icon: ArrowRightLeft },
  { id: "battle", label: "Duel", icon: Swords },
] as const;

const STATUS_FILTERS = [
  { id: "all", label: "Toutes" },
  { id: "toMaster", label: "À maîtriser" },
  { id: "mastered", label: "Maîtrisées" },
  { id: "missing", label: "Manquantes" },
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number]["id"];

const AlbumCell = memo(function AlbumCell({ card, quantity, mastered, onOpen }: { card: ConceptCard; quantity: number; mastered: boolean; onOpen: (card: ConceptCard) => void }) {
  return (
    <div className="card-cell">
      <ConceptCardView card={card} size="sm" owned={quantity > 0} quantity={quantity} mastered={quantity > 0 ? mastered : undefined} onClick={quantity > 0 ? () => onOpen(card) : undefined} />
    </div>
  );
});

function MiniCard({ card, owned }: { card: ConceptCard; owned?: number }) {
  return (
    <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5">
      <span className="text-xl">{card.emoji}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{card.name}</span>
        <span className={clsx("block text-[11px]", RARITY_STYLE[card.rarity].text)}>
          {RARITY_STYLE[card.rarity].gems} {RARITY_META[card.rarity].label}
          {owned !== undefined && <span className="text-white/45"> · possédée ×{owned}</span>}
        </span>
      </span>
    </span>
  );
}

export default function CardsPage() {
  const router = useRouter();
  const { toast, economy, refreshUser } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("album");
  const [col, setCol] = useState<Collection | null>(null);
  const [opening, setOpening] = useState<{ cards: DrawnCard[]; label: string } | null>(null);
  const [domain, setDomain] = useState<CardDomain | "all">("all");
  const [family, setFamily] = useState<CardFamily | "all">("all");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<ConceptCard | null>(null);
  const [quizCard, setQuizCard] = useState<ConceptCard | null>(null);
  const [recycleQty, setRecycleQty] = useState(1);
  const [trades, setTrades] = useState<{ outgoing: TradeView[]; incoming: TradeView[]; market: TradeView[] } | null>(null);
  const [offer, setOffer] = useState<string>("");
  const [request, setRequest] = useState<string>("");
  const [recipient, setRecipient] = useState("");

  const load = useCallback(() => {
    v1<Collection>("/cards/collection")
      .then(setCol)
      .catch((e: Error) => toast(e.message, "error"));
  }, [toast]);
  const loadTrades = useCallback(() => {
    v1<{ outgoing: TradeView[]; incoming: TradeView[]; market: TradeView[] }>("/cards/trades")
      .then(setTrades)
      .catch((e: Error) => toast(e.message, "error"));
  }, [toast]);

  useEffect(load, [load]);
  useEffect(() => {
    if (tab === "trades") loadTrades();
  }, [tab, loadTrades]);

  const boosters = economy?.inventory["card-booster"] ?? 0;
  const prestige = economy?.inventory["card-booster-prestige"] ?? 0;
  const festive = economy?.inventory["card-booster-festive"] ?? 0;
  const qty = (id: string) => col?.cards[id] ?? 0;
  const isMastered = (id: string) => Boolean(col?.mastered?.[id]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CARDS.filter((c) => {
      const n = col?.cards[c.id] ?? 0;
      const m = Boolean(col?.mastered?.[c.id]);
      if (domain !== "all" && FAMILY_META[c.family].domain !== domain) return false;
      if (family !== "all" && c.family !== family) return false;
      if (rarity !== "all" && c.rarity !== rarity) return false;
      if (status === "toMaster" && !(n > 0 && !m)) return false;
      if (status === "mastered" && !m) return false;
      if (status === "missing" && n > 0) return false;
      return !q || `${c.name} ${c.definition}`.toLowerCase().includes(q);
    });
  }, [domain, family, rarity, status, query, col]);

  const domainStats = useMemo(
    () =>
      Object.fromEntries(
        CARD_DOMAINS.map((d) => {
          const cards = CARDS.filter((c) => FAMILY_META[c.family].domain === d);
          return [d, { total: cards.length, owned: cards.filter((c) => (col?.cards[c.id] ?? 0) > 0).length, mastered: cards.filter((c) => col?.mastered?.[c.id]).length }];
        }),
      ) as Record<CardDomain, { total: number; owned: number; mastered: number }>,
    [col],
  );

  const toMasterCards = useMemo(() => CARDS.filter((c) => (col?.cards[c.id] ?? 0) > 0 && !col?.mastered?.[c.id]), [col]);
  const nextToMaster = (after?: string) => toMasterCards.find((c) => c.id !== after && !col?.mastered?.[c.id]) ?? null;

  const openDetail = useCallback((c: ConceptCard) => {
    setDetail(c);
    setRecycleQty(1);
  }, []);

  const markMastered = useCallback((cardId: string) => {
    setCol((c) => (c ? { ...c, mastered: { ...c.mastered, [cardId]: new Date().toISOString() }, masteredCount: c.masteredCount + (c.mastered?.[cardId] ? 0 : 1), toMaster: Math.max(0, c.toMaster - (c.mastered?.[cardId] ? 0 : 1)) } : c));
  }, []);

  const openDaily = async () => {
    try {
      const { cards } = await v1<{ cards: DrawnCard[] }>("/cards/daily", { method: "POST" });
      setOpening({ cards, label: "Booster du jour" });
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };
  const openBooster = async (kind: "standard" | "prestige" | "festive" = "standard") => {
    try {
      const { cards } = await v1<{ cards: DrawnCard[] }>(`/cards/boosters/open?kind=${kind}`, { method: "POST" });
      setOpening({ cards, label: kind === "prestige" ? "Booster Prestige" : kind === "festive" ? "Booster de Noël" : "5 cartes" });
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const recycle = async () => {
    if (!detail) return;
    try {
      const res = await v1<{ recycled: number; coins: number }>("/cards/recycle", { method: "POST", json: { cardId: detail.id, quantity: recycleQty } });
      toast(`${res.recycled} doublon${res.recycled > 1 ? "s" : ""} recyclé${res.recycled > 1 ? "s" : ""} : +${res.coins} gemmes.`, "success");
      setRecycleQty(1);
      load();
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const createTrade = async () => {
    if (!offer || !request) return toast("Choisissez la carte proposée et la carte souhaitée.", "error");
    try {
      await v1("/cards/trades", { method: "POST", json: { offerCardId: offer, requestCardId: request, toUserName: recipient.trim() || null } });
      toast(recipient.trim() ? `Proposition envoyée à ${recipient.trim()}.` : "Proposition publiée sur le marché.", "success");
      setOffer("");
      setRequest("");
      setRecipient("");
      loadTrades();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const respond = async (id: string, action: "accept" | "decline" | "cancel") => {
    try {
      await v1(`/cards/trades/${id}/${action}`, { method: "POST" });
      toast(action === "accept" ? "Échange réalisé : la carte a rejoint votre album." : action === "decline" ? "Proposition refusée." : "Proposition annulée.", "success");
      loadTrades();
      load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const startBattle = async () => {
    try {
      const { id } = await v1<{ id: string }>("/cards/battles", { method: "POST", json: {} });
      router.push(`/cards/battle/${id}`);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const ownedCards = CARDS.filter((c) => qty(c.id) > 0).sort((a, b) => qty(b.id) - qty(a.id));
  const missingCards = CARDS.filter((c) => qty(c.id) === 0);
  const battleCards = ownedCards.filter((c) => isMastered(c.id));
  const masteredCount = col?.masteredCount ?? 0;
  const masteryPct = Math.round((masteredCount / CARDS.length) * 100);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <AnimatePresence>
        {opening && (
          <BoosterOpening
            cards={opening.cards}
            label={opening.label}
            onClose={() => {
              setOpening(null);
              load();
            }}
            onMaster={(cardId) => {
              setOpening(null);
              load();
              setQuizCard(CARDS.find((c) => c.id === cardId) ?? null);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {quizCard && (
          <CardQuiz
            key={quizCard.id}
            card={quizCard}
            onClose={() => setQuizCard(null)}
            onMastered={markMastered}
            onNext={nextToMaster(quizCard.id) ? () => setQuizCard(nextToMaster(quizCard.id)) : undefined}
            nextLabel={nextToMaster(quizCard.id) ? `Maîtriser « ${nextToMaster(quizCard.id)!.name} »` : undefined}
          />
        )}
      </AnimatePresence>

      <PageHeader
        eyebrow="Collectionner & apprendre"
        emoji="🃏"
        title="Les cartes concepts"
        subtitle="Collectionnez les concepts clés du développement, de l'assurance et de la banque. Une carte obtenue n'est vraiment à vous qu'une fois son quiz de maîtrise réussi."
        actions={
          <div className="flex items-center gap-4">
            <ProgressRing value={masteryPct / 100} size={72} stroke={7}>
              <span className="text-sm font-bold">{masteryPct} %</span>
            </ProgressRing>
            <div className="text-sm">
              <p className="font-display text-xl font-bold tabular-nums">
                {masteredCount}/{col?.total ?? CARDS.length}
              </p>
              <p className="text-white/50">cartes maîtrisées</p>
              <p className="text-xs text-white/40">{col?.owned ?? 0} découvertes</p>
            </div>
          </div>
        }
      />

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <motion.div whileHover={{ y: -3 }} className={clsx("glass-strong relative flex flex-wrap items-center gap-4 overflow-hidden p-5 sm:flex-nowrap sm:gap-5", col?.dailyAvailable && "border-emerald-400/40")}>
          <div className="pointer-events-none absolute -right-10 -bottom-10 h-40 w-40 rounded-full bg-emerald-400/20 blur-3xl" />
          <Gift size={36} className="shrink-0 text-emerald-300" />
          <div className="min-w-0 flex-1 basis-48">
            <p className="font-display text-lg font-bold">Booster du jour</p>
            <p className="text-sm text-white/55">{col?.dailyAvailable ? "3 cartes offertes, chaque jour." : "Déjà ouvert aujourd'hui. Revenez demain !"}</p>
          </div>
          <button type="button" onClick={openDaily} disabled={!col?.dailyAvailable} className="btn-success w-full shrink-0 sm:w-auto">
            Ouvrir
          </button>
        </motion.div>
        <motion.div whileHover={{ y: -3 }} className="glass-strong relative flex flex-wrap items-center gap-4 overflow-hidden p-5 sm:flex-nowrap sm:gap-5">
          <div className="pointer-events-none absolute -right-10 -bottom-10 h-40 w-40 rounded-full bg-violet-400/25 blur-3xl" />
          <Package size={36} className="shrink-0 text-violet-300" />
          <div className="min-w-0 flex-1 basis-48">
            <p className="font-display text-lg font-bold">Boosters premium</p>
            <p className="text-sm text-white/55">
              {boosters + prestige + festive > 0
                ? [boosters > 0 && `${boosters} classique${boosters > 1 ? "s" : ""} (1 rare min.)`, prestige > 0 && `${prestige} Prestige (1 épique min.)`, festive > 0 && `${festive} Noël (1 épique min.)`].filter(Boolean).join(" · ")
                : "Classique (1 rare garantie) ou Prestige (1 épique garantie), en vente à la boutique."}
            </p>
          </div>
          {boosters + prestige + festive > 0 ? (
            <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto sm:flex-col [&>*]:flex-1">
              {boosters > 0 && (
                <button type="button" onClick={() => openBooster("standard")} className="btn-primary">
                  Ouvrir
                </button>
              )}
              {prestige > 0 && (
                <button type="button" onClick={() => openBooster("prestige")} className="btn prestige-btn">
                  ✨ Prestige
                </button>
              )}
              {festive > 0 && (
                <button type="button" onClick={() => openBooster("festive")} className="btn-success">
                  🎁 Noël
                </button>
              )}
            </div>
          ) : (
            <Link href="/shop" className="btn-secondary w-full shrink-0 sm:w-auto">
              <Store size={16} /> Boutique
            </Link>
          )}
        </motion.div>
      </div>

      {toMasterCards.length > 0 && (
        <div className="glass mt-4 flex flex-wrap items-center gap-4 border-amber-300/30 p-4">
          <GraduationCap size={30} className="shrink-0 text-amber-300" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {toMasterCards.length} carte{toMasterCards.length > 1 ? "s" : ""} à maîtriser
            </p>
            <p className="text-sm text-white/55">Relisez le concept puis réussissez 3 questions sans faute : la carte devient vraiment vôtre, rapporte de l&apos;XP et peut combattre en duel.</p>
          </div>
          <button type="button" onClick={() => setQuizCard(toMasterCards[0])} className="btn-primary shrink-0">
            🎓 Commencer
          </button>
        </div>
      )}

      <div className="mt-8 flex gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={clsx("flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition", tab === t.id ? "bg-white/10 text-white" : "text-white/55 hover:text-white")}>
              <Icon size={16} /> {t.label}
              {t.id === "trades" && (trades?.incoming.length ?? 0) > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[10px] text-white on-accent">{trades!.incoming.length}</span>}
            </button>
          );
        })}
      </div>

      {tab === "album" && (
        <div className="mt-6">
          <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {(["all", ...CARD_DOMAINS] as const).map((d) => {
              const stats = d === "all" ? { total: CARDS.length, owned: col?.owned ?? 0, mastered: masteredCount } : domainStats[d];
              const meta = d === "all" ? { label: "Tous les domaines", icon: "🌐", color: "#a78bfa" } : DOMAIN_META[d];
              const active = domain === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDomain(d);
                    setFamily("all");
                  }}
                  aria-pressed={active}
                  className={clsx("rounded-2xl border p-3 text-left transition", active ? "border-white/30 bg-white/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]")}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">
                      {meta.icon} {meta.label}
                    </span>
                    <span className="shrink-0 text-xs text-white/55 tabular-nums">
                      {stats.mastered}/{stats.total}
                    </span>
                  </span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/10" title={`${stats.owned} découvertes · ${stats.mastered} maîtrisées`}>
                    <span className="relative block h-full">
                      <span className="absolute inset-y-0 left-0 rounded-full opacity-35" style={{ width: `${(stats.owned / stats.total) * 100}%`, background: meta.color }} />
                      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(stats.mastered / stats.total) * 100}%`, background: meta.color }} />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {domain !== "all" && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(["all", ...familiesOf(domain)] as const).map((f) => (
                <button key={f} type="button" onClick={() => setFamily(f)} aria-pressed={family === f} className={clsx("chip transition", family === f ? "border-white/40 bg-white/15 text-white" : "text-white/60 hover:text-white")}>
                  {f === "all" ? "Toutes les familles" : `${FAMILY_META[f].icon} ${FAMILY_META[f].label}`}
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto">
              <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-white/40" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un concept" className="input w-full py-2 pl-9 text-sm sm:w-56" />
            </div>
            <select value={rarity} onChange={(e) => setRarity(e.target.value as Rarity | "all")} className="input w-auto py-2 text-sm" aria-label="Rareté">
              <option value="all">Toutes les raretés</option>
              {RARITIES.map((r) => (
                <option key={r} value={r}>
                  {RARITY_META[r].label}
                </option>
              ))}
            </select>
            <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-1" role="group" aria-label="Statut">
              {STATUS_FILTERS.map((s) => (
                <button key={s.id} type="button" onClick={() => setStatus(s.id)} aria-pressed={status === s.id} className={clsx("shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition", status === s.id ? "bg-white/10 text-white" : "text-white/55 hover:text-white")}>
                  {s.label}
                  {s.id === "toMaster" && toMasterCards.length > 0 && <span className="ml-1.5 rounded-full bg-amber-400/90 px-1.5 text-[10px] font-bold text-amber-950">{toMasterCards.length}</span>}
                </button>
              ))}
            </div>
            <span className="ml-auto text-sm text-white/45">
              {visible.length} carte{visible.length > 1 ? "s" : ""}
            </span>
          </div>
          <div className="mt-6 grid grid-cols-2 justify-items-center gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {visible.map((c) => (
              <AlbumCell key={c.id} card={c} quantity={qty(c.id)} mastered={isMastered(c.id)} onOpen={openDetail} />
            ))}
          </div>
          {visible.length === 0 && <EmptyState emoji="🔍" title="Aucune carte ne correspond à ces filtres" />}
        </div>
      )}

      {tab === "trades" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[380px_1fr]">
          <div className="glass h-fit p-5">
            <p className="font-display text-lg font-bold">Proposer un échange</p>
            <label className="mt-4 block text-sm text-white/60">Je propose</label>
            <select value={offer} onChange={(e) => setOffer(e.target.value)} className="input mt-1 text-sm">
              <option value="">Choisir une carte de mon album…</option>
              {ownedCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name} ({RARITY_META[c.rarity].label}) ×{qty(c.id)}
                </option>
              ))}
            </select>
            <label className="mt-3 block text-sm text-white/60">Contre</label>
            <select value={request} onChange={(e) => setRequest(e.target.value)} className="input mt-1 text-sm">
              <option value="">Choisir la carte souhaitée…</option>
              <optgroup label="Cartes manquantes">
                {missingCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji} {c.name} ({RARITY_META[c.rarity].label})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Autres cartes">
                {ownedCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji} {c.name} ({RARITY_META[c.rarity].label})
                  </option>
                ))}
              </optgroup>
            </select>
            <label className="mt-3 block text-sm text-white/60">
              Destinataire <span className="text-white/40">(pseudo exact, facultatif)</span>
            </label>
            <input value={recipient} onChange={(e) => setRecipient(e.target.value)} maxLength={40} placeholder="Laisser vide pour publier sur le marché" className="input mt-1 text-sm" />
            <button type="button" onClick={createTrade} className="btn-primary mt-4 w-full">
              <ArrowRightLeft size={16} /> Proposer
            </button>
            <p className="mt-3 text-xs text-white/45">L&apos;échange est atomique : il n&apos;aboutit que si chacun possède toujours sa carte au moment de l&apos;acceptation.</p>
          </div>
          <div className="space-y-6">
            {[
              { title: "Propositions reçues", list: trades?.incoming ?? [], empty: "Aucune proposition reçue pour le moment." },
              { title: "Marché", list: trades?.market ?? [], empty: "Le marché est vide : publiez la première offre !" },
              { title: "Mes propositions", list: trades?.outgoing ?? [], empty: "Vous n'avez encore rien proposé." },
            ].map((section) => (
              <div key={section.title}>
                <p className="mb-2 font-display font-bold">{section.title}</p>
                {section.list.length === 0 ? (
                  <p className="glass p-4 text-sm text-white/50">{section.empty}</p>
                ) : (
                  <div className="space-y-2">
                    {section.list.map((t) => (
                      <div key={t.id} className="glass flex flex-wrap items-center gap-3 p-3">
                        <span className="flex items-center gap-1.5 text-sm">
                          <span className="text-lg">{t.from.avatar}</span>
                          <span className="font-semibold">{t.mine ? "Vous" : t.from.name}</span>
                        </span>
                        <MiniCard card={t.offer} owned={qty(t.offer.id)} />
                        <ArrowRightLeft size={16} className="text-white/40" />
                        <MiniCard card={t.request} owned={qty(t.request.id)} />
                        <span className="ml-auto flex items-center gap-2">
                          {t.mine ? (
                            t.status === "open" ? (
                              <button type="button" onClick={() => respond(t.id, "cancel")} className="btn-ghost text-sm">
                                <X size={14} /> Annuler
                              </button>
                            ) : (
                              <span className={clsx("chip", t.status === "accepted" ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-200" : "border-white/10 bg-white/5 text-white/55")}>{t.status === "accepted" ? "Échangée" : t.status === "declined" ? "Refusée" : "Annulée"}</span>
                            )
                          ) : (
                            <>
                              {t.toName && (
                                <button type="button" onClick={() => respond(t.id, "decline")} className="btn-ghost text-sm">
                                  Refuser
                                </button>
                              )}
                              <button type="button" onClick={() => respond(t.id, "accept")} disabled={qty(t.request.id) === 0} className="btn-success py-2 text-sm" title={qty(t.request.id) === 0 ? "Vous ne possédez pas la carte demandée" : undefined}>
                                <Check size={14} /> Accepter
                              </button>
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "battle" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="glass-strong p-6">
            <p className="text-xs font-bold tracking-[0.2em] text-rose-300 uppercase">Duel de concepts</p>
            <h2 className="mt-1 font-display text-2xl font-bold">Affrontez l&apos;IA, carte contre carte</h2>
            <ol className="mt-4 space-y-2 text-sm text-white/70">
              <li>1. Votre deck : vos 5 meilleures cartes <strong>maîtrisées</strong>, mélangées.</li>
              <li>2. Cinq manches : à tour de rôle, vous puis l&apos;IA choisissez la caractéristique comparée.</li>
              <li>3. La plus haute valeur remporte la manche. Le meilleur des cinq gagne le duel.</li>
            </ol>
            <p className="mt-4 text-sm text-white/55">Récompenses : 25 gemmes par victoire ({col?.battleRewardsLeft ?? 0} duel{(col?.battleRewardsLeft ?? 0) > 1 ? "s" : ""} récompensé{(col?.battleRewardsLeft ?? 0) > 1 ? "s" : ""} restant{(col?.battleRewardsLeft ?? 0) > 1 ? "s" : ""} aujourd&apos;hui).</p>
            <button type="button" onClick={startBattle} disabled={battleCards.length < 5} className="btn-primary mt-6 px-8 py-3.5">
              <Swords size={18} /> Lancer un duel
            </button>
            {battleCards.length < 5 && (
              <p className="mt-2 text-xs text-amber-200/80">
                Il vous faut au moins 5 cartes maîtrisées ({battleCards.length}/5) : réussissez leur quiz de maîtrise depuis l&apos;album.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            {battleCards.slice(0, 3).map((c, i) => (
              <motion.div key={c.id} initial={{ rotate: (i - 1) * 8, y: 20, opacity: 0 }} animate={{ rotate: (i - 1) * 8, y: 0, opacity: 1 }} transition={{ delay: i * 0.1 }}>
                <ConceptCardView card={c} size="sm" mastered />
              </motion.div>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {detail && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-md" onClick={() => setDetail(null)}>
            <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} className="flex flex-col items-center gap-6 md:flex-row" onClick={(e) => e.stopPropagation()}>
              <ConceptCardView card={detail} size="lg" quantity={qty(detail.id)} mastered={isMastered(detail.id)} />
              <div className="glass-strong w-full max-w-sm p-6">
                <p className={clsx("text-xs font-bold tracking-widest uppercase", RARITY_STYLE[detail.rarity].text)}>
                  {RARITY_STYLE[detail.rarity].gems} {RARITY_META[detail.rarity].label} · {FAMILY_META[detail.family].label}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold">{detail.name}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-white/90">{detail.definition}</p>
                <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/15 p-3 text-sm leading-relaxed text-amber-50">💡 {detail.tip}</p>
                {isMastered(detail.id) ? (
                  <p className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">
                    <GraduationCap size={16} /> Maîtrisée le {formatDate(col!.mastered[detail.id])}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setQuizCard(detail);
                      setDetail(null);
                    }}
                    className="btn-primary mt-4 w-full"
                  >
                    🎓 Maîtriser cette carte · +{MASTERY_REWARDS[detail.rarity].xp} XP
                  </button>
                )}
                <p className="mt-4 text-sm text-white/55">Exemplaires : {qty(detail.id)}</p>
                {qty(detail.id) > 1 ? (
                  <div className="mt-3 rounded-2xl border border-white/10 p-3">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <Recycle size={15} /> Recycler des doublons
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <input type="number" min={1} max={qty(detail.id) - 1} value={recycleQty} onChange={(e) => setRecycleQty(Math.max(1, Math.min(qty(detail.id) - 1, Number(e.target.value) || 1)))} className="input w-20 py-2 text-sm" aria-label="Nombre de doublons" />
                      <button type="button" onClick={recycle} className="btn-secondary flex-1 py-2 text-sm">
                        +{recycleQty * RARITY_META[detail.rarity].recycle} gemmes
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-white/45">Les doublons peuvent être recyclés en gemmes ou échangés.</p>
                )}
                <button type="button" onClick={() => { setOffer(detail.id); setTab("trades"); setDetail(null); }} className="btn-ghost mt-3 w-full text-sm">
                  <ArrowRightLeft size={14} /> Proposer à l&apos;échange
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
