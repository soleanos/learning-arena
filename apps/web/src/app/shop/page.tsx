"use client";

import clsx from "clsx";
import { CalendarHeart, Check, Gem, Lock, Sparkles } from "lucide-react";
import Link from "next/link";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { useApp, type ProfileView } from "@/components/Providers";
import { useChooseCompanion } from "@/components/companions/useCompanion";
import { Avatar } from "@/components/ui/Avatar";
import { Countdown } from "@/components/ui/Countdown";
import { PageHeader } from "@/components/ui/Page";
import { idempotencyKey, v1 } from "@/lib/client/api";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import { spotlight } from "@/lib/client/spotlight";
import { COMPANIONS, companionFromItem, companionStage, isCompanionId } from "@arena/domain/companions";
import type { UserView } from "@arena/domain/schemas";

interface ShopItem {
  id: string;
  category: "companion" | "avatar" | "frame" | "title" | "palette" | "mascot" | "boost" | "booster";
  name: string;
  description: string;
  price: number;
  preview: string;
  minLevel?: number;
  consumable?: boolean;
  maxQuantity?: number;
  seasonal?: boolean;
  exclusive?: string;
  event?: string;
}
interface ShopData {
  items: ShopItem[];
  categories: Record<string, string>;
  balance: number;
  owned: Record<string, number>;
  equipped: ProfileView;
  level: number;
  avatar: string;
  season: { name: string; emoji: string; effectiveEndsAt: string } | null;
  events: Record<string, { name: string; emoji: string; label: string; open: boolean }>;
}

const EARN = [
  { emoji: "📘", text: "Chaque étape de parcours : la moitié de l'XP gagnée, en gemmes" },
  { emoji: "🔥", text: "Bonus quotidien selon votre série (jusqu'à 30)" },
  { emoji: "🎓", text: "Parcours terminé : +100" },
  { emoji: "⚔️", text: "Podiums de l'arène, Trônes, défi du jour" },
  { emoji: "🃏", text: "Duels gagnés et doublons recyclés" },
];

function Preview({ item, avatar, level }: { item: ShopItem; avatar: string; level: number }) {
  switch (item.category) {
    case "companion":
      return isCompanionId(item.preview) ? <Mascot companion={item.preview} level={level} size={96} accessory={null} /> : null;
    case "avatar":
      return <span className="text-6xl">{item.preview}</span>;
    case "frame":
      return <Avatar emoji={avatar} frame={item.preview} size={72} />;
    case "title":
      return (
        <span className="chip border-violet-400/40 bg-violet-500/15 px-3 py-1.5 text-sm text-violet-100">
          {item.preview} {item.name}
        </span>
      );
    case "palette": {
      const [a, b] = item.preview.split(",");
      return <span className="h-16 w-28 rounded-2xl shadow-lg" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} />;
    }
    case "mascot":
      return <Mascot size={84} accessory={item.preview} />;
    default:
      return <span className="text-6xl">{item.preview}</span>;
  }
}

