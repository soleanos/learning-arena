import { Blush, Eyes, GroundShadow, Sparkle, url, type Anchors, type ArtProps } from "./parts";

export const FOLIO_ANCHORS: Anchors[] = [
  { face: { x: 60, y: 56, s: 0.86 }, head: { x: 60, y: 34, s: 0.92 }, neck: { x: 60, y: 84, s: 0.66 } },
  { face: { x: 60, y: 55, s: 0.86 }, head: { x: 60, y: 33, s: 0.92 }, neck: { x: 60, y: 83, s: 0.72 } },
  { face: { x: 60, y: 54, s: 0.86 }, head: { x: 60, y: 32, s: 0.92 }, neck: { x: 60, y: 82, s: 0.76 } },
  { face: { x: 60, y: 54, s: 0.86 }, head: { x: 60, y: 32, s: 0.92 }, neck: { x: 60, y: 82, s: 0.76 } },
];

function FolioDefs({ uid }: { uid: string }) {
  return (
    <>
      <linearGradient id={`${uid}-fur`} x1="0.2" y1="0" x2="0.6" y2="1">
        <stop offset="0%" stopColor="#ffb067" />
        <stop offset="55%" stopColor="#f97316" />
        <stop offset="100%" stopColor="#d9480f" />
      </linearGradient>
      <linearGradient id={`${uid}-fur-dark`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#c2410c" />
        <stop offset="100%" stopColor="#7c2d12" />
      </linearGradient>
      <linearGradient id={`${uid}-cream`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fffaf3" />
        <stop offset="100%" stopColor="#fde2c4" />
      </linearGradient>
      <linearGradient id={`${uid}-leather`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#a16207" />
        <stop offset="100%" stopColor="#713f12" />
      </linearGradient>
      <radialGradient id={`${uid}-wisp`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stopColor="#fffbeb" />
        <stop offset="40%" stopColor="#fcd34d" />
        <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

function Tail({ uid, d, tip, glow, animate, delay = 0 }: { uid: string; d: string; tip: string; glow?: { x: number; y: number }; animate: boolean; delay?: number }) {
  return (
    <g>
      <path d={d} fill={url(uid, "fur")} />
      <path d={tip} fill={url(uid, "cream")} />
      {glow && (
        <circle cx={glow.x} cy={glow.y} r="9" fill={url(uid, "wisp")}>
          {animate && <animate attributeName="r" values="7;10.5;7" dur="2.6s" begin={`${delay}s`} repeatCount="indefinite" />}
        </circle>
      )}
    </g>
  );
}

function Page({ x, y, rot, animate, delay }: { x: number; y: number; rot: number; animate: boolean; delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {animate && <animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;0 -3;0 0" dur="3s" begin={`${delay}s`} repeatCount="indefinite" />}
      <rect x="-6" y="-7.5" width="12" height="15" rx="1.5" fill="#fffbeb" stroke="#fcd34d" strokeWidth="0.8" />
      <path d="M-3.5 -3.5 h7 M-3.5 -0.5 h7 M-3.5 2.5 h4.5" stroke="#b45309" strokeWidth="0.9" strokeLinecap="round" opacity="0.6" />
    </g>
  );
}

/** Folio, le renard collectionneur d'idées : renardeau, éclaireur, érudit, renard des arcanes. */
export function FolioArt({ stage, mood, uid, animate }: ArtProps) {
  const lift = stage === 0 ? 0 : stage === 1 ? 1 : 2;
  const headTop = 30 - lift;
  const eyeY = 56 - lift;
  return (
    <g>
      <defs>
        <FolioDefs uid={uid} />
      </defs>
      <GroundShadow y={113} rx={stage >= 2 ? 30 : 25} />

      {stage === 3 ? (
        <g>
          <Tail uid={uid} animate={animate} d="M52 100 C32 106 6 98 4 74 C3 64 12 60 17 66 C18 82 30 90 52 92 Z" tip="M4 74 C3 64 12 60 17 66 C17 71 11 74 4 74 Z" glow={{ x: 9, y: 66 }} />
          <Tail uid={uid} animate={animate} delay={0.9} d="M68 100 C88 106 114 98 116 74 C117 64 108 60 103 66 C102 82 90 90 68 92 Z" tip="M116 74 C117 64 108 60 103 66 C103 71 109 74 116 74 Z" glow={{ x: 111, y: 66 }} />
          <Tail uid={uid} animate={animate} delay={1.7} d="M66 92 C92 90 112 72 110 46 C109 38 100 37 99 44 C102 62 88 78 64 84 Z" tip="M110 46 C109 38 100 37 99 44 C102 46 106 47 110 46 Z" glow={{ x: 105, y: 41 }} />
        </g>
      ) : (
        <Tail
          uid={uid}
          animate={animate}
          d={
            stage === 2
              ? "M66 104 C88 110 108 96 104 72 C102 60 92 56 88 64 C94 78 88 94 66 94 Z"
              : stage === 1
                ? "M68 104 C88 108 104 96 101 78 C99 69 91 67 89 74 C93 86 86 96 68 96 Z"
                : "M70 104 C88 107 101 96 99 81 C98 74 91 72 89 78 C92 88 85 97 70 97 Z"
          }
          tip={stage === 2 ? "M104 72 C102 60 92 56 88 64 C92 68 98 70 104 72 Z" : stage === 1 ? "M101 78 C99 69 91 67 89 74 C92 76 96 78 101 78 Z" : "M99 81 C98 74 91 72 89 78 C92 80 95 81 99 81 Z"}
        />
      )}

      <ellipse cx="60" cy={96 - lift} rx={21 + lift * 2} ry={15 + lift} fill={url(uid, "fur")} />
      <ellipse cx="60" cy={95 - lift} rx={11 + lift} ry={11 + lift / 2} fill={url(uid, "cream")} />
      <g fill={url(uid, "fur-dark")}>
        <ellipse cx="51" cy="108" rx="6.5" ry="4.2" />
        <ellipse cx="69" cy="108" rx="6.5" ry="4.2" />
      </g>

      {stage >= 1 && (
        <g>
          <path d={`M43 ${84 - lift} L78 ${104 - lift}`} stroke={url(uid, "leather")} strokeWidth="3.4" strokeLinecap="round" />
          {stage === 2 && <path d="M80 92 C84 80 92 74 96 72 C93 78 88 86 82 93 Z" fill="#f0fdfa" stroke="#14b8a6" strokeWidth="0.8" />}
          <rect x="71" y={95 - lift} width="19" height="14" rx="4" fill={url(uid, "leather")} />
          {stage >= 1 && <rect x="74" y={92 - lift} width="11" height="6" rx="1" fill="#fffbeb" transform={`rotate(-8 79 ${95 - lift})`} />}
          <path d={`M71 ${99 - lift} h19 v-1 q0 -3 -3 -3 h-13 q-3 0 -3 3 Z`} fill="#854d0e" />
          <path d={`M71 ${99 - lift} q9.5 6 19 0`} fill="#92400e" />
          <circle cx="80.5" cy={102 - lift} r="1.8" fill="#fcd34d" />
        </g>
      )}

      {stage >= 2 && <path d={`M44 ${82 - lift} l4 7 l4 -5 l4 7 l4 -6 l4 6 l4 -6 l4 7 l4 -5 l4 7 C66 92 54 92 44 ${82 - lift} Z`} fill={url(uid, "cream")} />}

      <path d={`M31 ${48 - lift} L25 ${12 - lift} Q41 ${19 - lift} 51 ${35 - lift} Z`} fill={url(uid, "fur")} />
      <path d={`M33 ${42 - lift} L29 ${19 - lift} Q39 ${25 - lift} 46 ${35 - lift} Z`} fill="#fde3c8" />
      <path d={`M25 ${12 - lift} Q33 ${15 - lift} 37 ${19 - lift} L28 ${25 - lift} Z`} fill={url(uid, "fur-dark")} />
      <path d={`M89 ${48 - lift} L95 ${12 - lift} Q79 ${19 - lift} 69 ${35 - lift} Z`} fill={url(uid, "fur")} />
      <path d={`M87 ${42 - lift} L91 ${19 - lift} Q81 ${25 - lift} 74 ${35 - lift} Z`} fill="#fde3c8" />
      <path d={`M95 ${12 - lift} Q87 ${15 - lift} 83 ${19 - lift} L92 ${25 - lift} Z`} fill={url(uid, "fur-dark")} />

      <path
        d={`M60 ${headTop} C81 ${headTop} 95 ${headTop + 12} 96 ${headTop + 26} C97 ${headTop + 37} 89 ${headTop + 45} 76 ${headTop + 49} L60 ${headTop + 53} L44 ${headTop + 49} C31 ${headTop + 45} 23 ${headTop + 37} 24 ${headTop + 26} C25 ${headTop + 12} 39 ${headTop} 60 ${headTop} Z`}
        fill={url(uid, "fur")}
      />
      <path d={`M42 ${headTop + 5} q12 -6 26 -3`} stroke="white" strokeOpacity="0.35" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path
        d={`M60 ${headTop + 30} C68 ${headTop + 30} 82 ${headTop + 33} 95 ${headTop + 29} C93 ${headTop + 41} 81 ${headTop + 49} 60 ${headTop + 53} C39 ${headTop + 49} 27 ${headTop + 41} 25 ${headTop + 29} C38 ${headTop + 33} 52 ${headTop + 30} 60 ${headTop + 30} Z`}
        fill={url(uid, "cream")}
      />
      {stage === 3 && <Sparkle x={60} y={headTop + 10} r={4.5} fill="#fde68a" animate={animate} />}

      <Eyes left={47} right={73} y={eyeY} mood={mood} ink="#2a160b" />
      <Blush left={38} right={82} y={eyeY + 11} />
      <ellipse cx="60" cy={eyeY + 11} rx="4.2" ry="3.1" fill="#2a160b" />
      <ellipse cx="58.8" cy={eyeY + 10} rx="1.3" ry="0.8" fill="white" opacity="0.7" />
      {mood === "joy" ? (
        <path d={`M55 ${eyeY + 15} q5 6 10 0 z`} fill="#2a160b" />
      ) : (
        <path d={`M55.5 ${eyeY + 15.5} q2.25 2.5 4.5 0 q2.25 2.5 4.5 0`} stroke="#2a160b" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      )}

      {stage === 3 && (
        <g>
          <Page x={16} y={42} rot={-14} animate={animate} delay={0} />
          <Page x={96} y={16} rot={12} animate={animate} delay={1.1} />
          <Page x={26} y={14} rot={8} animate={animate} delay={2} />
          <Sparkle x={112} y={26} r={3} fill="#fde68a" animate={animate} delay={0.5} />
        </g>
      )}
    </g>
  );
}
