import clsx from "clsx";
import { Award, CheckCircle2, Flame, Library, RefreshCw, Settings, Volume2, VolumeX, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { Mascot } from "@/components/Mascot";
import { usePocket } from "@pocket/lib/providers-bridge";
import { catalogHref, progressHref, settingsHref, type PocketRoute } from "@pocket/lib/router";

interface NavItem {
  id: "catalog" | "progress" | "settings";
  label: string;
  href: string;
  icon: typeof Library;
}

const NAV_ITEMS: NavItem[] = [
  { id: "catalog", label: "Parcours", href: catalogHref(), icon: Library },
  { id: "progress", label: "Progression", href: progressHref(), icon: Award },
  { id: "settings", label: "Réglages", href: settingsHref(), icon: Settings },
];

export function Shell({ route, children }: { route: PocketRoute; children: ReactNode }) {
  const { user, muted, toggleMuted, pwa } = usePocket();
  const immersive = route.name === "learn" || route.name === "certificate";

  const activeNav: NavItem["id"] =
    route.name === "progress"
      ? "progress"
      : route.name === "settings"
        ? "settings"
        : "catalog";

  const progress = user ? Math.round((user.levelProgress.current / user.levelProgress.needed) * 100) : 0;

  return (
    <>
      {!immersive && (
        <header className="no-print sticky top-0 z-40 border-b border-white/5 bg-ink-950/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:h-16 sm:px-6">
            <a href={catalogHref()} className="group flex items-center gap-2.5" aria-label="Accueil Arena Pocket">
              <Mascot size={34} className="h-8 w-8 transition-transform group-hover:-rotate-6 sm:h-9 sm:w-9" />
              <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap sm:text-xl">
                Are<span className="text-gradient">na</span>
                <span className="ml-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
                  Pocket
                </span>
              </span>
            </a>

            <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Navigation principale">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={clsx(
                      "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition",
                      active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </nav>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              {!pwa.online ? (
                <span className="chip border-amber-400/40 bg-amber-500/15 text-amber-200" title="Connexion internet absente : tous tes parcours restent accessibles">
                  <WifiOff size={12} />
                  <span className="hidden sm:inline">Hors-ligne</span>
                </span>
              ) : (
                pwa.offlineReady && (
                  <span
                    className="chip inline-flex border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                    aria-label="Parcours en cache hors-ligne"
                    title="Parcours enregistrés sur cet appareil (mode hors-ligne prêt)"
                  >
                    <CheckCircle2 size={12} />
                    <span className="hidden sm:inline">Prêt hors-ligne</span>
                  </span>
                )
              )}

              {user && (
                <>
                  <div className="chip border-orange-400/30 bg-orange-500/10 text-orange-200" title={`Série : ${user.streak} jour(s)`}>
                    <Flame size={14} className={user.streak > 0 ? "text-orange-400" : "text-white/30"} />
                    <span className="tabular-nums">{user.streak}</span>
                  </div>
                  <a
                    href={progressHref()}
                    className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-2.5 py-1.5 transition hover:bg-white/10"
                    title={`Niveau ${user.level} · ${user.xp} XP`}
                  >
                    <span className="text-base leading-none">{user.avatar}</span>
                    <span className="hidden flex-col sm:flex">
                      <span className="text-xs font-bold leading-none text-white">Niv. {user.level}</span>
                      <span className="mt-1 h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" style={{ width: `${progress}%` }} />
                      </span>
                    </span>
                  </a>
                </>
              )}

              <button
                type="button"
                onClick={toggleMuted}
                className="btn-ghost h-10 w-10 rounded-xl p-0"
                aria-label={muted ? "Activer les sons" : "Couper les sons"}
                title={muted ? "Activer les sons" : "Couper les sons"}
              >
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
            </div>
          </div>
        </header>
      )}

      {pwa.updateAvailable && (
        <div className="no-print border-b border-emerald-400/30 bg-emerald-500/15 px-4 py-2 text-center text-xs font-medium text-emerald-100">
          <div className="mx-auto flex max-w-5xl items-center justify-center gap-3">
            <span>Nouvelle version ou nouveaux parcours disponibles !</span>
            <button type="button" onClick={pwa.applyUpdate} className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-[#fff] shadow">
              <RefreshCw size={12} /> Mettre à jour
            </button>
          </div>
        </div>
      )}

      <main className="min-w-0">{children}</main>

      {!immersive && (
        <nav
          className="mobile-tabbar no-print fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
          aria-label="Navigation mobile"
        >
          <div className="mx-auto flex h-16 max-w-md items-stretch px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
                    active ? "text-white" : "text-white/55 active:text-white",
                  )}
                >
                  <span className={clsx("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-white/10")}>
                    <Icon size={19} strokeWidth={active ? 2.4 : 2} />
                  </span>
                  <span className="truncate">{item.label}</span>
                </a>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
