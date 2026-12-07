import clsx from "clsx";
import { Check, Download, Paintbrush, RefreshCw, Smartphone, Trash2, Upload, UserRound, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import { COMPANION_IDS, COMPANIONS } from "@arena/domain/companions";
import { THEMES, parseTheme } from "@arena/domain/themes";
import { Mascot } from "@/components/Mascot";
import { usePocket } from "@pocket/lib/providers-bridge";
import { exportBackup } from "@pocket/lib/storage";

const AVATARS = ["🦊", "🦦", "🐼", "🦉", "🐨", "🐬", "🐱", "🐦", "🐯", "🐧", "🦎", "🦅"];

export function SettingsPage() {
  const {
    state,
    user,
    theme,
    setTheme,
    muted,
    toggleMuted,
    pwa,
    setCompanion,
    updateIdentity,
    importState,
    resetAll,
    toast,
  } = usePocket();

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setDisplayName(user?.displayName ?? "");
  }, [user?.displayName]);

  function saveName() {
    const clean = displayName.trim();
    if (!clean) return;
    updateIdentity({ displayName: clean });
    toast("Nom enregistré.", "success");
  }

  function downloadBackup() {
    const json = exportBackup(state);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `arena-pocket-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Sauvegarde téléchargée.", "success");
  }

  async function onUploadBackup(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    const res = importState(text);
    if (res.ok) {
      toast("Progression restaurée avec succès !", "success");
    } else {
      toast(res.error, "error");
    }
  }

  async function checkUpdates() {
    setChecking(true);
    try {
      const outcome = await pwa.checkForUpdates();
      if (outcome === "updated") {
        toast("Mise à jour détectée ! Clique sur « Mettre à jour » en haut.", "success");
      } else if (outcome === "up-to-date") {
        toast("Tu utilises déjà la dernière version.", "info");
      } else {
        toast("Vérification disponible une fois l'application déployée.", "info");
      }
    } finally {
      setChecking(false);
    }
  }

  function handleReset() {
    if (!window.confirm("Réinitialiser toute ta progression locale (XP, étapes, badges) ?")) return;
    resetAll();
    toast("Progression locale réinitialisée.", "info");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-5 pb-24 sm:px-6 sm:pt-8">
      <div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Réglages</h1>
        <p className="mt-1 text-sm text-white/55">Personnalise ton profil local, ton compagnon, ton thème et gère le mode hors-ligne.</p>
      </div>

      {/* Profil local */}
      <section className="glass p-5 sm:p-6 space-y-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <UserRound size={18} /> Profil (pour tes certificats)
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={displayName}
            maxLength={40}
            onChange={(e) => setDisplayName(e.target.value)}
            onBlur={saveName}
            placeholder="Ton prénom ou pseudo"
            aria-label="Nom affiché"
            className="input flex-1"
          />
          <button type="button" onClick={saveName} className="btn-primary sm:shrink-0">
            Enregistrer
          </button>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold text-white/55">Avatar</p>
          <div className="flex flex-wrap gap-2">
            {AVATARS.map((av) => (
              <button
                key={av}
                type="button"
                onClick={() => updateIdentity({ avatar: av })}
                className={clsx(
                  "grid h-11 w-11 place-items-center rounded-xl border text-xl transition",
                  user?.avatar === av ? "border-violet-400 bg-violet-500/20" : "border-white/10 bg-white/5 hover:border-white/25",
                )}
                aria-label={`Choisir l'avatar ${av}`}
              >
                {av}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Compagnon */}
      <section className="glass p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Compagnon</h2>
        <p className="mt-1 text-xs text-white/55">Il t&apos;accompagne sur la carte des parcours et évolue avec ton niveau.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COMPANION_IDS.map((id) => {
            const c = COMPANIONS[id];
            const active = state.preferences.companion === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setCompanion(id)}
                className={clsx(
                  "relative flex flex-col items-center rounded-2xl border p-3 text-center transition",
                  active ? "border-violet-400 bg-violet-500/15" : "border-white/10 bg-white/5 hover:border-white/25",
                )}
              >
                {active && (
                  <span className="on-accent absolute top-2 right-2 grid h-5 w-5 place-items-center rounded-full bg-violet-500 text-white">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
                <Mascot companion={id} level={user?.level ?? 1} size={68} mood={active ? "joy" : "happy"} />
                <span className="mt-1 font-display text-sm font-bold">{c.name}</span>
                <span className="text-[11px] text-white/55">{c.species}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Apparence & sons */}
      <section className="glass p-5 sm:p-6 space-y-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Paintbrush size={18} /> Apparence et audio
        </h2>
        <label className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold">Thème visuel</span>
          <select
            aria-label="Thème visuel"
            value={theme}
            onChange={(e) => {
              const next = parseTheme(e.target.value);
              if (next) setTheme(next);
            }}
            className="rounded-xl border border-white/15 bg-ink-900 px-3 py-2 text-sm text-white outline-none"
          >
            {(["light", "dark"] as const).map((tone) => (
              <optgroup key={tone} label={tone === "light" ? "Clairs" : "Sombres"}>
                {THEMES.filter((t) => t.tone === tone).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <span className="text-sm font-semibold">Effets sonores</span>
          <button type="button" onClick={toggleMuted} className="btn-secondary px-4 py-2 text-sm">
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            {muted ? "Coupés" : "Activés"}
          </button>
        </div>
      </section>

      {/* Application hors-ligne */}
      <section className="glass p-5 sm:p-6 space-y-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Smartphone size={18} /> Application hors-ligne
        </h2>
        <div className="grid gap-2 text-sm text-white/75">
          <p>
            Réseau : <strong className="text-white">{pwa.online ? "En ligne" : "Hors-ligne"}</strong>
          </p>
          <p>
            Cache hors-ligne :{" "}
            <strong className="text-white">
              {pwa.offlineReady ? "Actif (tous les parcours sont en mémoire)" : "En attente (actif en version déployée)"}
            </strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {pwa.canPromptInstall && (
            <button type="button" onClick={() => void pwa.promptInstall()} className="btn-primary text-sm">
              <Download size={16} /> Installer sur l&apos;écran d&apos;accueil
            </button>
          )}
          <button type="button" onClick={checkUpdates} disabled={checking} className="btn-secondary text-sm">
            <RefreshCw size={16} className={checking ? "animate-spin" : undefined} /> Vérifier les mises à jour
          </button>
        </div>
      </section>

      {/* Sauvegarde */}
      <section className="glass p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">Sauvegarde de progression</h2>
        <p className="text-xs text-white/55">
          Exporte ta progression en fichier JSON pour la transférer sur un autre appareil ou la conserver en lieu sûr.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={downloadBackup} className="btn-secondary text-sm">
            <Download size={16} /> Exporter ma progression
          </button>
          <label className="btn-secondary cursor-pointer text-sm">
            <Upload size={16} /> Importer une sauvegarde
            <input type="file" accept="application/json,.json" onChange={onUploadBackup} className="sr-only" />
          </label>
          <button type="button" onClick={handleReset} className="btn-ghost ml-auto text-sm text-rose-300 hover:bg-rose-500/10">
            <Trash2 size={16} /> Réinitialiser
          </button>
        </div>
      </section>
    </div>
  );
}
