"use client";

import clsx from "clsx";
import { CalendarClock, CalendarHeart, ChevronDown, Dumbbell, Flame, FlaskConical, Gem, Layers, LayoutGrid, Library, Menu, Paintbrush, Shield, ShoppingBag, Sparkles, Swords, Trophy, UserRound, Users, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PublicConfig } from "@arena/domain/schemas";
import { parseTheme, THEMES } from "@arena/domain/themes";
import { Mascot } from "@/components/Mascot";
import { useApp } from "@/components/Providers";
import { Avatar } from "@/components/ui/Avatar";

type Features = PublicConfig["features"];
interface NavLink {
  href: string;
  label: string;
  hint?: string;
  icon: typeof Sparkles;
  match?: string[];
  enabled?: (f: Features) => boolean;
}

/** Parcours d'apprentissage : toujours visibles. */
const PRIMARY: NavLink[] = [
  { href: "/", label: "Apprendre", icon: Sparkles },
  { href: "/courses", label: "Parcours", icon: Library },
  { href: "/practice", label: "S'entraîner", hint: "Revue de code et mises en situation", icon: Dumbbell, match: ["/practice", "/review", "/scenarios"], enabled: (f) => f.reviewDojo || f.scenarios },
  { href: "/arena", label: "Arène", icon: Swords, enabled: (f) => f.arena },
  { href: "/cards", label: "Cartes", icon: Layers, enabled: (f) => f.cards },
];
/** Espace communautaire et économie : regroupés dans un menu pour alléger la barre. */
const COMMUNITY: NavLink[] = [
  { href: "/leaderboard", label: "Classements", hint: "Saison, chat, équipes, trônes", icon: Trophy, enabled: (f) => f.leaderboard },
  { href: "/events", label: "Événements", hint: "Calendrier de l'Avent et temps forts", icon: CalendarHeart, enabled: (f) => f.shop },
  { href: "/shop", label: "Boutique", hint: "Compagnons, cadres, titres, accessoires", icon: ShoppingBag, enabled: (f) => f.shop },
];

function BrandName({ name }: { name: string }) {
  const cut = Math.ceil(name.length / 2);
  return (
    <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap">
      {name.slice(0, cut)}
      <span className="text-gradient">{name.slice(cut)}</span>
    </span>
  );
}

