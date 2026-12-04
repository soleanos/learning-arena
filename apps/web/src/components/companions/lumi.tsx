import { Sparkle, url, type Anchors, type ArtProps } from "./parts";

const IDENTITY: Anchors = { face: { x: 60, y: 56, s: 1 }, head: { x: 60, y: 36, s: 1 }, neck: { x: 60, y: 82, s: 1 } };
export const LUMI_ANCHORS: Anchors[] = [{ face: { x: 60, y: 58, s: 1.02 }, head: { x: 60, y: 39, s: 0.96 }, neck: { x: 60, y: 84, s: 0.95 } }, IDENTITY, IDENTITY, IDENTITY];

const v = (name: string) => ({ fill: `var(--lumi-${name})` });
const stop = (name: string) => ({ stopColor: `var(--lumi-${name})` });

/** Lumi, la chouette historique : ses couleurs suivent le thème et la palette équipée. */
export function LumiArt({ stage, mood, uid, animate, hat }: ArtProps & { hat: boolean }) {
  const owlet = stage === 0;
  const eyeY = owlet ? 58 : 56;
  const eyeR = owlet ? 14 : 13;
  const pupilOffset = mood === "thinking" ? -3 : 0;
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style={stop("1")} />
          <stop offset="100%" style={stop("2")} />
        </linearGradient>
        <linearGradient id={`${uid}-belly`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={stop("belly-1")} />
          <stop offset="100%" style={stop("belly-2")} />
        </linearGradient>
        <linearGradient id={`${uid}-lgold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>

      {stage === 3 && (
        <g stroke="#f59e0b" strokeOpacity="0.55" strokeWidth="1.1" fill="none" strokeDasharray="2 2.5">
          <path d="M12 40 L24 18 L44 8 M76 8 L96 18 L108 40" />
          {[
            [12, 40, 3.4],
            [24, 18, 4],
            [44, 8, 3.2],
            [76, 8, 3.2],
            [96, 18, 4],
            [108, 40, 3.4],
          ].map(([x, y, r], i) => (
            <g key={i} strokeDasharray="0">
              <circle cx={x} cy={y} r={r * 1.8} fill="#fde68a" opacity="0.35" stroke="none" />
              <Sparkle x={x} y={y} r={r} fill={url(uid, "lgold")} animate={animate} delay={i * 0.4} />
            </g>
          ))}
        </g>
      )}

      {owlet ? (
        <>
          <path d="M33 44 L30 28 L46 37 Z" style={v("3")} />
          <path d="M87 44 L90 28 L74 37 Z" style={v("3")} />
        </>
      ) : stage >= 2 ? (
        <>
          <path d="M30 40 L20 8 L46 31 Z" style={v("3")} />
          <path d="M90 40 L100 8 L74 31 Z" style={v("3")} />
          {stage === 3 && (
            <>
              <path d="M20 8 L24 16 L27 14 Z" fill={url(uid, "lgold")} />
              <path d="M100 8 L96 16 L93 14 Z" fill={url(uid, "lgold")} />
            </>
          )}
        </>
      ) : (
        <>
          <path d="M30 40 L26 18 L46 32 Z" style={v("3")} />
          <path d="M90 40 L94 18 L74 32 Z" style={v("3")} />
        </>
      )}

      <ellipse cx="60" cy={owlet ? 70 : 68} rx={owlet ? 35 : 36} ry={owlet ? 36 : 38} fill={url(uid, "body")} />
      {owlet && <path d="M56 35 q1 -9 9 -8 q-6 3 -4 9 Z" style={v("3")} />}

      {stage === 3 ? (
        <>
          <path d="M28 62 C14 68 10 86 18 98 C22 90 28 84 32 82 Z" style={v("2")} />
          <path d="M92 62 C106 68 110 86 102 98 C98 90 92 84 88 82 Z" style={v("2")} />
          <path d="M18 98 L16 92 L22 94 Z M102 98 L104 92 L98 94 Z" fill={url(uid, "lgold")} />
        </>
      ) : (
        <>
          <ellipse cx="26" cy="76" rx={owlet ? 8 : 9} ry={owlet ? 15 : 18} style={v("2")} transform="rotate(14 26 76)" />
          <ellipse cx="94" cy="76" rx={owlet ? 8 : 9} ry={owlet ? 15 : 18} style={v("2")} transform="rotate(-14 94 76)" />
        </>
      )}

      <ellipse cx="60" cy={owlet ? 86 : 84} rx={owlet ? 20 : 22} ry={owlet ? 18 : 20} fill={url(uid, "belly")} opacity="0.9" />
      <path d="M50 80 q5 4 10 0 q5 4 10 0" style={{ stroke: "var(--lumi-1)" }} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M50 88 q5 4 10 0 q5 4 10 0" style={{ stroke: "var(--lumi-1)" }} strokeWidth="1.6" fill="none" strokeLinecap="round" />

      {stage === 2 && (
        <g transform="rotate(-24 98 88)">
          <rect x="88" y="82" width="20" height="10" rx="5" fill="#fef3c7" stroke="#d97706" strokeWidth="1" />
          <ellipse cx="88" cy="87" rx="2.4" ry="5" fill="#fde68a" stroke="#d97706" strokeWidth="1" />
          <path d="M96 82 L96 92" stroke="#dc2626" strokeWidth="2" />
        </g>
      )}

      {mood === "joy" ? (
        <g stroke="#1e1b4b" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <path d={`M37 ${eyeY + 2} q8 -9 16 0`} />
          <path d={`M67 ${eyeY + 2} q8 -9 16 0`} />
        </g>
      ) : (
        <g className="animate-blink" style={{ transformOrigin: `60px ${eyeY}px` }}>
          <circle cx="45" cy={eyeY} r={eyeR} fill="white" />
          <circle cx="75" cy={eyeY} r={eyeR} fill="white" />
          <circle cx={45} cy={eyeY + 1 + pupilOffset} r={owlet ? 7.5 : 6.5} fill="#1e1b4b" />
          <circle cx={75} cy={eyeY + 1 + pupilOffset} r={owlet ? 7.5 : 6.5} fill="#1e1b4b" />
          <circle cx={47.5} cy={eyeY - 2 + pupilOffset} r="2.4" fill="white" />
          <circle cx={77.5} cy={eyeY - 2 + pupilOffset} r="2.4" fill="white" />
        </g>
      )}
      <ellipse cx="34" cy={eyeY + 14} rx="5" ry="3" fill="#f472b6" opacity="0.55" />
      <ellipse cx="86" cy={eyeY + 14} rx="5" ry="3" fill="#f472b6" opacity="0.55" />
      <path d={`M55 ${eyeY + 10} L65 ${eyeY + 10} L60 ${eyeY + 18} Z`} fill="#fbbf24" />

      <path d="M50 104 l-3 6 M50 104 l0 7 M50 104 l3 6" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M70 104 l-3 6 M70 104 l0 7 M70 104 l3 6" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />

      {!owlet && !hat && (
        <g>
          <path d="M60 14 L92 26 L60 38 L28 26 Z" fill="#1e1b4b" />
          <rect x="46" y="28" width="28" height="9" rx="2" fill="#1e1b4b" />
          <path d="M88 27 L88 42" stroke={stage === 3 ? "#fde68a" : "#fbbf24"} strokeWidth="2" />
          <circle cx="88" cy="44" r={stage === 3 ? 3.6 : 3} fill={stage === 3 ? url(uid, "lgold") : "#fbbf24"} />
        </g>
      )}
    </g>
  );
}