export default function ShopPage() {
  const { toast, setUser, refreshUser, economy, theme } = useApp();
  const [data, setData] = useState<ShopData | null>(null);
  const [category, setCategory] = useState<string>("all");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { choose, busy: choosing } = useChooseCompanion();

  const load = useCallback(() => {
    v1<ShopData>("/shop")
      .then(setData)
      .catch((e: Error) => toast(e.message, "error"));
  }, [toast]);
  useEffect(load, [load]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("category");
    if (requested) setCategory(requested);
  }, []);

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(null), 4000);
    return () => clearTimeout(t);
  }, [confirming]);

  const items = useMemo(() => (data?.items ?? []).filter((i) => category === "all" || (category === "event" ? !!i.event : i.category === category)), [data, category]);

  const buy = async (item: ShopItem) => {
    if (confirming !== item.id) {
      setConfirming(item.id);
      return;
    }
    setConfirming(null);
    setBusy(item.id);
    try {
      await v1("/shop/purchases", { method: "POST", json: { itemId: item.id, quantity: 1 }, headers: { "Idempotency-Key": idempotencyKey() } });
      play("win");
      celebrate(item.category === "booster" || item.consumable ? "small" : "epic");
      const icon = /\p{Extended_Pictographic}/u.test(item.preview) && item.preview.length <= 8 ? item.preview : item.category === "frame" ? "🖼️" : item.category === "palette" ? "🎨" : "🎁";
      spotlight({ icon, eyebrow: item.event ? "Objet d'événement" : "Nouvel objet", title: item.name, subtitle: item.description, tone: item.event ? "rose" : item.exclusive ? "gold" : "cyan" });
      toast(`« ${item.name} » rejoint votre inventaire.`, "success");
      load();
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const equip = async (item: ShopItem, on: boolean) => {
    setBusy(item.id);
    try {
      const res = await v1<{ profile: ProfileView; user: UserView }>("/me/equip", { method: "POST", json: { slot: item.category, itemId: on ? item.id : null } });
      setUser(res.user);
      play("click");
      if (item.category === "palette" && on && theme !== "academy") toast("Palette équipée. Activez le thème Dark dans Profil → Apparence pour voir ses couleurs.", "info");
      load();
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const pickCompanion = async (item: ShopItem) => {
    if (!isCompanionId(item.preview) || !(await choose(item.preview))) return;
    const c = COMPANIONS[item.preview];
    spotlight({ icon: c.emoji, eyebrow: "Nouveau compagnon", title: c.name, subtitle: `${c.tagline} Votre progression et vos accessoires vous suivent.`, tone: "cyan" });
    load();
  };

  const isEquipped = (item: ShopItem) => {
    if (!data) return false;
    if (item.category === "avatar") return data.avatar === item.preview;
    if (item.category === "companion") return data.equipped.companion === item.id;
    const slot = item.category as keyof ProfileView;
    return data.equipped[slot] === item.id;
  };

  const balance = data?.balance ?? economy?.balance ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Récompenses"
        emoji="🛍️"
        title="La boutique"
        subtitle="Changez de compagnon gratuitement, puis dépensez vos gemmes : avatars, cadres, titres, palettes de couleurs, accessoires pour votre compagnon et bonus de jeu."
        actions={
          <div className="glass flex items-center gap-3 px-5 py-3">
            <Gem size={26} className="text-cyan-300" />
            <div>
              <p className="font-display text-3xl font-bold tabular-nums">{balance}</p>
              <p className="text-xs text-white/50">gemmes disponibles</p>
            </div>
          </div>
        }
      />

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {[["all", "Tout"], ...Object.entries(data?.categories ?? {}), ["event", "🎄 Noël"]].map(([id, label]) => (
              <button key={id} type="button" onClick={() => setCategory(id)} className={clsx("chip shrink-0 px-3.5 py-2 text-sm whitespace-nowrap transition", category === id ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/60 hover:text-white")}>
                {label}
              </button>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
            {!data && Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-64" />)}
            {items.map((item, i) => {
              const owned = data?.owned[item.id] ?? 0;
              const locked = !!item.minLevel && (data?.level ?? 0) < item.minLevel;
              const equippable = !item.consumable && ["avatar", "frame", "title", "palette", "mascot"].includes(item.category);
              const equipped = isEquipped(item);
              const affordable = balance >= item.price;
              const maxed = item.maxQuantity !== undefined && owned >= item.maxQuantity;
              const offSeason = !!item.seasonal && !data?.season;
              const exclusive = !!item.exclusive;
              const ev = item.event ? data?.events[item.event] : undefined;
              const offEvent = !!ev && !ev.open;
              return (
                <motion.div key={item.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} className={clsx("glass relative flex min-w-0 flex-col p-3 sm:p-5", equipped && "border-emerald-400/50", !equipped && item.seasonal && "border-amber-400/35", !equipped && exclusive && "border-fuchsia-400/35", !equipped && ev && "border-red-400/40")}>
                  {(item.seasonal || exclusive || ev) && (
                    <span className={clsx("chip absolute top-3 left-3 z-10 text-[10px]", exclusive ? "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100" : ev ? "border-red-400/50 bg-red-500/20 text-red-100" : "border-amber-400/50 bg-amber-500/20 text-amber-100")}>
                      {exclusive ? "🔒 Exclusif" : ev ? `${ev.emoji} ${ev.name}` : "⏳ Saison"}
                    </span>
                  )}
                  <div className="grid h-20 place-items-center rounded-2xl bg-white/[0.03] sm:h-28">
                    <Preview item={item} avatar={data?.avatar ?? "🙂"} level={data?.level ?? 1} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-start justify-between gap-x-2 gap-y-1 sm:mt-4">
                    <p className="font-display text-sm leading-snug font-bold sm:text-base">{item.name}</p>
                    {owned > 0 && (item.consumable ? <span className="chip border-white/10 bg-white/5">×{owned}</span> : <span className="chip border-emerald-400/40 bg-emerald-500/10 text-emerald-200">Possédé</span>)}
                  </div>
                  <p className="mt-1 line-clamp-3 flex-1 text-xs text-white/55 sm:line-clamp-none sm:text-sm">{item.description}</p>
                  {item.category === "palette" && <p className="mt-2 text-xs text-white/60">Couleurs visibles uniquement avec le thème Dark.</p>}
                  {item.category === "companion" && isCompanionId(item.preview) && (
                    <p className="mt-2 text-xs text-white/60">
                      Gratuit · stade actuel : {COMPANIONS[item.preview].stages[companionStage(data?.level ?? 1)].name}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-2 sm:mt-4">
                    {item.category === "companion" ? (
                      <button type="button" onClick={() => pickCompanion(item)} disabled={equipped || choosing !== null} className={clsx("w-full px-3 py-2.5 text-sm sm:px-5 sm:py-3 sm:text-base", equipped ? "btn-secondary" : "btn-success")}>
                        {equipped ? (
                          <>
                            <Check size={16} /> Votre compagnon
                          </>
                        ) : choosing === item.preview ? (
                          "Un instant…"
                        ) : (
                          `Choisir ${item.name}`
                        )}
                      </button>
                    ) : equippable && owned > 0 ? (
                      <button type="button" onClick={() => equip(item, !equipped)} disabled={busy === item.id || (equipped && item.category === "avatar")} className={clsx("w-full px-3 py-2.5 text-sm sm:px-5 sm:py-3 sm:text-base", equipped ? "btn-secondary" : "btn-success")}>
                        {equipped ? (
                          <>
                            <Check size={16} /> {item.category === "avatar" ? "Utilisé" : "Retirer"}
                          </>
                        ) : (
                          "Équiper"
                        )}
                      </button>
                    ) : exclusive ? (
                      <span className="btn-secondary w-full cursor-default text-center text-xs leading-snug opacity-80">🔒 {item.exclusive}</span>
                    ) : offEvent ? (
                      <span className="btn-secondary w-full cursor-not-allowed text-xs leading-snug opacity-60">
                        {ev?.emoji} {ev?.label}
                      </span>
                    ) : offSeason ? (
                      <span className="btn-secondary w-full cursor-not-allowed text-sm opacity-60">⏳ Revient à la prochaine saison</span>
                    ) : locked ? (
                      <span className="btn-secondary w-full cursor-not-allowed opacity-60">
                        <Lock size={15} /> Niveau {item.minLevel}
                      </span>
                    ) : (
                      <button type="button" onClick={() => buy(item)} disabled={busy === item.id || !affordable || maxed} className={clsx("w-full px-3 py-2.5 text-sm sm:px-5 sm:py-3 sm:text-base", confirming === item.id ? "btn-success" : "btn-primary")}>
                        {maxed ? (
                          "Quantité maximale"
                        ) : confirming === item.id ? (
                          "Confirmer l'achat ?"
                        ) : (
                          <>
                            <Gem size={15} /> {item.price}
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  {!affordable && item.category !== "companion" && !locked && !exclusive && !offSeason && !offEvent && !(equippable && owned > 0) && !maxed && <p className="mt-2 text-center text-xs text-white/40">Encore {item.price - balance} gemmes</p>}
                </motion.div>
              );
            })}
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Link href="/events" className="glass flex items-center gap-3 border-red-400/35 p-5 transition hover:border-red-300/60">
            <CalendarHeart size={30} className="shrink-0 text-red-300" />
            <span className="min-w-0">
              <span className="block font-display font-bold">Événements</span>
              <span className="block text-sm text-white/60">
                {data?.events.christmas?.open ? "🎄 C'est Noël : articles festifs en boutique et une case du calendrier à ouvrir chaque jour !" : "Calendrier de l'Avent du 1er au 25 décembre : un cadeau différent chaque jour."}
              </span>
            </span>
          </Link>
          {data?.season && (
            <div className="glass border-amber-400/35 p-5">
              <p className="text-xs font-bold tracking-[0.2em] text-amber-200 uppercase">Saison en cours</p>
              <p className="mt-1 font-display text-lg font-bold">
                {data.season.emoji} {data.season.name}
              </p>
              <p className="mt-1 text-sm text-white/65">
                Les objets ⏳ Saison disparaissent dans <Countdown to={data.season.effectiveEndsAt} className="font-semibold text-amber-200" />.
              </p>
            </div>
          )}
          <div className="glass-strong p-5 text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-violet-300 uppercase">Votre style</p>
            <div className="mt-4 flex items-center justify-center gap-4">
              <Avatar emoji={data?.avatar ?? "🙂"} frame={data?.equipped.frame} size={72} />
              <Mascot size={90} accessory={data?.equipped.mascot} level={data?.level} />
            </div>
            {data && (
              <p className="mt-3 text-sm font-semibold">
                {COMPANIONS[companionFromItem(data.equipped.companion) ?? "lumi"].name}
                <span className="font-normal text-white/55"> · {COMPANIONS[companionFromItem(data.equipped.companion) ?? "lumi"].stages[companionStage(data.level)].name}</span>
              </p>
            )}
            {data?.equipped.title && <p className="mt-3 chip border-violet-400/40 bg-violet-500/15 text-violet-100">{data.items.find((i) => i.id === data.equipped.title)?.preview} {data.items.find((i) => i.id === data.equipped.title)?.name}</p>}
            <p className="mt-3 text-xs text-white/45">Les accessoires vont à tous les compagnons. Votre cadre apparaît sur votre avatar ; les palettes personnalisent les couleurs du thème Dark.</p>
            <Link href="/profile#apparence" className="btn-secondary mt-3 inline-flex py-2 text-sm">Personnaliser mon apparence</Link>
          </div>
          <div className="glass p-5">
            <p className="flex items-center gap-2 font-display font-bold">
              <Sparkles size={16} className="text-amber-300" /> Gagner des gemmes
            </p>
            <ul className="mt-3 space-y-2 text-sm text-white/70">
              {EARN.map((e) => (
                <li key={e.text} className="flex gap-2">
                  <span>{e.emoji}</span>
                  <span>{e.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
