import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { COMPANIONS, type CompanionId } from "@arena/domain/companions";
import type { PublicConfig, RewardView, UserView } from "@arena/domain/schemas";
import type { ThemeName } from "@arena/domain/themes";
import { RewardSpotlightHost } from "@/components/ui/RewardSpotlight";
import { isMuted, setMuted } from "@/lib/client/sound";
import { fetchCatalog } from "./catalog";
import { usePwa, type PwaStatus } from "./pwa";
import {
  createDefaultState,
  importBackup,
  loadState,
  recordStepCompletion,
  saveState,
  toPocketUserView,
  updateCompanionPreference,
  updateThemePreference,
} from "./storage";
import type { PocketCatalog, PocketCourseDetail, PocketState, PocketStep } from "./types";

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

interface PocketContextValue extends AppContextValue {
  state: PocketState;
  catalog: PocketCatalog | null;
  catalogError: string | null;
  pwa: PwaStatus;
  completeStep: (course: PocketCourseDetail, step: PocketStep, score: number, maxScore: number) => RewardView;
  setCompanion: (companion: CompanionId) => void;
  toggleFreeBrowse: (enabled: boolean) => void;
  updateIdentity: (patch: { displayName?: string; avatar?: string }) => void;
  importState: (jsonText: string) => { ok: true } | { ok: false; error: string };
  resetAll: () => void;
}

const THEME_META_COLOR: Record<ThemeName, string> = {
  academy: "#05050f",
  synthwave: "#0a0518",
  aurora: "#031014",
  abysse: "#040b18",
  braise: "#140806",
  onyx: "#09090b",
  matrix: "#030b05",
  verdo: "#f2f6f4",
  sky: "#f2f6fb",
  horizon: "#f5f4f8",
  sakura: "#fbf5f7",
};

const OFFLINE_CONFIG: PublicConfig = {
  llmMode: "mock",
  storeMode: "memory",
  llmProvider: "openai",
  brandName: "Arena",
  defaultTheme: "verdo",
  auth: { mode: "browser", sso: null, loginUrl: null, logoutUrl: null },
  clock: { simulated: false, now: new Date().toISOString() },
  features: {
    quizVerification: false,
    tutor: false,
    leaderboard: false,
    runtimeToggle: false,
    prefetch: false,
    themeSwitch: true,
    reviewDojo: false,
    scenarios: false,
    arena: false,
    cards: false,
    shop: false,
    teams: false,
    publicApi: false,
  },
};

const AppContext = createContext<PocketContextValue | null>(null);

export function usePocket(): PocketContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("usePocket doit être utilisé dans <PocketProvider>");
  return value;
}

export function useApp(): AppContextValue {
  return usePocket();
}

export function useOptionalApp(): AppContextValue | null {
  return useContext(AppContext);
}

function applyDocumentTheme(theme: ThemeName) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])') ?? document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_META_COLOR[theme] ?? "#f2f6f4";
}

export function PocketProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PocketState>(() => loadState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const [catalog, setCatalog] = useState<PocketCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [muted, setMutedState] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const pwa = usePwa();

  useEffect(() => {
    setMutedState(isMuted());
    applyDocumentTheme(state.preferences.theme);
  }, [state.preferences.theme]);

  useEffect(() => {
    fetchCatalog()
      .then((c) => {
        setCatalog(c);
        setCatalogError(null);
      })
      .catch((err: Error) => {
        setCatalogError(err.message);
      });
  }, []);

  const toast = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const commit = useCallback((updater: (prev: PocketState) => PocketState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    saveState(next);
    setState(next);
  }, []);

  const setTheme = useCallback(
    (theme: ThemeName) => {
      applyDocumentTheme(theme);
      commit((prev) => updateThemePreference(prev, theme));
    },
    [commit],
  );

  const setCompanion = useCallback(
    (companion: CompanionId) => {
      commit((prev) => updateCompanionPreference(prev, companion));
    },
    [commit],
  );

  const toggleFreeBrowse = useCallback(
    (freeBrowse: boolean) => {
      commit((prev) => ({ ...prev, preferences: { ...prev.preferences, freeBrowse } }));
    },
    [commit],
  );

  const updateIdentity = useCallback(
    (patch: { displayName?: string; avatar?: string }) => {
      commit((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          ...(patch.displayName?.trim() ? { displayName: patch.displayName.trim().slice(0, 40) } : {}),
          ...(patch.avatar?.trim() ? { avatar: patch.avatar.trim().slice(0, 16) } : {}),
        },
      }));
    },
    [commit],
  );

  const completeStep = useCallback(
    (course: PocketCourseDetail, step: PocketStep, score: number, maxScore: number): RewardView => {
      const res = recordStepCompletion(stateRef.current, course, step, score, maxScore);
      if (res.nextState !== stateRef.current) {
        stateRef.current = res.nextState;
        saveState(res.nextState);
        setState(res.nextState);
      }
      return res.reward;
    },
    [],
  );

  const importState = useCallback(
    (jsonText: string): { ok: true } | { ok: false; error: string } => {
      const res = importBackup(jsonText);
      if (!res.ok) return res;
      stateRef.current = res.state;
      saveState(res.state);
      applyDocumentTheme(res.state.preferences.theme);
      setState(res.state);
      return { ok: true };
    },
    [],
  );

  const resetAll = useCallback(() => {
    const fresh = createDefaultState();
    stateRef.current = fresh;
    saveState(fresh);
    applyDocumentTheme(fresh.preferences.theme);
    setState(fresh);
  }, []);

  const toggleMuted = useCallback(() => {
    setMutedState((m) => {
      setMuted(!m);
      return !m;
    });
  }, []);

  const user = useMemo(() => toPocketUserView(state.user), [state.user]);
  const economy = useMemo<Economy>(
    () => ({
      balance: 0,
      lifetime: 0,
      profile: {
        team: null,
        title: null,
        frame: null,
        palette: null,
        mascot: null,
        companion: COMPANIONS[state.preferences.companion].itemId,
        shareAchievements: false,
      },
      inventory: {},
      isAdmin: false,
      adminPending: 0,
      identity: { via: "browser", email: null },
      demoAdmin: { available: false, active: false },
    }),
    [state.preferences.companion],
  );

  const noopAsync = useCallback(async () => undefined, []);
  const noop = useCallback(() => undefined, []);

  const value = useMemo<PocketContextValue>(
    () => ({
      state,
      catalog,
      catalogError,
      pwa,
      completeStep,
      setCompanion,
      toggleFreeBrowse,
      updateIdentity,
      importState,
      resetAll,
      user,
      setUser: noop,
      refreshUser: noopAsync,
      economy,
      setEconomy: noop,
      config: OFFLINE_CONFIG,
      setConfig: noop,
      theme: state.preferences.theme,
      setTheme,
      muted,
      toggleMuted,
      toast,
    }),
    [
      state,
      catalog,
      catalogError,
      pwa,
      completeStep,
      setCompanion,
      toggleFreeBrowse,
      updateIdentity,
      importState,
      resetAll,
      user,
      economy,
      setTheme,
      muted,
      toggleMuted,
      toast,
      noop,
      noopAsync,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <MotionConfig reducedMotion="user">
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
