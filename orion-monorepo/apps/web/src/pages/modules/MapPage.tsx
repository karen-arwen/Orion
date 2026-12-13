import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Lock } from "lucide-react";
import type { GameProfile, StatKey } from "@orion/types";
import { useQuestBoard } from "../../hooks/modules/useQuest.js";
import { api } from "../../lib/api.js";
import { STAT_META, STAT_ORDER } from "../../lib/game.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Mapa da vida
   Um continente em espresso e ouro. Seis regiões (uma por atributo),
   cinco territórios cada, do centro para a costa. Território começa
   em sépia, hachurado; quando o atributo alcança o limiar, ele é
   conquistado e ganha a cor da região. No centro, a Cidadela do rank.
   Torres marcam chefes semanais vencidos; estandartes, chefes reais.
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;
const TERRITORY_AT = [11, 15, 25, 40, 60] as const;

const REGION: Record<StatKey, { name: string; color: string; lands: [string, string, string, string, string] }> = {
  forca: { name: "Marca de Ferro", color: "#B5553C", lands: ["Vale do Suor", "Pedreira de Basalto", "Forja Submersa", "Picos de Ferro", "Trono de Granito"] },
  foco: { name: "Planalto do Silêncio", color: "#4F7C8A", lands: ["Bosque Quieto", "Biblioteca Sem Ruído", "Torre do Relógio", "Corredor dos Espelhos", "Olho da Tempestade"] },
  vontade: { name: "Terras do Juramento", color: "#C9A14A", lands: ["Pátio das Velas", "Ponte de Corda", "Mosteiro da Chuva", "Muralha da Promessa", "Cume Inabalável"] },
  intelecto: { name: "Arquipélago das Letras", color: "#7A62A8", lands: ["Jardim de Enigmas", "Arquivo Lacrado", "Observatório de Cobre", "Grande Escritório", "Cidade das Mil Páginas"] },
  vitalidade: { name: "Vales da Fonte", color: "#5E8C5A", lands: ["Fonte Termal", "Bosque de Musgo", "Estufa da Meia-Luz", "Lago Sereno", "Árvore-Mãe"] },
  carisma: { name: "Costa das Vozes", color: "#B4697F", lands: ["Praça do Mercado", "Taverna do Fogo Baixo", "Salão das Cartas", "Ponte das Vozes", "Corte dos Laços"] },
};

// ── Geometria ────────────────────────────────────────────────────

const S = 1000;
const CX = 500;
const CY = 520;
const R0 = 92; // cidadela
const RING = 66; // espessura de cada faixa de território
const RMAX = R0 + RING * 5;

function noise(a: number, b: number): number {
  let h = Math.imul(a * 374761393 + b * 668265263, 1274126177) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5;
}

const polar = (ang: number, r: number): [number, number] => [CX + Math.cos(ang) * r, CY + Math.sin(ang) * r];
const sector = (i: number): number => -Math.PI / 2 + (i / 6) * Math.PI * 2 - Math.PI / 6;

/** Fronteira radial entre regiões (compartilhada pelos dois vizinhos). */
function radial(i: number, r1: number, r2: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const steps = 6;
  for (let k = 0; k <= steps; k++) {
    const r = r1 + ((r2 - r1) * k) / steps;
    const jitter = k === 0 || k === steps ? 0 : noise(i % 6, Math.round(r)) * 0.09;
    pts.push(polar(sector(i) + jitter, r));
  }
  return pts;
}

/** Arco entre dois setores num raio; a costa (último anel) é mais irregular. */
function arc(i: number, r: number, ring: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const steps = 14;
  const a0 = sector(i);
  const a1 = sector(i + 1);
  for (let k = 0; k <= steps; k++) {
    const a = a0 + ((a1 - a0) * k) / steps;
    const edge = k === 0 || k === steps;
    const amp = ring === 5 ? 26 : ring === 0 ? 0 : 9;
    const g = Math.round(((i * steps + k) % (6 * steps)));
    pts.push(polar(a, r + (edge ? 0 : noise(ring + 11, g) * amp)));
  }
  return pts;
}

function territoryPath(i: number, ring: number): string {
  const rIn = R0 + RING * ring;
  const rOut = rIn + RING;
  const inner = arc(i, rIn, ring);
  const outer = arc(i, rOut, ring + 1).reverse();
  const left = radial(i, rIn, rOut);
  const right = radial(i + 1, rIn, rOut).reverse();
  const pts = [...inner, ...right.slice(1), ...outer.slice(1), ...left.reverse().slice(1)];
  return smooth(pts);
}

