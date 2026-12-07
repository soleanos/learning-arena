import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { useState } from "react";
import { usePocket } from "@pocket/lib/providers-bridge";

const DISMISS_KEY = "arena_pocket_install_dismissed";

export function InstallBanner() {
  const { pwa, toast } = usePocket();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed || pwa.isStandalone) return null;
  if (!pwa.canPromptInstall && !pwa.isIos && !pwa.isAndroid) return null;

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  async function install() {
    const accepted = await pwa.promptInstall();
    if (accepted) {
      toast("Arena Pocket installée ! Tu peux maintenant l'ouvrir depuis ton écran d'accueil.", "success");
    }
  }

  return (
    <div className="glass relative overflow-hidden p-4 sm:p-5">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Fermer l'astuce d'installation"
        className="btn-ghost absolute top-2 right-2 h-8 w-8 rounded-full p-0 text-white/45"
      >
        <X size={16} />
      </button>

      <div className="flex items-start gap-3.5 pr-7">
        <span className="on-accent grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg">
          <Smartphone size={20} />
        </span>

        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-bold sm:text-lg">Emporte tes parcours hors-ligne</h2>
          {pwa.canPromptInstall ? (
            <>
              <p className="mt-1 text-sm text-white/65">
                Installe l&apos;application sur ton téléphone en un tap pour réviser dans le train, en avion ou sans réseau.
              </p>
              <button type="button" onClick={install} className="btn-primary mt-3 px-4 py-2 text-sm">
                <Download size={16} /> Installer sur mon téléphone
              </button>
            </>
          ) : pwa.isIos ? (
            <div className="mt-1 space-y-2 text-sm text-white/65">
              <p>Ajoute Arena à ton écran d&apos;accueil pour un accès direct 100 % hors-ligne sur iPhone/iPad :</p>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/85">
                <span className="chip border-white/15 bg-white/5">
                  1. Appuie sur <Share size={13} className="text-sky-300" /> Partager
                </span>
                <span className="chip border-white/15 bg-white/5">
                  2. <PlusSquare size={13} className="text-emerald-300" /> Sur l&apos;écran d&apos;accueil
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-1 space-y-2 text-sm text-white/65">
              <p>Ajoute Arena à ton écran d&apos;accueil Android pour un accès direct 100 % hors-ligne :</p>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/85">
                <span className="chip border-white/15 bg-white/5">
                  1. Ouvre le menu <MoreVertical size={13} className="text-sky-300" /> de Chrome
                </span>
                <span className="chip border-white/15 bg-white/5">
                  2. <PlusSquare size={13} className="text-emerald-300" /> Ajouter à l&apos;écran d&apos;accueil → Installer
                </span>
              </div>
              <p className="text-xs text-white/50">
                Astuce : ouvre bien cette page dans Google Chrome directement (pas depuis un navigateur intégré).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
