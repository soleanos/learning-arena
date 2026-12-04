import { Blush, Eyes, Smile, Sparkle, url, type Anchors, type ArtProps } from "./parts";

export const TILIO_ANCHORS: Anchors[] = [
  { face: { x: 60, y: 80, s: 0.7 }, head: { x: 60, y: 58, s: 0.78 }, neck: { x: 60, y: 99, s: 0.6 } },
  { face: { x: 60, y: 82, s: 0.68 }, head: { x: 60, y: 60, s: 0.72 }, neck: { x: 60, y: 101, s: 0.58 } },
  { face: { x: 60, y: 86, s: 0.6 }, head: { x: 60, y: 24, s: 0.82 }, neck: { x: 60, y: 101, s: 0.56 } },
  { face: { x: 60, y: 90, s: 0.6 }, head: { x: 60, y: 22, s: 0.82 }, neck: { x: 60, y: 104, s: 0.56 } },
];

function TilioDefs({ uid }: { uid: string }) {
  return (
    <>
      <radialGradient id={`${uid}-leaf`} cx="0.35" cy="0.3" r="0.85">
        <stop offset="0%" stopColor="#bef264" />
        <stop offset="45%" stopColor="#4ade80" />
        <stop offset="100%" stopColor="#15803d" />
      </radialGradient>
      <radialGradient id={`${uid}-leaf-deep`} cx="0.5" cy="0.3" r="0.8">
        <stop offset="0%" stopColor="#4ade80" />
        <stop offset="100%" stopColor="#166534" />
      </radialGradient>
      <linearGradient id={`${uid}-seed`} x1="0.2" y1="0" x2="0.7" y2="1">
        <stop offset="0%" stopColor="#f5d3a1" />
        <stop offset="55%" stopColor="#d99a5b" />
        <stop offset="100%" stopColor="#a7652e" />
      </linearGradient>
      <linearGradient id={`${uid}-bark`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#8a5528" />
        <stop offset="40%" stopColor="#d9a066" />
        <stop offset="100%" stopColor="#7a4520" />
      </linearGradient>
      <linearGradient id={`${uid}-soil`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#6b4428" />
        <stop offset="100%" stopColor="#3b2414" />
      </linearGradient>
      <radialGradient id={`${uid}-firefly`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stopColor="#fefce8" />
        <stop offset="35%" stopColor="#fde047" />
        <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

function Leaf({ d, rib, uid }: { d: string; rib: string; uid: string }) {
  return (
    <g>
      <path d={d} fill={url(uid, "leaf")} />
      <path d={rib} stroke="#166534" strokeOpacity="0.45" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </g>
  );
}

function Soil({ uid, wide = false }: { uid: string; wide?: boolean }) {
  return (
    <g>
      <path d={wide ? "M12 114 Q60 96 108 114 Z" : "M24 113 Q60 99 96 113 Z"} fill={url(uid, "soil")} />
      <g stroke="#65a30d" strokeWidth="1.6" strokeLinecap="round" fill="none">
        <path d={wide ? "M20 111 l-2 -6 M24 110 l1 -6" : "M30 110 l-2 -5 M34 109 l1 -5"} />
        <path d={wide ? "M98 110 l2 -6 M94 110 l-1 -5" : "M88 110 l2 -5 M85 109 l-1 -5"} />
      </g>
    </g>
  );
}

function Blossom({ x, y, r = 3 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy={-r} rx={r * 0.7} ry={r} fill="#fbcfe8" transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.55} fill="#f472b6" />
    </g>
  );
}

function Acorn({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 -7 L0 -4" stroke="#713f12" strokeWidth="1.2" />
      <ellipse cx="0" cy="2" rx="3.6" ry="4.6" fill="#c98a45" />
      <path d="M-4.4 -1 Q0 -6 4.4 -1 Z" fill="#7c4a1e" />
    </g>
  );
}

function Firefly({ uid, x, y, animate, delay }: { uid: string; x: number; y: number; animate: boolean; delay: number }) {
  return (
    <g>
      {animate && <animateTransform attributeName="transform" type="translate" values="0 0;3 -4;-2 -2;0 0" dur="4s" begin={`${delay}s`} repeatCount="indefinite" />}
      <circle cx={x} cy={y} r="5.5" fill={url(uid, "firefly")} />
      <circle cx={x} cy={y} r="1.8" fill="#fefce8">
        {animate && <animate attributeName="opacity" values="1;0.2;1" dur="1.8s" begin={`${delay}s`} repeatCount="indefinite" />}
      </circle>
    </g>
  );
}

function Crown({ uid, circles }: { uid: string; circles: [number, number, number][] }) {
  return (
    <g>
      {circles.map(([cx, cy, r], i) => (
        <circle key={`d${i}`} cx={cx} cy={cy + 3} r={r} fill={url(uid, "leaf-deep")} />
      ))}
      {circles.map(([cx, cy, r], i) => (
        <circle key={`l${i}`} cx={cx} cy={cy} r={r} fill={url(uid, "leaf")} />
      ))}
      {circles.map(([cx, cy, r], i) => (
        <path key={`h${i}`} d={`M${cx - r * 0.55} ${cy - r * 0.35} q${r * 0.3} ${-r * 0.4} ${r * 0.7} ${-r * 0.42}`} stroke="white" strokeOpacity="0.4" strokeWidth="2" fill="none" strokeLinecap="round" />
      ))}
    </g>
  );
}

/** Tilio, le jeune arbre : graine, pousse, jeune arbre, grand chêne. */
export function TilioArt({ stage, mood, uid, animate }: ArtProps) {
  const sway = animate ? <animateTransform attributeName="transform" type="rotate" values="-3 60 54;3 60 54;-3 60 54" dur="5s" repeatCount="indefinite" /> : null;

  if (stage <= 1) {
    const big = stage === 1;
    const cy = big ? 82 : 80;
    const top = big ? 56 : 53;
    return (
      <g>
        <defs>
          <TilioDefs uid={uid} />
        </defs>
        <Soil uid={uid} />
        <g>
          {sway}
          <path d={big ? `M60 ${top + 2} C58 46 62 34 60 20` : `M60 ${top + 2} C59 46 61 40 60 36`} stroke="#16a34a" strokeWidth={big ? 4 : 3.5} fill="none" strokeLinecap="round" />
          {big ? (
            <>
              <Leaf uid={uid} d="M59 44 C50 34 36 36 33 42 C41 50 53 50 59 44 Z" rib="M58 44 Q46 42 36 42" />
              <Leaf uid={uid} d="M61 36 C70 26 86 26 90 32 C82 42 68 42 61 36 Z" rib="M62 36 Q75 33 87 32" />
              <Leaf uid={uid} d="M60 22 C52 12 42 12 39 16 C44 24 54 26 60 22 Z" rib="M59 22 Q50 18 42 16" />
              <Leaf uid={uid} d="M60 21 C66 10 78 8 82 12 C78 21 67 25 60 21 Z" rib="M61 21 Q70 15 79 12" />
            </>
          ) : (
            <>
              <Leaf uid={uid} d="M60 38 C50 26 36 28 33 34 C41 43 53 43 60 38 Z" rib="M59 38 Q47 35 36 34" />
              <Leaf uid={uid} d="M60 36 C70 21 86 21 90 29 C82 40 68 42 60 36 Z" rib="M61 36 Q75 31 87 29" />
            </>
          )}
        </g>
        {big && (
          <g stroke="#9a6534" strokeWidth="3.2" strokeLinecap="round" fill="none">
            <path d={mood === "joy" ? "M36 84 Q28 76 26 66" : "M36 86 Q28 84 24 76"} />
            <path d={mood === "thinking" ? "M84 86 Q88 80 82 72" : "M84 86 Q92 84 96 76"} />
          </g>
        )}
        {big && (
          <g>
            <Leaf uid={uid} d={mood === "joy" ? "M26 66 C20 60 20 54 24 52 C28 56 29 62 26 66 Z" : "M24 76 C17 74 14 68 17 65 C22 66 25 71 24 76 Z"} rib="M24 74 L19 67" />
            <Leaf uid={uid} d={mood === "thinking" ? "M82 72 C78 66 80 60 84 60 C87 64 86 70 82 72 Z" : "M96 76 C103 74 106 68 103 65 C98 66 95 71 96 76 Z"} rib="M96 74 L101 67" />
          </g>
        )}
        <ellipse cx="60" cy={cy} rx={big ? 25 : 28} ry={big ? 29 : 27} fill={url(uid, "seed")} />
        <path d={`M${big ? 42 : 40} ${cy - 14} q8 -10 20 -11`} stroke="white" strokeOpacity="0.45" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d={`M60 ${top} q-2.5 5 0 10`} stroke="#7a4520" strokeOpacity="0.45" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        {big && (
          <g fill="#7a4520" opacity="0.25">
            <ellipse cx="44" cy="98" rx="2" ry="1.2" />
            <ellipse cx="76" cy="66" rx="1.6" ry="1" />
          </g>
        )}
        <Eyes left={50} right={70} y={cy} scale={0.92} mood={mood} ink="#2b1708" />
        <Blush left={42} right={78} y={cy + 9} scale={0.8} />
        <Smile y={cy + 9} mood={mood} ink="#2b1708" />
      </g>
    );
  }

  const great = stage === 3;
  const eyeY = great ? 90 : 86;
  return (
    <g>
      <defs>
        <TilioDefs uid={uid} />
      </defs>
      <Soil uid={uid} wide={great} />
      {great && (
        <g stroke="#7a4520" strokeWidth="3.4" strokeLinecap="round" fill="none">
          <path d="M40 110 Q30 112 20 116" />
          <path d="M80 110 Q90 112 100 116" />
          <path d="M50 111 Q46 115 40 118" />
        </g>
      )}
      <path d={great ? "M34 112 C37 94 41 76 47 62 L73 62 C79 76 83 94 86 112 Z" : "M41 110 C42 92 44 74 48 62 L72 62 C76 74 78 92 79 110 Z"} fill={url(uid, "bark")} />
      <g stroke="#5c3317" strokeOpacity="0.35" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d={great ? "M44 104 q2 -8 0 -14" : "M47 104 q2 -7 0 -12"} />
        <path d={great ? "M77 106 q-2 -8 0 -16" : "M74 104 q-2 -7 0 -12"} />
        {great && <ellipse cx="72" cy="78" rx="3" ry="4" />}
      </g>
      <g stroke="#8a5528" strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d={mood === "joy" ? (great ? "M38 92 Q26 84 22 72" : "M44 90 Q32 82 28 72") : great ? "M38 96 Q26 96 18 88" : "M44 94 Q32 94 26 86"} />
        <path d={mood === "thinking" ? (great ? "M82 94 Q90 88 84 78" : "M76 92 Q84 86 78 76") : great ? "M82 96 Q94 96 102 88" : "M76 94 Q88 94 94 86"} />
      </g>

      <g>
        {sway}
        <Crown
          uid={uid}
          circles={
            great
              ? [
                  [16, 58, 12],
                  [104, 58, 12],
                  [32, 44, 19],
                  [88, 44, 19],
                  [46, 26, 15],
                  [74, 26, 15],
                  [60, 38, 22],
                  [42, 60, 15],
                  [78, 60, 15],
                  [60, 62, 14],
                ]
              : [
                  [36, 50, 16],
                  [84, 50, 16],
                  [48, 32, 14],
                  [72, 32, 14],
                  [60, 42, 21],
                  [60, 58, 13],
                ]
          }
        />
        {great ? (
          <g>
            <Blossom x={30} y={38} />
            <Blossom x={60} y={22} r={3.4} />
            <Blossom x={90} y={40} />
            <Blossom x={46} y={56} r={2.6} />
            <Blossom x={104} y={56} r={2.6} />
            <Acorn x={22} y={70} />
            <Acorn x={84} y={70} />
          </g>
        ) : (
          <g>
            <Blossom x={44} y={36} r={2.6} />
            <Blossom x={78} y={46} r={2.6} />
          </g>
        )}
      </g>

      <Eyes left={51} right={69} y={eyeY} scale={0.82} mood={mood} ink="#2b1708" />
      <Blush left={44} right={76} y={eyeY + 8} scale={0.7} />
      <Smile y={eyeY + 8} scale={0.85} mood={mood} ink="#2b1708" />

      {great && (
        <g>
          <Firefly uid={uid} x={10} y={84} animate={animate} delay={0} />
          <Firefly uid={uid} x={108} y={80} animate={animate} delay={1.2} />
          <Firefly uid={uid} x={100} y={20} animate={animate} delay={2.1} />
          <Firefly uid={uid} x={18} y={24} animate={animate} delay={0.6} />
          <Sparkle x={60} y={6} r={4} fill="#fde68a" animate={animate} />
        </g>
      )}
    </g>
  );
}
