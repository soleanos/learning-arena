import { anchorTransform, url, type Anchors } from "./parts";

export const HATS = new Set(["cap", "crown", "headset", "vr", "tophat", "wizard", "halo", "santa", "antlers", "party", "flowers", "beret", "chef", "viking", "cowboy", "pirate", "ninja"]);

/** Accessoires de la boutique, dessinés dans le repère de Lumi puis replacés sur le compagnon via ses ancrages. */
export function Accessories({ acc, anchors, uid, animate }: { acc: string | null; anchors: Anchors; uid: string; animate: boolean }) {
  if (!acc) return null;
  const gold = url(uid, "acc-gold");
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-acc-vr`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id={`${uid}-acc-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>

      <g transform={anchorTransform(anchors.neck, 82)}>
        {acc === "medal" && (
          <g>
            <path d="M50 76 L58 95 L64 93 L56 76 Z" fill="#2563eb" />
            <path d="M70 76 L62 95 L56 93 L64 76 Z" fill="#dc2626" />
            <circle cx="60" cy="98" r="7.5" fill={gold} stroke="#b45309" strokeWidth="1.2" />
            <path d="M60 93.5 l1.4 2.9 3.1 .4 -2.3 2.1 .6 3.1 -2.8 -1.5 -2.8 1.5 .6 -3.1 -2.3 -2.1 3.1 -.4 Z" fill="#fff7d6" />
          </g>
        )}
        {acc === "bowtie" && (
          <g>
            <path d="M47 77 L60 82 L47 88 Z" fill="#e11d48" />
            <path d="M73 77 L60 82 L73 88 Z" fill="#e11d48" />
            <circle cx="60" cy="82" r="3.2" fill="#9f1239" />
          </g>
        )}
        {acc === "scarf" && (
          <g>
            <path d="M30 80 Q60 94 90 80 L90 88 Q60 102 30 88 Z" fill="#dc2626" />
            <path d="M38 84 L38 92 M50 88 L50 96 M62 89 L62 97 M74 87 L74 95 M84 83 L84 91" stroke="#fca5a5" strokeWidth="2.5" opacity="0.7" />
            <path d="M72 90 L80 112 L70 112 L66 92 Z" fill="#b91c1c" />
            <path d="M70 112 l1 4 M74 112 l1 4 M78 112 l1 4" stroke="#b91c1c" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}
      </g>

      <g transform={anchorTransform(anchors.face, 56)}>
        {acc === "glasses" && (
          <g>
            <rect x="30" y="47" width="28" height="17" rx="7" fill="#0f172a" opacity="0.94" />
            <rect x="62" y="47" width="28" height="17" rx="7" fill="#0f172a" opacity="0.94" />
            <path d="M58 53 q2 -3 4 0" stroke="#0f172a" strokeWidth="3" fill="none" />
            <path d="M34 51 l8 0" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
            <path d="M66 51 l8 0" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          </g>
        )}
        {acc === "vr" && (
          <g>
            <path d="M24 56 Q24 18 60 18 Q96 18 96 56" stroke="#334155" strokeWidth="4" fill="none" />
            <rect x="26" y="43" width="68" height="26" rx="11" fill="#0f172a" />
            <rect x="30" y="47" width="60" height="18" rx="8" fill={url(uid, "acc-vr")} />
            <path d="M36 51 l14 0" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
            <circle cx="86" cy="49" r="1.8" fill="#4ade80">
              {animate && <animate attributeName="opacity" values="1;0.2;1" dur="1.4s" repeatCount="indefinite" />}
            </circle>
          </g>
        )}
        {acc === "mustache" && <path d="M60 75 C53 70 43 71 37 79 C45 77 52 80 60 77 C68 80 75 77 83 79 C77 71 67 70 60 75 Z" fill="#3f2a1d" />}
        {acc === "monocle" && (
          <g>
            <circle cx="75" cy="56" r="14.5" fill="white" fillOpacity="0.12" stroke="#fbbf24" strokeWidth="3" />
            <path d="M88 62 Q98 80 86 98" stroke="#fbbf24" strokeWidth="1.5" fill="none" />
          </g>
        )}
        {acc === "antlers" && (
          <circle cx="60" cy="69" r="5.5" fill="#ef4444">
            {animate && <animate attributeName="opacity" values="1;0.55;1" dur="1.2s" repeatCount="indefinite" />}
          </circle>
        )}
        {acc === "headset" && (
          <g>
            <path d="M24 56 Q24 12 60 12 Q96 12 96 56" stroke="#1f2937" strokeWidth="6" fill="none" strokeLinecap="round" />
            <rect x="15" y="48" width="14" height="22" rx="6" fill="#111827" />
            <rect x="91" y="48" width="14" height="22" rx="6" fill="#111827" />
            <rect x="17" y="51" width="4" height="16" rx="2" fill="#22d3ee" />
            <rect x="99" y="51" width="4" height="16" rx="2" fill="#22d3ee" />
            <path d="M22 68 Q24 84 44 84" stroke="#1f2937" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="46" cy="84" r="3.5" fill="#111827" />
          </g>
        )}
      </g>

      <g transform={anchorTransform(anchors.head, 36)}>
        {acc === "crown" && (
          <g>
            <path d="M34 36 L38 12 L50 26 L60 6 L70 26 L82 12 L86 36 Z" fill={gold} stroke="#b45309" strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="60" cy="26" r="3.4" fill="#e11d48" />
            <circle cx="45" cy="30" r="2.4" fill="#22d3ee" />
            <circle cx="75" cy="30" r="2.4" fill="#22d3ee" />
          </g>
        )}
        {acc === "cap" && (
          <g>
            <path d="M30 36 Q32 10 60 10 Q88 10 90 36 Z" fill="#ef4444" />
            <path d="M84 34 Q104 32 108 40 L84 40 Z" fill="#b91c1c" />
            <circle cx="60" cy="11" r="3" fill="#b91c1c" />
            <path d="M45 30 Q60 18 75 30" stroke="white" strokeWidth="2" fill="none" opacity="0.5" />
          </g>
        )}
        {acc === "tophat" && (
          <g>
            <ellipse cx="60" cy="34" rx="34" ry="6" fill="#111827" />
            <rect x="40" y="4" width="40" height="30" rx="3" fill="#1f2937" />
            <rect x="40" y="24" width="40" height="6" fill="#7c3aed" />
            <path d="M44 8 l0 14" stroke="white" strokeWidth="2" opacity="0.25" strokeLinecap="round" />
          </g>
        )}
        {acc === "wizard" && (
          <g>
            <path d="M28 38 Q60 30 92 38 L66 2 Q62 -2 58 6 Z" fill="#4338ca" />
            <ellipse cx="60" cy="37" rx="36" ry="6" fill="#312e81" />
            <path d="M50 22 l2 4 4 1 -4 1 -2 4 -2 -4 -4 -1 4 -1 Z" fill="#fde68a">
              {animate && <animate attributeName="opacity" values="1;0.3;1" dur="1.8s" repeatCount="indefinite" />}
            </path>
            <circle cx="70" cy="16" r="1.8" fill="#fde68a">
              {animate && <animate attributeName="opacity" values="0.3;1;0.3" dur="2.2s" repeatCount="indefinite" />}
            </circle>
            <circle cx="64" cy="30" r="1.4" fill="#fbcfe8" />
          </g>
        )}
        {acc === "halo" && (
          <g>
            {animate && <animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="2.6s" repeatCount="indefinite" />}
            <ellipse cx="60" cy="14" rx="24" ry="6" fill="none" stroke="#fde68a" strokeWidth="7" opacity="0.35" />
            <ellipse cx="60" cy="14" rx="24" ry="6" fill="none" stroke={gold} strokeWidth="4" />
          </g>
        )}
        {acc === "santa" && (
          <g>
            <path d="M30 36 Q36 6 66 8 Q90 10 100 30 L92 34 Q84 20 74 22 Q86 30 88 36 Z" fill="#dc2626" />
            <path d="M66 10 Q80 12 88 26" stroke="#fca5a5" strokeWidth="2" fill="none" opacity="0.5" />
            <rect x="26" y="32" width="66" height="10" rx="5" fill="#f8fafc" />
            <circle cx="98" cy="32" r="6" fill="#f8fafc">
              {animate && <animateTransform attributeName="transform" type="translate" values="0 0;0 2;0 0" dur="1.8s" repeatCount="indefinite" />}
            </circle>
          </g>
        )}
        {acc === "antlers" && (
          <g stroke="#92400e" strokeWidth="4.5" strokeLinecap="round" fill="none">
            <path d="M40 34 L32 10 M34 18 L22 14 M33 14 L38 4" />
            <path d="M80 34 L88 10 M86 18 L98 14 M87 14 L82 4" />
          </g>
        )}
        {acc === "party" && (
          <g>
            <path d="M42 36 L60 0 L78 36 Z" fill="#a855f7" />
            <path d="M48 24 L72 24 M45 30 L75 30 M52 14 L68 14" stroke="#fde047" strokeWidth="3" />
            <circle cx="60" cy="1" r="4.5" fill="#f472b6">
              {animate && <animate attributeName="r" values="4.5;5.5;4.5" dur="1.4s" repeatCount="indefinite" />}
            </circle>
          </g>
        )}
        {acc === "flowers" && (
          <g>
            <path d="M28 34 Q60 22 92 34" stroke="#15803d" strokeWidth="4" fill="none" />
            {[32, 46, 60, 74, 88].map((x, i) => (
              <g key={x} transform={`translate(${x} ${i === 2 ? 26 : i % 2 ? 29 : 33})`}>
                {[0, 72, 144, 216, 288].map((r) => (
                  <ellipse key={r} cx="0" cy="-4" rx="3" ry="4.5" fill={["#f9a8d4", "#fde047", "#c4b5fd", "#fdba74", "#f9a8d4"][i]} transform={`rotate(${r})`} />
                ))}
                <circle r="2.4" fill="#f59e0b" />
              </g>
            ))}
          </g>
        )}
        {acc === "beret" && (
          <g>
            <ellipse cx="56" cy="27" rx="33" ry="11" fill="#be123c" transform="rotate(-8 56 27)" />
            <path d="M31 36 Q60 28 88 33" stroke="#881337" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M54 17 l2 -6" stroke="#9f1239" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}
        {acc === "chef" && (
          <g stroke="#cbd5e1" strokeWidth="1.2">
            <circle cx="44" cy="17" r="11" fill="white" />
            <circle cx="76" cy="17" r="11" fill="white" />
            <circle cx="60" cy="11" r="13" fill="white" />
            <rect x="40" y="16" width="40" height="18" fill="white" stroke="none" />
            <rect x="38" y="29" width="44" height="9" rx="3" fill="#e2e8f0" />
          </g>
        )}
        {acc === "viking" && (
          <g>
            <path d="M33 30 Q15 26 12 6 Q22 21 37 21 Z" fill="#fef3c7" stroke="#d6d3d1" strokeWidth="1.2" />
            <path d="M87 30 Q105 26 108 6 Q98 21 83 21 Z" fill="#fef3c7" stroke="#d6d3d1" strokeWidth="1.2" />
            <path d="M30 38 Q30 12 60 12 Q90 12 90 38 Z" fill="#94a3b8" />
            <path d="M60 12 L60 38" stroke="#64748b" strokeWidth="4" />
            <rect x="28" y="32" width="64" height="7" rx="3" fill="#64748b" />
            {[36, 48, 72, 84].map((x) => (
              <circle key={x} cx={x} cy="35.5" r="1.6" fill="#e2e8f0" />
            ))}
          </g>
        )}
        {acc === "cowboy" && (
          <g>
            <path d="M40 31 Q39 8 52 10 Q60 15 68 10 Q81 8 80 31 Z" fill="#92400e" />
            <rect x="40" y="25" width="40" height="6" fill="#451a03" />
            <path d="M16 31 Q60 44 104 31 Q106 38 97 41 Q60 51 23 41 Q14 38 16 31 Z" fill="#78350f" />
          </g>
        )}
        {acc === "pirate" && (
          <g>
            <path d="M20 36 Q38 4 60 12 Q82 4 100 36 Q60 26 20 36 Z" fill="#111827" />
            <path d="M20 36 Q60 26 100 36" stroke="#fbbf24" strokeWidth="2.5" fill="none" />
            <circle cx="60" cy="20" r="5" fill="#f8fafc" />
            <circle cx="58.2" cy="19.5" r="1.1" fill="#111827" />
            <circle cx="61.8" cy="19.5" r="1.1" fill="#111827" />
            <path d="M53 24 L67 31 M67 24 L53 31" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        {acc === "ninja" && (
          <g>
            <path d="M92 36 L109 29 L105 40 Z" fill="#b91c1c" />
            <path d="M92 38 L107 47 L100 49 Z" fill="#b91c1c" />
            <path d="M27 35 Q60 26 93 35 L93 42 Q60 33 27 42 Z" fill="#dc2626" />
            <rect x="52" y="28.5" width="16" height="8" rx="2" fill="#cbd5e1" />
            <circle cx="60" cy="32.5" r="1.8" fill="#64748b" />
          </g>
        )}
      </g>
    </g>
  );
}
