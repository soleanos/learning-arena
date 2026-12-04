import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, subtitle, actions, emoji }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; emoji?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-xs font-bold tracking-[0.2em] text-violet-300 uppercase">{eyebrow}</p>}
        <h1 className="mt-1 flex items-center gap-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {emoji && <span aria-hidden>{emoji}</span>}
          <span>{title}</span>
        </h1>
        {subtitle && <p className="mt-2 max-w-2xl text-white/60">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, subtitle, children, actions }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-white/55">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ emoji, title, text, action }: { emoji: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="glass flex flex-col items-center px-6 py-12 text-center">
      <span className="text-5xl">{emoji}</span>
      <p className="mt-3 font-display text-lg font-bold">{title}</p>
      {text && <p className="mt-1 max-w-md text-sm text-white/55">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone = "text-white" }: { label: string; value: ReactNode; hint?: string; tone?: string }) {
  return (
    <div className="glass p-4">
      <p className="text-xs font-semibold tracking-wide text-white/50 uppercase">{label}</p>
      <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-white/45">{hint}</p>}
    </div>
  );
}
