import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { HunterRank } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   LUMI — companheira do NEXUS.
   Orbe dourado que ganha um anel a cada rank (E = 0 … SSS = 7).
   O próximo anel aparece tracejado e quase transparente, como promessa.
═══════════════════════════════════════════════════════════════════ */

const RANK_ORDER: HunterRank[] = ["E", "D", "C", "B", "A", "S", "SS", "SSS"];

/** inclinação e velocidade de cada anel (o 1º é o mais próximo do orbe) */
const RINGS = [
  { tilt: -18, dur: 9 },
  { tilt: 32, dur: 13 },
  { tilt: -58, dur: 17 },
  { tilt: 64, dur: 11 },
  { tilt: 6, dur: 21 },
  { tilt: -36, dur: 15 },
  { tilt: 82, dur: 25 },
];

export type LumiMood = "idle" | "happy" | "celebrate";

interface LumiProps {
  rank?: HunterRank;
  size?: number;
  mood?: LumiMood;
  /** mostra os olhinhos (deixa ela mais "companheira") */
  face?: boolean;
  className?: string;
  style?: CSSProperties;
}

const c = (v: string, a = 1): string => `rgb(var(${v}) / ${a})`;

export function Lumi({ rank = "E", size = 140, mood: moodProp = "idle", face = true, className, style }: LumiProps): JSX.Element {
  const uid = useId().replace(/:/g, "");
  // Toque na Lumi: ela pula e solta faíscas por um instante.
  const [poked, setPoked] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const poke = (): void => {
    setPoked((n) => n + 1);
    navigator.vibrate?.(10);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPoked(0), 1300);
  };
  const mood: LumiMood = poked ? "celebrate" : moodProp;
  const rings = Math.max(0, RANK_ORDER.indexOf(rank));
  const V = 200; // viewBox
  const C = V / 2;
  const R = 26; // raio do orbe

  return (
    <motion.div
      className={className}
      style={{ width: size, height: size, position: "relative", ...style }}
      key={poked ? `poke-${poked}` : "lumi"}
      onPointerDown={poke}
      whileHover={{ scale: 1.04 }}
      animate={mood === "celebrate" ? { scale: [1, 1.12, 0.98, 1.04, 1], y: poked ? [0, -size * 0.12, 0, -size * 0.04, 0] : 0 } : { scale: 1 }}
      transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      role="img"
      aria-label={`Lumi, rank ${rank}`}
    >
      <svg viewBox={`0 0 ${V} ${V}`} width={size} height={size} style={{ overflow: "visible", animation: "nx-float 6s ease-in-out infinite" }}>
        <defs>
          <radialGradient id={`core-${uid}`} cx="38%" cy="32%" r="75%">
            <stop offset="0%" style={{ stopColor: "#FFF8E8" }} />
            <stop offset="22%" style={{ stopColor: c("--nx-gold-hi") }} />
            <stop offset="62%" style={{ stopColor: c("--nx-gold") }} />
            <stop offset="100%" style={{ stopColor: c("--nx-gold-lo") }} />
          </radialGradient>
          <radialGradient id={`halo-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" style={{ stopColor: c("--nx-gold", 0.55) }} />
            <stop offset="45%" style={{ stopColor: c("--nx-gold", 0.16) }} />
            <stop offset="100%" style={{ stopColor: c("--nx-gold", 0) }} />
          </radialGradient>
          <filter id={`soft-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="1.2" />
          </filter>
        </defs>

        {/* halo que respira */}
        <circle
          cx={C} cy={C} r={R * 3}
          fill={`url(#halo-${uid})`}
          style={{ transformOrigin: "50% 50%", transformBox: "view-box", animation: "nx-breathe 4.8s ease-in-out infinite" }}
        />

        {/* anéis conquistados + o próximo, fantasma */}
        <g style={{ transformOrigin: "50% 50%", transformBox: "view-box", animation: "nx-spin 140s linear infinite" }}>
          {RINGS.slice(0, Math.min(rings + 1, RINGS.length)).map((ring, i) => {
            const ghost = i === rings;
            const rx = R * (1.55 + i * 0.27);
            const ry = rx * 0.3;
            const path = `M ${C - rx} ${C} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
            return (
              <g key={i} transform={`rotate(${ring.tilt} ${C} ${C})`}>
                <motion.path
                  d={path}
                  fill="none"
                  stroke={c(ghost ? "--nx-gold" : "--nx-gold-hi", ghost ? 0.16 : 0.75 - i * 0.06)}
                  strokeWidth={ghost ? 0.6 : 0.9}
                  strokeDasharray={ghost ? "2 4" : undefined}
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 1.6, delay: 0.2 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                />
                {!ghost && (
                  <circle r={1.9} fill={c("--nx-gold-hi")} filter={`url(#soft-${uid})`}>
                    <animateMotion dur={`${ring.dur}s`} repeatCount="indefinite" path={path} />
                  </circle>
                )}
              </g>
            );
          })}
        </g>

        {/* orbe */}
        <g style={{ transformOrigin: "50% 50%", transformBox: "view-box", animation: "nx-breathe 4.8s ease-in-out infinite" }}>
          <circle cx={C} cy={C} r={R} fill={`url(#core-${uid})`} />
          {/* brilho especular */}
          <ellipse cx={C - 8} cy={C - 10} rx={8} ry={5} fill="#FFFDF5" opacity={0.55} transform={`rotate(-30 ${C - 8} ${C - 10})`} />
          {/* aro interno */}
          <circle cx={C} cy={C} r={R - 0.6} fill="none" stroke={c("--nx-gold-lo", 0.6)} strokeWidth={0.8} />
          {face && (
            <g fill={c("--nx-bg", 0.72)}>
              <ellipse cx={C - 7} cy={C + 2} rx={2.2} ry={mood === "idle" ? 3.4 : 2.6} style={{ transformOrigin: `${C - 7}px ${C + 2}px`, animation: "nx-blink 5.5s infinite" }} />
              <ellipse cx={C + 7} cy={C + 2} rx={2.2} ry={mood === "idle" ? 3.4 : 2.6} style={{ transformOrigin: `${C + 7}px ${C + 2}px`, animation: "nx-blink 5.5s infinite" }} />
              {mood !== "idle" && (
                <path d={`M ${C - 5} ${C + 9} Q ${C} ${C + 13} ${C + 5} ${C + 9}`} stroke={c("--nx-bg", 0.6)} strokeWidth={1.4} fill="none" strokeLinecap="round" />
              )}
            </g>
          )}
        </g>
      </svg>

      {/* faíscas na comemoração */}
      <AnimatePresence>
        {mood === "celebrate" && (
          <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {Array.from({ length: 12 }).map((_, i) => {
              const a = (i / 12) * Math.PI * 2;
              const d = size * 0.55;
              return (
                <motion.span
                  key={i}
                  initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                  animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d, opacity: [0, 1, 0], scale: [0.4, 1, 0.6] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.4, delay: 0.1 + (i % 3) * 0.08, ease: "easeOut" }}
                  style={{
                    position: "absolute", left: "50%", top: "50%", width: 5, height: 5, marginLeft: -2.5, marginTop: -2.5,
                    borderRadius: 99, background: c("--nx-gold-hi"), boxShadow: `0 0 10px ${c("--nx-gold")}`,
                  }}
                />
              );
            })}
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** Balão de fala da Lumi. */
export function LumiSays({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="nx-card"
      style={{ padding: "12px 16px", borderRadius: 16, fontSize: 14, lineHeight: 1.5, color: c("--nx-text", 0.9) }}
    >
      <span className="nx-eyebrow" style={{ display: "block", marginBottom: 4, fontSize: 9.5 }}>Lumi</span>
      {children}
    </motion.div>
  );
}
