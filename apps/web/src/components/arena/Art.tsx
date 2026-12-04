import { CATEGORY_META, QUESTION_CATEGORIES, type QuestionCategory } from "@arena/domain/arena/meta";

/** Arrondi des coordonnées : évite les écarts de calcul flottant entre serveur et navigateur (hydratation). */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Trône doré (illustration SVG maison). */
export function ThroneArt({ size = 96, vacant = false }: { size?: number; vacant?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <linearGradient id="throne-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="throne-velvet" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#be123c" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
        <radialGradient id="throne-glow" cx="0.5" cy="0.45" r="0.55">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity={vacant ? 0.15 : 0.45} />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="48" r="48" fill="url(#throne-glow)" />
      <path d="M26 20 L32 8 L40 18 L50 4 L60 18 L68 8 L74 20 L74 58 L26 58 Z" fill="url(#throne-gold)" stroke="#92400e" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M33 22 L67 22 L67 56 L33 56 Z" fill="url(#throne-velvet)" />
      <circle cx="50" cy="13" r="3" fill="#e11d48" />
      <circle cx="35" cy="17" r="2" fill="#22d3ee" />
      <circle cx="65" cy="17" r="2" fill="#22d3ee" />
      <rect x="18" y="52" width="64" height="12" rx="4" fill="url(#throne-gold)" stroke="#92400e" strokeWidth="1.5" />
      <rect x="16" y="40" width="10" height="26" rx="3" fill="url(#throne-gold)" stroke="#92400e" strokeWidth="1.2" />
      <rect x="74" y="40" width="10" height="26" rx="3" fill="url(#throne-gold)" stroke="#92400e" strokeWidth="1.2" />
      <path d="M24 64 L22 90 L30 90 L32 64 Z M68 64 L70 90 L78 90 L76 64 Z" fill="url(#throne-gold)" stroke="#92400e" strokeWidth="1.2" />
      <rect x="20" y="88" width="60" height="5" rx="2.5" fill="#92400e" opacity="0.6" />
    </svg>
  );
}

/** Plateau « camembert » de la Table du Savoir : 6 parts, remplies selon la progression (0, 1 ou 2 sur 2). */
export function KnowledgeBoard({ wedges, target = 2, size = 220, highlight = null }: { wedges: Partial<Record<QuestionCategory, number>>; target?: number; size?: number; highlight?: QuestionCategory | null }) {
  const c = size / 2;
  const r = size / 2 - 8;
  const slice = (Math.PI * 2) / QUESTION_CATEGORIES.length;
  const arc = (i: number, radius: number) => {
    const a0 = i * slice - Math.PI / 2 + 0.02;
    const a1 = (i + 1) * slice - Math.PI / 2 - 0.02;
    return `M ${c} ${c} L ${r2(c + Math.cos(a0) * radius)} ${r2(c + Math.sin(a0) * radius)} A ${r2(radius)} ${r2(radius)} 0 0 1 ${r2(c + Math.cos(a1) * radius)} ${r2(c + Math.sin(a1) * radius)} Z`;
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Plateau de progression">
      <circle cx={c} cy={c} r={r + 5} fill="none" stroke="currentColor" strokeWidth={2} className="text-white/10" />
      {QUESTION_CATEGORIES.map((cat, i) => {
        const value = Math.min(target, wedges[cat] ?? 0);
        const color = CATEGORY_META[cat].color;
        const mid = (i + 0.5) * slice - Math.PI / 2;
        return (
          <g key={cat}>
            <path d={arc(i, r)} fill={color} opacity={highlight === cat ? 0.35 : 0.12} stroke={color} strokeOpacity={0.5} />
            {value > 0 && <path d={arc(i, value >= target ? r : r * 0.62)} fill={color} opacity={0.92} />}
            <text x={r2(c + Math.cos(mid) * r * 0.72)} y={r2(c + Math.sin(mid) * r * 0.72)} textAnchor="middle" dominantBaseline="central" fontSize={r2(size / 11)}>
              {CATEGORY_META[cat].emoji}
            </text>
          </g>
        );
      })}
      <circle cx={c} cy={c} r={r2(size / 9)} className="fill-ink-900" stroke="currentColor" strokeOpacity={0.2} />
      <text x={c} y={c} textAnchor="middle" dominantBaseline="central" fontSize={r2(size / 9)}>
        🎓
      </text>
    </svg>
  );
}
