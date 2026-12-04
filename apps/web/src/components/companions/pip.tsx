import { GroundShadow, Sparkle, url, type Anchors, type ArtProps } from "./parts";

export const PIP_ANCHORS: Anchors[] = [
  { face: { x: 60, y: 57, s: 0.78 }, head: { x: 60, y: 35, s: 0.98 }, neck: { x: 60, y: 82, s: 0.72 } },
  { face: { x: 60, y: 57, s: 0.78 }, head: { x: 60, y: 35, s: 0.98 }, neck: { x: 60, y: 81, s: 0.76 } },
  { face: { x: 60, y: 55, s: 0.8 }, head: { x: 60, y: 33, s: 1 }, neck: { x: 60, y: 80, s: 0.78 } },
  { face: { x: 60, y: 55, s: 0.8 }, head: { x: 60, y: 33, s: 1 }, neck: { x: 60, y: 80, s: 0.78 } },
];

function PipDefs({ uid }: { uid: string }) {
  return (
    <>
      <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="55%" stopColor="#e2eef5" />
        <stop offset="100%" stopColor="#a9c1d1" />
      </linearGradient>
      <linearGradient id={`${uid}-steel`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#9db4c4" />
        <stop offset="100%" stopColor="#5f7889" />
      </linearGradient>
      <linearGradient id={`${uid}-screen`} x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stopColor="#25395c" />
        <stop offset="100%" stopColor="#0b1426" />
      </linearGradient>
      <radialGradient id={`${uid}-coral`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0%" stopColor="#ffc2a8" />
        <stop offset="45%" stopColor="#ff7a50" />
        <stop offset="100%" stopColor="#e0441b" />
      </radialGradient>
      <radialGradient id={`${uid}-core`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stopColor="#ecfeff" />
        <stop offset="45%" stopColor="#5eead4" />
        <stop offset="100%" stopColor="#0e7490" />
      </radialGradient>
      <linearGradient id={`${uid}-flame`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fff7d6" />
        <stop offset="40%" stopColor="#fdba74" />
        <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${uid}-flame-cyan`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ecfeff" />
        <stop offset="40%" stopColor="#67e8f9" />
        <stop offset="100%" stopColor="#0891b2" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${uid}-pgold`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef3c7" />
        <stop offset="50%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
    </>
  );
}

function ScreenFace({ y, mood, uid }: { y: number; mood: ArtProps["mood"]; uid: string }) {
  const glow = "#5eead4";
  return (
    <g>
      <rect x="34" y={y - 16} width="52" height="33" rx="12" fill={url(uid, "screen")} />
      <rect x="34" y={y - 16} width="52" height="33" rx="12" fill="none" stroke="#0b1426" strokeOpacity="0.5" strokeWidth="1.5" />
      <path d={`M40 ${y - 12} L52 ${y - 12} L40 ${y + 2} Z`} fill="white" opacity="0.07" />
      {mood === "joy" ? (
        <g stroke={glow} strokeWidth="3.2" fill="none" strokeLinecap="round">
          <path d={`M44 ${y + 1} q5 -8 10 0`} />
          <path d={`M66 ${y + 1} q5 -8 10 0`} />
        </g>
      ) : (
        <g className="animate-blink" style={{ transformOrigin: `60px ${y}px` }}>
          <rect x="45.5" y={y - (mood === "thinking" ? 8 : 6)} width="7" height={mood === "thinking" ? 7 : 10} rx="3.5" fill={glow} />
          <rect x="67.5" y={y - (mood === "thinking" ? 8 : 6)} width="7" height={mood === "thinking" ? 7 : 10} rx="3.5" fill={glow} />
        </g>
      )}
      {mood === "thinking" ? (
        <g fill={glow}>
          <circle cx="54" cy={y + 9} r="1.4" />
          <circle cx="60" cy={y + 9} r="1.4" opacity="0.7" />
          <circle cx="66" cy={y + 9} r="1.4" opacity="0.4" />
        </g>
      ) : (
        <path d={`M54 ${y + 7} q6 ${mood === "joy" ? 6 : 4} 12 0`} stroke={glow} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      )}
      <ellipse cx="41" cy={y + 6} rx="3.2" ry="2" fill="#fb7185" opacity="0.55" />
      <ellipse cx="79" cy={y + 6} rx="3.2" ry="2" fill="#fb7185" opacity="0.55" />
    </g>
  );
}

function Antenna({ stage, uid, animate, top }: { stage: number; uid: string; animate: boolean; top: number }) {
  if (stage === 3) {
    return (
      <g>
        <path d={`M60 ${top} L60 ${top - 12}`} stroke={url(uid, "steel")} strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy={top - 17} r="10" fill="#fde68a" opacity="0.25">
          {animate && <animate attributeName="r" values="8;11;8" dur="2.2s" repeatCount="indefinite" />}
        </circle>
        <Sparkle x={60} y={top - 17} r={7.5} fill={url(uid, "pgold")} animate={false} />
      </g>
    );
  }
  return (
    <g>
      <path d={`M60 ${top} L60 ${top - 12}`} stroke={url(uid, "steel")} strokeWidth="3" strokeLinecap="round" />
      <circle cx="60" cy={top - 16} r="8.5" fill="#ff7a50" opacity="0.22">
        {animate && <animate attributeName="opacity" values="0.3;0.05;0.3" dur="1.8s" repeatCount="indefinite" />}
      </circle>
      <circle cx="60" cy={top - 16} r="5.2" fill={url(uid, "coral")} />
      <circle cx="58.3" cy={top - 17.8} r="1.6" fill="white" opacity="0.8" />
    </g>
  );
}

/** Pip, le petit robot : prototype, assembleur, ingénieur, méca-sage. */
export function PipArt({ stage, mood, uid, animate }: ArtProps) {
  const hover = stage >= 2;
  const headY = stage >= 2 ? 30 : 32;
  const faceY = headY + 25;
  const gold = stage === 3;
  return (
    <g>
      <defs>
        <PipDefs uid={uid} />
      </defs>
      <GroundShadow y={113} rx={hover ? 16 : 22} opacity={hover ? 0.14 : 0.22} />

      {gold && (
        <path d="M14 96 A47 11 -10 0 1 106 80" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="2" fill="none" />
      )}

      {hover && (
        <g>
          <rect x="33" y="80" width="11" height="21" rx="4.5" fill={url(uid, "steel")} />
          <rect x="76" y="80" width="11" height="21" rx="4.5" fill={url(uid, "steel")} />
          {[38.5, 81.5].map((x, i) => (
            <g key={x}>
              <path d={`M${x - 5.5} 100 Q${x} 122 ${x + 5.5} 100 Z`} fill={url(uid, gold ? "flame-cyan" : "flame")}>
                {animate && <animate attributeName="d" values={`M${x - 5.5} 100 Q${x} 122 ${x + 5.5} 100 Z;M${x - 5.5} 100 Q${x} 114 ${x + 5.5} 100 Z;M${x - 5.5} 100 Q${x} 122 ${x + 5.5} 100 Z`} dur={`${0.32 + i * 0.07}s`} repeatCount="indefinite" />}
              </path>
              <path d={`M${x - 2.5} 100 Q${x} 110 ${x + 2.5} 100 Z`} fill="#fffbeb" />
            </g>
          ))}
        </g>
      )}

      {!hover && (
        <g fill={url(uid, "steel")}>
          <ellipse cx="49" cy="107" rx="7.5" ry="4.8" />
          <ellipse cx="71" cy="107" rx="7.5" ry="4.8" />
        </g>
      )}

      {stage >= 1 && (
        <g fill="none" stroke={url(uid, "steel")} strokeWidth="4.5" strokeLinecap="round">
          <path d={hover ? "M42 88 Q30 92 27 102" : "M44 90 Q33 94 30 102"} />
          <path d={mood === "thinking" ? "M78 88 Q88 82 80 70" : "M76 88 Q90 84 94 72"} />
        </g>
      )}
      {stage >= 1 && (
        <g>
          <circle cx={hover ? 27 : 30} cy="104" r="5" fill={url(uid, gold ? "pgold" : "coral")} />
          <circle cx={mood === "thinking" ? 79 : 95} cy={mood === "thinking" ? 67 : 69} r="5" fill={url(uid, gold ? "pgold" : "coral")}>
            {animate && mood !== "thinking" && <animateTransform attributeName="transform" type="rotate" values="0 94 72;-14 94 80;0 94 72" dur="1.6s" repeatCount="indefinite" />}
          </circle>
        </g>
      )}

      <rect x="53" y={headY + 46} width="14" height="7" rx="2" fill={url(uid, "steel")} />
      <rect x={hover ? 40 : stage === 1 ? 42 : 44} y="81" width={hover ? 40 : stage === 1 ? 36 : 32} height={hover ? 24 : stage === 1 ? 26 : 24} rx="11" fill={url(uid, "metal")} stroke={gold ? "#f59e0b" : "none"} strokeWidth="1.6" />
      {gold && (
        <g fill={url(uid, "pgold")}>
          <path d="M40 92 Q40 82 50 81 L50 86 Q44 87 44 92 Z" />
          <path d="M80 92 Q80 82 70 81 L70 86 Q76 87 76 92 Z" />
        </g>
      )}
      {stage === 0 && (
        <g>
          <circle cx="60" cy="93" r="4.6" fill={url(uid, "coral")} />
          <circle cx="58.6" cy="91.6" r="1.4" fill="white" opacity="0.8" />
        </g>
      )}
      {stage === 1 && (
        <g>
          <rect x="49" y="87" width="22" height="12" rx="4" fill={url(uid, "screen")} />
          <circle cx="54.5" cy="93" r="1.9" fill="#5eead4" />
          <circle cx="60" cy="93" r="1.9" fill="#ff7a50" />
          <circle cx="65.5" cy="93" r="1.9" fill="#a3e635">
            {animate && <animate attributeName="opacity" values="1;0.2;1" dur="1.2s" repeatCount="indefinite" />}
          </circle>
        </g>
      )}
      {stage === 2 && (
        <g>
          <rect x="48" y="86" width="24" height="14" rx="5" fill={url(uid, "screen")} />
          <path d="M52 97 A8 8 0 0 1 68 97" stroke="#5eead4" strokeWidth="1.6" fill="none" opacity="0.7" />
          <path d="M60 97 L65 91" stroke="#ff7a50" strokeWidth="2" strokeLinecap="round">
            {animate && <animateTransform attributeName="transform" type="rotate" values="-50 60 97;8 60 97;-50 60 97" dur="3s" repeatCount="indefinite" />}
          </path>
        </g>
      )}
      {gold && (
        <g>
          <circle cx="60" cy="93" r="8.5" fill="#5eead4" opacity="0.25">
            {animate && <animate attributeName="r" values="7;10;7" dur="2s" repeatCount="indefinite" />}
          </circle>
          <circle cx="60" cy="93" r="6" fill={url(uid, "core")} stroke="#fbbf24" strokeWidth="1.4" />
        </g>
      )}

      <Antenna stage={stage} uid={uid} animate={animate} top={headY} />

      <rect x="26" y={headY} width="68" height="50" rx="20" fill={url(uid, "metal")} stroke={gold ? url(uid, "pgold") : "#8aa3b4"} strokeOpacity={gold ? 1 : 0.35} strokeWidth={gold ? 2.6 : 1.2} />
      <path d={`M37 ${headY + 7} q9 -4 22 -4`} stroke="white" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.9" />
      {[26, 94].map((x) => (
        <g key={x}>
          <circle cx={x} cy={faceY} r={stage >= 2 ? 7.5 : 5.5} fill={gold ? url(uid, "pgold") : stage >= 2 ? url(uid, "coral") : url(uid, "steel")} />
          <circle cx={x} cy={faceY} r={stage >= 2 ? 3.2 : 2.2} fill={stage >= 2 ? url(uid, "metal") : "#ff7a50"} />
        </g>
      ))}
      <ScreenFace y={faceY} mood={mood} uid={uid} />

      {gold && (
        <g>
          <path d="M106 80 A47 11 -10 0 1 14 96" stroke="#fbbf24" strokeWidth="2.4" fill="none" opacity="0.9" />
          {animate ? (
            <circle r="3" fill="#fef3c7">
              <animateMotion dur="3.4s" repeatCount="indefinite" path="M106 80 A47 11 -10 0 1 14 96 A47 11 -10 0 1 106 80" />
            </circle>
          ) : (
            <circle cx="36" cy="100" r="3" fill="#fef3c7" />
          )}
          <Sparkle x={18} y={40} r={4} fill="#fde68a" animate={animate} />
          <Sparkle x={104} y={30} r={3} fill="#fde68a" animate={animate} delay={0.8} />
        </g>
      )}
    </g>
  );
}