/** Menu déroulant accessible : se ferme au clic extérieur, avec Échap et à chaque navigation. */
function Dropdown({ label, trigger, align = "left", placement = "bottom", className, wrapperClassName, children }: { label: string; trigger: ReactNode; align?: "left" | "right"; placement?: "top" | "bottom"; className?: string; wrapperClassName?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={clsx("relative", wrapperClassName)}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)} className={className}>
        {trigger}
      </button>
      {open && (
        <div
          role="menu"
          className={clsx(
            "glass-strong absolute z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl p-2 shadow-2xl",
            placement === "top" ? "bottom-full mb-3" : "top-full mt-2",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function MenuLink({ link, active }: { link: NavLink; active: boolean }) {
  const Icon = link.icon;
  return (
    <Link href={link.href} role="menuitem" className={clsx("flex items-center gap-3 rounded-xl px-3 py-2.5 transition", active ? "bg-white/10 text-white" : "text-white/75 hover:bg-white/5 hover:text-white")}>
      <Icon size={17} className="shrink-0" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{link.label}</span>
        {link.hint && <span className="block truncate text-xs text-white/45">{link.hint}</span>}
      </span>
    </Link>
  );
}

export function Header() {
  const pathname = usePathname();
  const { user, economy, config, muted, toggleMuted, theme, setTheme } = useApp();
  if (pathname.startsWith("/learn/") || pathname.includes("/certificate")) return null;

  const features = config?.features;
  const visible = (l: NavLink) => !l.enabled || (features ? l.enabled(features) : false);
  const primary = PRIMARY.filter(visible);
  const community = COMMUNITY.filter(visible);
  const isActive = (l: NavLink) => (l.href === "/" ? pathname === "/" : (l.match ?? [l.href]).some((m) => pathname.startsWith(m)));
  const communityActive = community.some(isActive);
  const progress = user ? Math.round((user.levelProgress.current / user.levelProgress.needed) * 100) : 0;
  const brand = config?.brandName ?? "Arena";
  const pending = economy?.isAdmin ? economy.adminPending : 0;
  // Sur téléphone, la barre d'onglets met en avant les formats courts (quiz de l'Arène, cartes) ; l'entraînement long passe dans « Plus ».
  const tabs = primary.length > 4 ? primary.filter((l) => l.href !== "/practice") : primary;
  const overflow = [...primary.filter((l) => !tabs.includes(l)), ...community];
  const overflowActive = overflow.some(isActive);

  return (
    <>
    <header className="no-print sticky top-0 z-40 border-b border-white/5 bg-ink-950/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:h-16 sm:px-6">
        <Link href="/" className="group flex items-center gap-2" aria-label={`Accueil ${brand}`}>
          <Mascot size={36} className="h-8 w-8 transition-transform group-hover:-rotate-6 sm:h-9 sm:w-9" />
          <BrandName name={brand} />
        </Link>

        <nav className="ml-3 hidden items-center gap-0.5 md:flex" aria-label="Navigation principale">
          {primary.map((l) => {
            const Icon = l.icon;
            return (
              <Link
                key={l.href}
                href={l.href}
                title={l.label}
                aria-current={isActive(l) ? "page" : undefined}
                className={clsx("flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition xl:px-3", isActive(l) ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white")}
              >
                <Icon size={16} />
                <span className="hidden lg:inline">{l.label}</span>
              </Link>
            );
          })}
          {community.length > 0 && (
            <Dropdown
              label="Communauté"
              className={clsx("flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium transition xl:px-3", communityActive ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white")}
              trigger={
                <>
                  <Users size={16} />
                  <span className="hidden lg:inline">Communauté</span>
                  <ChevronDown size={14} />
                </>
              }
            >
              {community.map((l) => (
                <MenuLink key={l.href} link={l} active={isActive(l)} />
              ))}
            </Dropdown>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {config?.clock.simulated && (
            <Link href={economy?.isAdmin ? "/admin" : "/"} className="chip border-cyan-400/50 bg-cyan-500/10 whitespace-nowrap text-cyan-200" title="Un administrateur a simulé la date du jour">
              <CalendarClock size={13} /> {new Date(config.clock.now).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
            </Link>
          )}
          {user && (
            <>
              {economy && features?.shop && (
                <Link href="/shop" className="chip border-cyan-400/30 bg-cyan-500/10 text-cyan-200 transition hover:bg-cyan-500/20" title="Vos gemmes : dépensez-les dans la boutique">
                  <Gem size={14} className="text-cyan-300" />
                  <span className="tabular-nums">{economy.balance}</span>
                </Link>
              )}
              <div className="chip hidden border-orange-400/30 bg-orange-500/10 text-orange-200 sm:inline-flex" title={`Série : ${user.streak} jour(s) consécutif(s)`}>
                <Flame size={14} className={user.streak > 0 ? "text-orange-400" : "text-white/30"} />
                <span className="tabular-nums">{user.streak}</span>
              </div>
            </>
          )}
          <Dropdown
            label="Mon compte et réglages"
            align="right"
            className="relative flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-1.5 transition hover:bg-white/10 sm:pr-3"
            trigger={
              <>
                {user ? <Avatar emoji={user.avatar} frame={economy?.profile.frame} size={32} rounded="rounded-xl" /> : <Menu size={20} className="m-1.5" />}
                {user && (
                  <span className="hidden flex-col sm:flex">
                    <span className="text-xs font-bold whitespace-nowrap text-white">Niv. {user.level}</span>
                    <span className="mt-1 h-1.5 w-16 overflow-hidden rounded-full bg-white/10">
                      <span className="block h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-700" style={{ width: `${progress}%` }} />
                    </span>
                  </span>
                )}
                {pending > 0 && <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-black">{pending}</span>}
              </>
            }
          >
            {user && (
              <div className="mb-1 border-b border-white/10 px-3 pt-1 pb-3">
                <p className="truncate font-semibold">{user.displayName}</p>
                <p className="text-xs text-white/50">
                  Niv. {user.level} · {user.xp.toLocaleString("fr-FR")} XP · série {user.streak} j
                </p>
              </div>
            )}
            <MenuLink link={{ href: "/profile", label: "Mon profil", hint: "Avatar, cadre, titre, statistiques", icon: UserRound }} active={pathname.startsWith("/profile")} />
            {economy?.isAdmin && <MenuLink link={{ href: "/admin", label: "Administration", hint: pending ? `${pending} parcours à relire` : "Joueurs, saisons, parcours, webhooks", icon: Shield }} active={pathname.startsWith("/admin")} />}
            {config?.llmMode === "mock" && <MenuLink link={{ href: "/profile#laboratoire", label: "Mode démo", hint: "Réponses IA simulées", icon: FlaskConical }} active={false} />}
            <div className="mt-1 space-y-1 border-t border-white/10 pt-2">
              {features?.themeSwitch && (
                <label className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/75">
                  <Paintbrush size={17} className="shrink-0" aria-hidden />
                  <span className="flex-1 font-semibold">Thème</span>
                  <select
                    aria-label="Thème visuel"
                    className="max-w-36 rounded-lg border border-white/10 bg-ink-950 px-2 py-1 text-xs text-white outline-none focus-visible:outline-2 focus-visible:outline-violet-400"
                    value={theme}
                    onChange={(e) => {
                      const next = parseTheme(e.target.value);
                      if (next) setTheme(next);
                    }}
                  >
                    {(["dark", "light"] as const).map((tone) => (
                      <optgroup key={tone} label={tone === "dark" ? "Sombres" : "Clairs"}>
                        {THEMES.filter((t) => t.tone === tone).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" role="menuitemcheckbox" aria-checked={!muted} onClick={toggleMuted} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-white/75 transition hover:bg-white/5 hover:text-white">
                {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                <span className="flex-1 font-semibold">Sons</span>
                <span className="text-xs text-white/50">{muted ? "coupés" : "activés"}</span>
              </button>
            </div>
          </Dropdown>
        </div>
      </div>
    </header>
    <nav className="mobile-tabbar no-print fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Navigation mobile">
      <div className="mx-auto flex h-16 max-w-lg items-stretch px-1">
        {tabs.map((l) => {
          const Icon = l.icon;
          const active = isActive(l);
          return (
            <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={clsx("flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors", active ? "text-white" : "text-white/55 active:text-white")}>
              <span className={clsx("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-white/10")}>
                <Icon size={19} strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className="max-w-full truncate px-0.5">{l.label}</span>
            </Link>
          );
        })}
        {overflow.length > 0 && (
          <div className="flex min-w-0 flex-1">
            <Dropdown
              label="Plus : entraînement, classements, boutique, événements"
              align="right"
              placement="top"
              className={clsx("flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors", overflowActive ? "text-white" : "text-white/55")}
              trigger={
                <>
                  <span className={clsx("grid h-7 w-12 place-items-center rounded-full transition-colors", overflowActive && "bg-white/10")}>
                    <LayoutGrid size={19} strokeWidth={overflowActive ? 2.4 : 2} />
                  </span>
                  <span>Plus</span>
                </>
              }
            >
              {overflow.map((l) => (
                <MenuLink key={l.href} link={l} active={isActive(l)} />
              ))}
            </Dropdown>
          </div>
        )}
      </div>
    </nav>
    </>
  );
}