/** Curva suave passando pelos pontos (Catmull-Rom → Bézier). */
function smooth(pts: Array<[number, number]>): string {
  let d = `M ${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`;
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[Math.max(0, k - 1)]!;
    const p1 = pts[k]!;
    const p2 = pts[k + 1]!;
    const p3 = pts[Math.min(pts.length - 1, k + 2)]!;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0]!.toFixed(1)} ${c1[1]!.toFixed(1)}, ${c2[0]!.toFixed(1)} ${c2[1]!.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d} Z`;
}

function centroid(i: number, ring: number): [number, number] {
  return polar((sector(i) + sector(i + 1)) / 2, R0 + RING * ring + RING / 2);
}

// ── Página ───────────────────────────────────────────────────────

interface Sel { stat: StatKey; ring: number }

export function MapPage(): JSX.Element {
  const { data } = useQuestBoard();
  const bosses = useQuery({ queryKey: ["quest", "bosses"], queryFn: () => api.quest.bosses(), staleTime: 60_000 });
  const [sel, setSel] = useState<Sel | null>(null);
  const profile = data?.profile;
  const lifeBosses = bosses.data?.filter((b) => b.status === "defeated").length ?? 0;
  const conquered = profile ? STAT_ORDER.reduce((s, k) => s + TERRITORY_AT.filter((t) => profile.stats[k] >= t).length, 0) : 0;

  return (
    <div className="nx-root">
      <div style={{ maxWidth: 920, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 14px calc(120px + var(--nx-safe-bottom))" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <Link to="/m/quest" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
          <span className="nx-eyebrow" style={{ letterSpacing: "0.4em" }}>Mapa da vida</span>
          <span style={{ width: 44 }} />
        </header>
        <div style={{ textAlign: "center", margin: "8px 0 10px" }}>
          <h1 className="nx-display" style={{ fontSize: "clamp(38px, 9vw, 56px)", margin: 0 }}>Terras Conquistadas</h1>
          <p className="nx-muted" style={{ margin: "4px 0 0", fontSize: 14 }}>
            <span className="nx-gold-text" style={{ fontWeight: 700 }}>{conquered}</span> de 30 territórios · cada atributo abre caminho na sua região
          </p>
        </div>

        {profile ? (
          <WorldMap profile={profile} towers={data?.dungeon?.defeatedCount ?? 0} banners={lifeBosses} sel={sel} onSelect={setSel} />
        ) : (
          <div className="nx-card" style={{ aspectRatio: "1", opacity: 0.4 }} />
        )}

        <AnimatePresence>
          {sel && profile && <TerritoryInfo key={`${sel.stat}${sel.ring}`} sel={sel} profile={profile} />}
        </AnimatePresence>

        {profile && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, marginTop: 16 }}>
            {STAT_ORDER.map((k) => {
              const n = TERRITORY_AT.filter((t) => profile.stats[k] >= t).length;
              const I = STAT_META[k].icon;
              return (
                <div key={k} className="nx-card" style={{ padding: "10px 12px", display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: REGION[k].color, boxShadow: `0 0 10px ${REGION[k].color}` }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="nx-serif" style={{ fontSize: 15, lineHeight: 1.1 }}>{REGION[k].name}</div>
                    <div className="nx-faint" style={{ fontSize: 11 }}><I size={10} /> {STAT_META[k].label} {profile.stats[k]}</div>
                  </div>
                  <span className="nx-serif" style={{ fontSize: 18 }}>{n}/5</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function WorldMap({ profile, towers, banners, sel, onSelect }: { profile: GameProfile; towers: number; banners: number; sel: Sel | null; onSelect: (s: Sel) => void }): JSX.Element {
  const paths = useMemo(() => STAT_ORDER.map((_, i) => [0, 1, 2, 3, 4].map((ring) => territoryPath(i, ring))), []);
  const coast = useMemo(() => smooth(STAT_ORDER.flatMap((_, i) => arc(i, RMAX, 5).slice(0, -1))), []);

  // marcos: torres (chefes semanais) e estandartes (chefes reais) em territórios conquistados
  const conqueredSpots: Array<[number, number]> = [];
  STAT_ORDER.forEach((k, i) => TERRITORY_AT.forEach((t, ring) => { if (profile.stats[k] >= t) conqueredSpots.push(centroid(i, ring)); }));

  return (
    <div className="nx-frame" style={{ padding: 0, overflow: "hidden", borderRadius: 18, background: "rgb(var(--nx-bg-2))" }}>
      <svg viewBox={`0 0 ${S} ${S + 40}`} style={{ width: "100%", display: "block", touchAction: "manipulation" }} role="img" aria-label="Mapa da vida">
        <defs>
          <pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="9" stroke="rgb(var(--nx-gold) / 0.13)" strokeWidth="1.4" />
          </pattern>
          <pattern id="waves" width="60" height="24" patternUnits="userSpaceOnUse">
            <path d="M0 12 q15 -7 30 0 t30 0" fill="none" stroke="rgb(var(--nx-gold) / 0.07)" strokeWidth="1.2" />
          </pattern>
          <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
            <stop offset="60%" stopColor="rgb(0 0 0 / 0)" />
            <stop offset="100%" stopColor="rgb(0 0 0 / 0.55)" />
          </radialGradient>
          <radialGradient id="citadel" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="rgb(var(--nx-gold-hi))" />
            <stop offset="100%" stopColor="rgb(var(--nx-gold-lo))" />
          </radialGradient>
          <filter id="ink"><feTurbulence baseFrequency="0.9" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="2.2" /></filter>
        </defs>

        {/* mar */}
        <rect width={S} height={S + 40} fill="url(#waves)" />
        {/* sombra e costa */}
        <path d={coast} fill="rgb(0 0 0 / 0.35)" transform="translate(6 10)" />
        <path d={coast} fill="rgb(var(--nx-surface))" stroke="rgb(var(--nx-gold) / 0.55)" strokeWidth="2" filter="url(#ink)" />
        <path d={coast} fill="none" stroke="rgb(var(--nx-gold) / 0.18)" strokeWidth="1" transform={`translate(${CX} ${CY}) scale(1.035) translate(${-CX} ${-CY})`} strokeDasharray="3 6" />

        {STAT_ORDER.map((k, i) => (
          <g key={k}>
            {paths[i]!.map((d, ring) => {
              const won = profile.stats[k] >= TERRITORY_AT[ring]!;
              const isSel = sel?.stat === k && sel.ring === ring;
              return (
                <g key={ring} onClick={() => onSelect({ stat: k, ring })} style={{ cursor: "pointer" }}>
                  <motion.path
                    d={d}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.9, delay: 0.1 + ring * 0.08 + i * 0.03, ease: EASE }}
                    fill={won ? REGION[k].color : "url(#hatch)"}
                    fillOpacity={won ? 0.5 + ring * 0.07 : 1}
                    stroke={isSel ? "rgb(var(--nx-gold-hi))" : `rgb(var(--nx-gold) / ${won ? 0.55 : 0.22})`}
                    strokeWidth={isSel ? 3 : 1.1}
                    strokeDasharray={won ? undefined : "5 4"}
                  />
                  {won && <path d={d} fill="none" stroke="rgb(255 240 210 / 0.12)" strokeWidth="6" />}
                </g>
              );
            })}
          </g>
        ))}

        {/* nomes dos territórios */}
        {STAT_ORDER.map((k, i) =>
          REGION[k].lands.map((land, ring) => {
            const [x, y] = centroid(i, ring);
            const won = profile.stats[k] >= TERRITORY_AT[ring]!;
            return (
              <text key={land} x={x} y={y} textAnchor="middle" dominantBaseline="middle" pointerEvents="none"
                style={{ fontFamily: "var(--nx-serif)", fontStyle: "italic", fontSize: ring < 2 ? 15 : 17, fill: won ? "#FFF3DA" : "rgb(var(--nx-muted) / 0.75)", letterSpacing: "0.02em" }}>
                {wrap(land).map((line, li, arr) => (
                  <tspan key={li} x={x} dy={li === 0 ? -(arr.length - 1) * 9 : 18}>{line}</tspan>
                ))}
              </text>
            );
          }),
        )}

        {/* nomes das regiões na costa */}
        {STAT_ORDER.map((k, i) => {
          const a = (sector(i) + sector(i + 1)) / 2;
          const [px, py] = polar(a, RMAX + 40);
          const x = Math.min(S - 120, Math.max(120, px));
          const words = REGION[k].name.toUpperCase().split(" ");
          const lines = words.length > 2 ? [words.slice(0, 2).join(" "), words.slice(2).join(" ")] : [words.join(" ")];
          return (
            <text key={k} x={x} y={py} textAnchor="middle" dominantBaseline="middle"
              style={{ fontFamily: "var(--nx-sans)", fontWeight: 700, fontSize: 15, letterSpacing: "0.22em", fill: REGION[k].color }}>
              {lines.map((l, li) => <tspan key={li} x={x} dy={li === 0 ? -(lines.length - 1) * 9 : 19}>{l}</tspan>)}
            </text>
          );
        })}

        {/* marcos */}
        {conqueredSpots.slice(0, towers).map(([x, y], n) => (
          <g key={`t${n}`} transform={`translate(${x + 26} ${y - 22})`} pointerEvents="none">
            <path d="M-6 10 V-6 h3 v-4 h3 v4 h3 v-4 h3 v4 h0 V10 Z" fill="rgb(var(--nx-gold-hi))" stroke="rgb(var(--nx-bg))" strokeWidth="1" />
          </g>
        ))}
        {conqueredSpots.slice(towers, towers + banners).map(([x, y], n) => (
          <g key={`b${n}`} transform={`translate(${x - 28} ${y - 20})`} pointerEvents="none">
            <line x1="0" y1="-10" x2="0" y2="12" stroke="rgb(var(--nx-gold-hi))" strokeWidth="1.6" />
            <path d="M0 -10 h12 l-4 5 l4 5 h-12 Z" fill="#B5553C" stroke="rgb(var(--nx-gold-hi))" strokeWidth="0.8" />
          </g>
        ))}

        {/* cidadela */}
        <circle cx={CX} cy={CY} r={R0} fill="rgb(var(--nx-bg))" stroke="rgb(var(--nx-gold) / 0.7)" strokeWidth="2" />
        <circle cx={CX} cy={CY} r={R0 - 10} fill="none" stroke="rgb(var(--nx-gold) / 0.25)" strokeDasharray="2 5" />
        <g transform={`translate(${CX} ${CY - 6})`}>
          <path d="M-34 26 V-4 h8 v-10 h8 v10 h8 V-24 h8 l0 -6 l2 6 h8 V-4 h8 v-10 h8 v10 h8 V26 Z" fill="url(#citadel)" opacity={0.92} />
          <rect x="-6" y="10" width="12" height="16" rx="6" fill="rgb(var(--nx-bg))" />
        </g>
        <text x={CX} y={CY + 52} textAnchor="middle" style={{ fontFamily: "var(--nx-serif)", fontWeight: 700, fontSize: 24, fill: "rgb(var(--nx-gold-hi))" }}>Rank {profile.rank}</text>

        {/* rosa dos ventos */}
        <g transform={`translate(${S - 92} ${S - 60})`} opacity={0.7}>
          <circle r="34" fill="none" stroke="rgb(var(--nx-gold) / 0.4)" />
          <path d="M0 -44 L6 0 L0 44 L-6 0 Z" fill="rgb(var(--nx-gold))" />
          <path d="M-44 0 L0 6 L44 0 L0 -6 Z" fill="rgb(var(--nx-gold) / 0.5)" />
          <text y="-50" textAnchor="middle" style={{ fontFamily: "var(--nx-serif)", fontSize: 14, fill: "rgb(var(--nx-gold-hi))" }}>N</text>
        </g>
        {/* cartela */}
        <g transform="translate(36 40)">
          <rect width="250" height="58" rx="6" fill="rgb(var(--nx-bg) / 0.8)" stroke="rgb(var(--nx-gold) / 0.45)" />
          <text x="16" y="25" style={{ fontFamily: "var(--nx-serif)", fontSize: 21, fill: "rgb(var(--nx-gold-hi))" }}>Nível {profile.level}</text>
          <text x="16" y="45" style={{ fontFamily: "var(--nx-sans)", fontSize: 11, letterSpacing: "0.2em", fill: "rgb(var(--nx-muted))" }}>{profile.title.toUpperCase()}</text>
        </g>
        <rect width={S} height={S + 40} fill="url(#vignette)" pointerEvents="none" />
      </svg>
    </div>
  );
}

function wrap(name: string): string[] {
  const words = name.split(" ");
  if (words.length <= 2) return [name];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

function TerritoryInfo({ sel, profile }: { sel: Sel; profile: GameProfile }): JSX.Element {
  const need = TERRITORY_AT[sel.ring]!;
  const have = profile.stats[sel.stat];
  const won = have >= need;
  const region = REGION[sel.stat];
  const M = STAT_META[sel.stat];
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.4, ease: EASE }}
      className="nx-card"
      style={{ marginTop: 12, padding: 16, borderColor: won ? region.color : undefined }}
    >
      <div className="nx-eyebrow" style={{ color: region.color }}>{region.name} · território {sel.ring + 1}</div>
      <div className="nx-display" style={{ fontSize: 28, margin: "2px 0 6px" }}>{region.lands[sel.ring]}</div>
      {won ? (
        <p style={{ margin: 0, fontSize: 14 }}>Conquistado com <b>{M.label} {need}</b>. Você está em {have}.</p>
      ) : (
        <>
          <p style={{ margin: "0 0 8px", fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}>
            <Lock size={13} /> Precisa de <b>{M.label} {need}</b>. Você está em {have}: faltam {Math.max(0, need - have)} ponto(s), cerca de {(need - have) * 150} XP em missões de {M.label.toLowerCase()}.
          </p>
          <div className="nx-progress"><i style={{ width: `${Math.min(100, (have / need) * 100)}%` }} /></div>
        </>
      )}
    </motion.div>
  );
}
