"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, v1 } from "@/lib/client/api";
import { isMuted, setMuted } from "@/lib/client/sound";
import type { PublicConfig, UserView } from "@arena/domain/schemas";
import type { ThemeName } from "@arena/domain/themes";
import { RewardSpotlightHost } from "@/components/ui/RewardSpotlight";
import { appPath, BASE_PATH } from "@/lib/paths";

export type { ThemeName } from "@arena/domain/themes";

export interface ProfileView {
  team: string | null;
  title: string | null;
  frame: string | null;
  palette: string | null;
  mascot: string | null;
  companion: string | null;
  shareAchievements: boolean;
}

export interface Economy {
  balance: number;
  lifetime: number;
  profile: ProfileView;
  inventory: Record<string, number>;
  isAdmin: boolean;
  adminPending: number;
  identity: { via: "sso" | "browser"; email: string | null };
  demoAdmin: { available: boolean; active: boolean };
}

interface MeResponse {
  user: UserView;
  wallet: { balance: number; lifetimeEarned: number; lifetimeSpent: number };
  profile: ProfileView;
  inventory: Record<string, number>;
  isAdmin: boolean;
  adminPending: number;
  identity: { via: "sso" | "browser"; email: string | null };
  demoAdmin: { available: boolean; active: boolean };
}

interface Toast {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

interface AppContextValue {
  user: UserView | null;
  setUser: (user: UserView) => void;
  refreshUser: () => Promise<void>;
  economy: Economy | null;
  setEconomy: (update: (current: Economy) => Economy) => void;
  config: PublicConfig | null;
  setConfig: (config: PublicConfig) => void;
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  muted: boolean;
  toggleMuted: () => void;
  toast: (message: string, tone?: Toast["tone"]) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp doit être utilisé dans <Providers>");
  return value;
}

/** Variante tolérante pour les composants partagés pouvant être rendus hors de <Providers>. */
export function useOptionalApp(): AppContextValue | null {
  return useContext(AppContext);
}

export function Providers({ children, initialTheme }: { children: ReactNode; initialTheme: ThemeName }) {
  const [user, setUser] = useState<UserView | null>(null);
  const [economy, setEconomyState] = useState<Economy | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [theme, setThemeState] = useState<ThemeName>(initialTheme);
  const [muted, setMutedState] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [suspended, setSuspended] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const data = await v1<MeResponse>("/me");
      setSuspended(null);
      setUser(data.user);
      setEconomyState({
        balance: data.wallet.balance,
        lifetime: data.wallet.lifetimeEarned,
        profile: data.profile,
        inventory: data.inventory,
        isAdmin: data.isAdmin,
        adminPending: data.adminPending ?? 0,
        identity: data.identity,
        demoAdmin: data.demoAdmin ?? { available: false, active: false },
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setSuspended(error.message);
        return;
      }
      if (error instanceof ApiError && error.status === 401) {
        // Mode SSO obligatoire sans session : redirection vers le fournisseur d'identité.
        const cfg = await api<PublicConfig>("/api/config").catch(() => null);
        if (cfg?.auth.loginUrl) window.location.href = `${appPath(cfg.auth.loginUrl)}?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        return;
      }
      try {
        const data = await api<{ user: UserView }>("/api/me?lite=1");
        setUser(data.user);
      } catch {
        // l'en-tête reste en mode invité si l'API est indisponible
      }
    }
  }, []);

  useEffect(() => {
    setMutedState(isMuted());
    void refreshUser();
    api<PublicConfig>("/api/config").then(setConfig).catch(() => undefined);
  }, [refreshUser]);

  // Les palettes cosmétiques ne s'appliquent qu'au thème Dark.
  const palette = economy?.profile.palette?.replace(/^palette-/, "") ?? null;
  useEffect(() => {
    const root = document.documentElement;
    if (palette) root.dataset.palette = palette;
    else delete root.dataset.palette;
  }, [palette]);

  const setTheme = useCallback((next: ThemeName) => {
    document.cookie = `arena_theme=${next}; path=${BASE_PATH || "/"}; max-age=31536000; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`;
    document.documentElement.dataset.theme = next;
    setThemeState(next);
  }, []);

  const setEconomy = useCallback((update: (current: Economy) => Economy) => {
    setEconomyState((current) => (current ? update(current) : current));
  }, []);

  const toast = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const toggleMuted = useCallback(() => {
    setMutedState((m) => {
      setMuted(!m);
      return !m;
    });
  }, []);

  const value = useMemo(
    () => ({ user, setUser, refreshUser, economy, setEconomy, config, setConfig, theme, setTheme, muted, toggleMuted, toast }),
    [user, refreshUser, economy, setEconomy, config, theme, setTheme, muted, toggleMuted, toast],
  );

  return (
    <AppContext.Provider value={value}>
      <MotionConfig reducedMotion="user">
        {suspended && (
          <div role="alert" className="sticky top-0 z-[90] border-b border-rose-400/40 bg-rose-950/95 px-4 py-3 text-center text-sm font-semibold text-rose-100">
            ⛔ {suspended} Contactez un administrateur si vous pensez qu&apos;il s&apos;agit d&apos;une erreur.
          </div>
        )}
        {children}
        <RewardSpotlightHost />
        <div className="pointer-events-none fixed right-4 bottom-[calc(var(--tabbar-h,0px)+1rem)] left-4 z-[100] flex flex-col items-end gap-2 sm:left-auto" aria-live="polite">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40 }}
                className={`glass-strong pointer-events-auto max-w-sm rounded-2xl px-4 py-3 text-sm font-medium ${
                  t.tone === "error" ? "border-rose-400/40 text-rose-100" : t.tone === "success" ? "border-emerald-400/40 text-emerald-100" : "text-white"
                }`}
              >
                {t.tone === "error" ? "⚠️ " : t.tone === "success" ? "✅ " : "💬 "}
                {t.message}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </MotionConfig>
    </AppContext.Provider>
  );
}
