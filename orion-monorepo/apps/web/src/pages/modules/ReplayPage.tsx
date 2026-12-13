import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Share2 } from "lucide-react";
import type { MonthReplay } from "@orion/types";
import { api } from "../../lib/api.js";
import { STAT_META } from "../../lib/game.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Replay do mês
   O mês vira a capa de um capítulo, no estilo das capas de manhwa:
   linhas de velocidade saindo do centro, figura de costas diante de um
   portão, a Lumi brilhando no ombro, título enorme, "CAPÍTULO N" na
   vertical, carimbo de rank em tinta vermelha, e o XP de cada dia
   desenhado como o horizonte de uma cidade no pé da página.
═══════════════════════════════════════════════════════════════════ */

const W = 1080;
const H = 1350;
const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "Manrope, system-ui, sans-serif";

function shiftMonth(m: string, d: number): string {
  const [y, mm] = m.split("-").map(Number) as [number, number];
  const dt = new Date(Date.UTC(y, mm - 1 + d, 1));
  return dt.toISOString().slice(0, 7);
}

export function ReplayPage(): JSX.Element {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const thisMonth = new Date().toISOString().slice(0, 7);
  const { data, isLoading } = useQuery({ queryKey: ["quest", "replay", month], queryFn: () => api.quest.replay(month) });
  const svgRef = useRef<SVGSVGElement>(null);
  const [busy, setBusy] = useState(false);

  const exportPng = async (share: boolean): Promise<void> => {
    if (!svgRef.current || !data) return;
    setBusy(true);
    try {
      const xml = new XMLSerializer().serializeToString(svgRef.current);
      const css = getComputedStyle(document.documentElement);
      // as cores do tema vêm de variáveis CSS: troca por valores reais antes de rasterizar
      const resolved = xml.replace(/rgb\(var\((--nx-[a-z0-9-]+)\)(?:\s*\/\s*([0-9.]+))?\)/g, (_m, v: string, a?: string) =>
        `rgba(${css.getPropertyValue(v).trim().split(/\s+/).join(",")},${a ?? 1})`);
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(resolved)}`;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      canvas.getContext("2d")!.drawImage(img, 0, 0, W, H);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!blob) return;
      const file = new File([blob], `nexus-capitulo-${data.chapter}.png`, { type: "image/png" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Capítulo ${data.chapter}` }).catch(() => {});
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="nx-root">
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 16px calc(120px + var(--nx-safe-bottom))" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link to="/m/quest" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
          <span className="nx-eyebrow" style={{ letterSpacing: "0.4em" }}>Replay</span>
          <span style={{ width: 44 }} />
        </header>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, margin: "14px 0" }}>
          <button type="button" className="nx-btn" style={{ width: 40, padding: 0 }} onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
          <span className="nx-serif" style={{ fontSize: 20, minWidth: 160, textAlign: "center" }}>
            {new Date(`${month}-15`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
          </span>
          <button type="button" className="nx-btn" style={{ width: 40, padding: 0 }} disabled={month >= thisMonth} onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Próximo mês"><ChevronRight size={18} /></button>
        </div>

        {isLoading || !data ? (
          <div className="nx-card" style={{ aspectRatio: `${W} / ${H}`, opacity: 0.4 }} />
        ) : (
          <motion.div key={month} initial={{ opacity: 0, scale: 0.97, rotate: -0.6 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            style={{ borderRadius: 10, overflow: "hidden", boxShadow: "0 30px 70px -25px rgb(0 0 0 / 0.9), 0 0 0 1px rgb(var(--nx-gold) / 0.25)" }}>
            <Cover ref={svgRef} r={data} />
          </motion.div>
        )}

        {data && (
          <>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 16 }}>
              <button type="button" className="nx-btn nx-btn-gold" disabled={busy} onClick={() => void exportPng(true)}><Share2 size={15} /> Compartilhar</button>
              <button type="button" className="nx-btn" disabled={busy} onClick={() => void exportPng(false)}><Download size={15} /> Baixar PNG</button>
            </div>
            <div className="nx-card" style={{ padding: 16, marginTop: 16, display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 10, fontSize: 13.5 }}>
              <span>⚔ {data.quests} missões</span>
              <span>☀ {data.activeDays} dias ativos</span>
              <span>⛩ {data.gates} portões</span>
              <span>☠ {data.bosses} chefes</span>
              {data.bestDay && <span>✦ melhor dia: {data.bestDay.day.slice(8)}/{data.bestDay.day.slice(5, 7)} ({data.bestDay.xp} XP)</span>}
              {data.topStat && <span>▲ atributo do mês: {STAT_META[data.topStat].label}</span>}
              {data.achievements.length > 0 && <span style={{ gridColumn: "1 / -1" }}>❖ {data.achievements.join(" · ")}</span>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const Cover = ({ r, ref }: { r: MonthReplay; ref: React.Ref<SVGSVGElement> }): JSX.Element => {
  const rays = useMemo(() => Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2 + (i % 3) * 0.01;
    const w = 0.006 + ((i * 37) % 11) / 1100;
    return { a, w };
  }), []);
  const max = Math.max(1, ...r.daily);
  const cx = W / 2;
  const cy = 600;
  const [monthName, ...rest] = r.title.split(": ");
  const title = rest.join(": ") || monthName!;
  const titleLines = splitTitle(title);
  const statLabel = r.topStat ? STAT_META[r.topStat].label.toUpperCase() : "RECOMEÇO";

  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", display: "block" }} role="img" aria-label={`Capa do capítulo ${r.chapter}`}>
      <defs>
        <radialGradient id="rp-glow" cx="50%" cy="44%" r="55%">
          <stop offset="0%" stopColor="rgb(var(--nx-gold-hi))" stopOpacity="0.95" />
          <stop offset="18%" stopColor="rgb(var(--nx-gold))" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#120C0A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0C0809" />
          <stop offset="70%" stopColor="#1A120E" />
          <stop offset="100%" stopColor="#0A0607" />
        </linearGradient>
        <filter id="rp-grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 0.9  0 0 0 0 0.75  0 0 0 0.08 0" /></filter>
      </defs>

      <rect width={W} height={H} fill="url(#rp-sky)" />
      {/* linhas de velocidade */}
      <g opacity="0.55">
        {rays.map(({ a, w }, i) => (
          <path key={i} d={`M ${cx} ${cy} L ${cx + Math.cos(a - w) * 1500} ${cy + Math.sin(a - w) * 1500} L ${cx + Math.cos(a + w) * 1500} ${cy + Math.sin(a + w) * 1500} Z`}
            fill={i % 4 === 0 ? "rgb(var(--nx-gold))" : "#FFF3DC"} opacity={i % 4 === 0 ? 0.35 : 0.08} />
        ))}
      </g>
      <rect width={W} height={H} fill="url(#rp-glow)" />

      {/* portão ao fundo */}
      <g transform={`translate(${cx} ${cy + 40})`}>
        <path d="M-210 360 V-40 A210 210 0 0 1 210 -40 V360" fill="none" stroke="rgb(var(--nx-gold))" strokeWidth="10" opacity="0.9" />
        <path d="M-236 360 V-46 A236 236 0 0 1 236 -46 V360" fill="none" stroke="rgb(var(--nx-gold) / 0.35)" strokeWidth="3" strokeDasharray="22 10" />
      </g>

      {/* figura de costas, capa ao vento */}
      <g transform={`translate(${cx - 10} ${cy + 140})`}>
        <path d="M0 -150 C22 -150 32 -132 30 -110 C52 -100 64 -76 66 -40 L74 60 C110 120 150 170 200 230 L-40 250 L-30 70 L-60 -40 C-58 -76 -46 -100 -26 -110 C-30 -132 -22 -150 0 -150 Z" fill="#050304" />
        <path d="M30 -110 C52 -100 64 -76 66 -40 L74 60 C110 120 150 170 200 230" fill="none" stroke="rgb(var(--nx-gold-hi) / 0.55)" strokeWidth="3" />
        <path d="M-26 -110 C-46 -100 -58 -76 -60 -40 L-30 70" fill="none" stroke="rgb(var(--nx-gold-hi) / 0.35)" strokeWidth="2" />
      </g>
      {/* Lumi no ombro */}
      <circle cx={cx + 70} cy={cy - 60} r="46" fill="rgb(var(--nx-gold) / 0.35)" />
      <circle cx={cx + 70} cy={cy - 60} r="20" fill="#FFF6DE" />
      <ellipse cx={cx + 70} cy={cy - 60} rx="44" ry="12" fill="none" stroke="#FFF1C8" strokeWidth="2" transform={`rotate(-20 ${cx + 70} ${cy - 60})`} />

      {/* horizonte: XP de cada dia como prédios */}
      <g transform={`translate(0 ${H - 210})`}>
        {r.daily.map((v, i) => {
          const bw = W / r.daily.length;
          const h = 14 + (v / max) * 150;
          return (
            <g key={i}>
              <rect x={i * bw + 1} y={150 - h} width={bw - 2} height={h + 60} fill={v > 0 ? "#0B0708" : "#140E0C"} stroke={v === max && v > 0 ? "rgb(var(--nx-gold-hi))" : "rgb(var(--nx-gold) / 0.25)"} strokeWidth={v === max && v > 0 ? 3 : 1} />
              {v > 0 && Array.from({ length: Math.min(6, Math.floor(h / 26)) }).map((_, k) => (
                <rect key={k} x={i * bw + bw / 2 - 3} y={150 - h + 12 + k * 22} width="6" height="8" fill="rgb(var(--nx-gold) / 0.7)" />
              ))}
            </g>
          );
        })}
      </g>
      <rect x="0" y={H - 60} width={W} height="60" fill="#070405" />

      {/* título */}
      <text x="70" y="150" style={{ fontFamily: SANS, fontWeight: 800, fontSize: 30, letterSpacing: "0.5em" }} fill="rgb(var(--nx-gold-hi))">NEXUS</text>
      <text x="70" y="196" style={{ fontFamily: SANS, fontWeight: 600, fontSize: 24, letterSpacing: "0.3em" }} fill="#E8DCCB">{monthName!.toUpperCase()} · {r.month.slice(0, 4)}</text>
      {titleLines.map((line, i) => (
        <text key={i} x="64" y={300 + i * 112} style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 118, fontStyle: "italic" }}
          fill="#FFF6E6" stroke="#070405" strokeWidth="10" paintOrder="stroke">{line}</text>
      ))}
      <text x="70" y={300 + titleLines.length * 112 - 40} style={{ fontFamily: SERIF, fontSize: 34, fontStyle: "italic" }} fill="rgb(var(--nx-gold-hi))">{r.logline}</text>

      {/* capítulo na vertical */}
      <g transform={`translate(${W - 70} 120)`}>
        <rect x="-38" y="-10" width="76" height="520" fill="rgb(var(--nx-gold))" />
        <text transform="rotate(90)" x="20" y="14" style={{ fontFamily: SANS, fontWeight: 800, fontSize: 40, letterSpacing: "0.32em" }} fill="#0B0708">CAPÍTULO {r.chapter}</text>
      </g>

      {/* carimbo do rank */}
      <g transform={`translate(${W - 190} ${H - 380}) rotate(-12)`}>
        <circle r="96" fill="none" stroke="#C0392B" strokeWidth="8" />
        <circle r="82" fill="none" stroke="#C0392B" strokeWidth="2" />
        <text y="-28" textAnchor="middle" style={{ fontFamily: SANS, fontWeight: 800, fontSize: 22, letterSpacing: "0.3em" }} fill="#C0392B">RANK</text>
        <text y="44" textAnchor="middle" style={{ fontFamily: SERIF, fontWeight: 700, fontSize: r.rank.length > 1 ? 72 : 96 }} fill="#C0392B">{r.rank}</text>
      </g>

      {/* painéis de números */}
      <g transform={`translate(64 ${H - 400})`}>
        {[
          [`+${r.xp.toLocaleString("pt-BR")}`, "XP NO MÊS"],
          [`${r.levelFrom} → ${r.levelTo}`, "NÍVEL"],
          [`${r.activeDays}`, "DIAS EM CAMPO"],
        ].map(([big, small], i) => (
          <g key={small} transform={`translate(${i * 236} ${i % 2 ? 14 : 0}) skewX(-8)`}>
            <rect width="216" height="124" fill="#0B0708" stroke="rgb(var(--nx-gold))" strokeWidth="4" />
            <text x="108" y="66" textAnchor="middle" style={{ fontFamily: SERIF, fontWeight: 700, fontSize: big!.length > 7 ? 44 : 56 }} fill="#FFF6E6">{big}</text>
            <text x="108" y="102" textAnchor="middle" style={{ fontFamily: SANS, fontWeight: 700, fontSize: 17, letterSpacing: "0.2em" }} fill="rgb(var(--nx-gold-hi))">{small}</text>
          </g>
        ))}
      </g>
      <text x="70" y={H - 22} style={{ fontFamily: SANS, fontWeight: 700, fontSize: 20, letterSpacing: "0.3em" }} fill="rgb(var(--nx-gold) / 0.8)">ATRIBUTO DO MÊS · {statLabel}</text>
      <rect width={W} height={H} filter="url(#rp-grain)" opacity="0.6" />
    </svg>
  );
};

function splitTitle(t: string): string[] {
  const words = t.split(" ");
  if (t.length <= 12) return [t];
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 13 && cur) { lines.push(cur); cur = w; } else cur = `${cur} ${w}`.trim();
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}
