import { useCallback, useEffect, useRef, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaStatus {
  online: boolean;
  offlineReady: boolean;
  updateAvailable: boolean;
  isStandalone: boolean;
  isIos: boolean;
  isAndroid: boolean;
  canPromptInstall: boolean;
  promptInstall: () => Promise<boolean>;
  applyUpdate: () => void;
  checkForUpdates: () => Promise<"updated" | "up-to-date" | "unavailable">;
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
}

function detectAndroid(): boolean {
  if (typeof window === "undefined") return false;
  return /android/i.test(window.navigator.userAgent);
}

export function usePwa(): PwaStatus {
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [offlineReady, setOfflineReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isStandalone, setIsStandalone] = useState(detectStandalone);
  const [isIos] = useState(detectIos);
  const [isAndroid] = useState(detectAndroid);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const manualReloadRef = useRef(false);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const mq = window.matchMedia("(display-mode: standalone)");
    const onDisplayChange = () => setIsStandalone(detectStandalone());
    mq.addEventListener?.("change", onDisplayChange);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      mq.removeEventListener?.("change", onDisplayChange);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    let cancelled = false;
    let refreshing = false;

    const onControllerChange = () => {
      if (!manualReloadRef.current || refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        if (cancelled) return;
        registrationRef.current = reg;

        if (reg.waiting && navigator.serviceWorker.controller) {
          setUpdateAvailable(true);
        } else if (reg.active) {
          setOfflineReady(true);
        }

        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed") {
              if (navigator.serviceWorker.controller) {
                setUpdateAvailable(true);
              } else {
                setOfflineReady(true);
              }
            } else if (worker.state === "activated") {
              setOfflineReady(true);
            }
          });
        });
      })
      .catch(() => {
        // Service worker indisponible (ex. navigation privée restrictive)
      });

    navigator.serviceWorker.ready
      .then(() => {
        if (!cancelled) setOfflineReady(true);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    setInstallPrompt(null);
    return outcome === "accepted";
  }, [installPrompt]);

  const applyUpdate = useCallback(() => {
    manualReloadRef.current = true;
    const waiting = registrationRef.current?.waiting;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  }, []);

  const checkForUpdates = useCallback(async (): Promise<"updated" | "up-to-date" | "unavailable"> => {
    const reg = registrationRef.current;
    if (!reg) return "unavailable";
    try {
      await reg.update();
      if (reg.waiting) {
        setUpdateAvailable(true);
        return "updated";
      }
      return "up-to-date";
    } catch {
      return "unavailable";
    }
  }, []);

  return {
    online,
    offlineReady,
    updateAvailable,
    isStandalone,
    isIos,
    isAndroid,
    canPromptInstall: installPrompt !== null && !isStandalone,
    promptInstall,
    applyUpdate,
    checkForUpdates,
  };
}
