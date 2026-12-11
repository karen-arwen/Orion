import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { WeeklyRecap } from "@orion/types";
import { api } from "../../lib/api.js";
import { STAT_META } from "../../lib/game.js";
import { Lumi } from "./Lumi.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Resumo semanal da Lumi
   Últimos 7 dias: XP (vs semana anterior), dias ativos, missões,
   barrinhas de XP por dia, atributo forte e esquecido, e o recado da
   Lumi com o que melhorar. No domingo à noite ela manda push pra cá.
═══════════════════════════════════════════════════════════════════ */

const WEEKDAY = ["D", "S", "T", "Q", "Q", "S", "S"];

function dayLetter(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return WEEKDAY[new Date(y!, m! - 1, d!).getDay()]!;
}

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y!, m! - 1, d! + delta);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

export function WeeklyCard(): JSX.Element | null {
  const { data, isLoading, error } = useQuery<WeeklyRecap>({
    queryKey: ["quest", "weekly"],
    queryFn: () => api.quest.weekly(),
    staleTime: 5 * 60_000,
  });
  const reduce = useReducedMotion();

  return (
    <section id="semana" style={{ marginTop: 36, scrollMarginTop: 20 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "0 4px 14px" }}>
        <h2 className="nx-display" style={{ fontSize: 32, margin: 0 }}>A semana</h2>
        <span className="nx-eyebrow">últimos 7 dias</span>
      </div>

      {isLoading && <div className="nx-card" style={{ height: 180, opacity: 0.5 }} aria-busy="true" />}
      {error && !data && (
        <div className="nx-card" style={{ padding: 18 }}>
          <p className="nx-muted" style={{ fontSize: 13, margin: 0 }}>A Lumi não conseguiu montar o resumo agora. Tente de novo daqui a pouco.</p>
        </div>
      )}
      {data && <Body recap={data} reduce={!!reduce} />}
    </section>
  );
}

function Body({ recap, reduce }: { recap: WeeklyRecap; reduce: boolean }): JSX.Element {
  const s = recap.stats;
  const max = Math.max(1, ...s.daily);
  const diff = s.xp - s.xpPrev;
  const Trend = diff >= 0 ? TrendingUp : TrendingDown;

  return (
    <div className="nx-card nx-frame" style={{ padding: 18 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 10 }}>
        <Tile label="XP" value={s.xp.toLocaleString("pt-BR")}>
          {s.xpPrev > 0 || s.xp > 0 ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 11, color: diff >= 0 ? "rgb(var(--nx-gold))" : "#C8685C" }}>
              <Trend size={12} /> {diff >= 0 ? "+" : ""}{diff.toLocaleString("pt-BR")}
            </span>
          ) : null}
        </Tile>
        <Tile label="Dias" value={`${s.activeDays}/7`} />
        <Tile label="Missões" value={String(s.quests)} />
      </div>

      <div role="img" aria-label={`XP por dia: ${s.daily.join(", ")}`} style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8, alignItems: "end", height: 92, margin: "18px 2px 0" }}>
        {s.daily.map((xp, i) => {
          const iso = shiftDay(s.to, i - (s.daily.length - 1));
          const h = xp > 0 ? Math.max(8, Math.round((xp / max) * 70)) : 3;
          const today = i === s.daily.length - 1;
          return (
            <div key={iso} style={{ display: "grid", justifyItems: "center", gap: 6 }}>
              <motion.div
                title={`${xp} XP`}
                initial={reduce ? false : { height: 3 }}
                animate={{ height: h }}
                transition={{ delay: i * 0.05, type: "spring", stiffness: 180, damping: 20 }}
                style={{
                  width: "100%", maxWidth: 26, borderRadius: 6,
                  background: xp > 0
                    ? "linear-gradient(180deg, rgb(var(--nx-gold)), rgb(var(--nx-gold) / 0.45))"
                    : "rgb(var(--nx-gold) / 0.15)",
                  boxShadow: today && xp > 0 ? "0 0 14px rgb(var(--nx-gold) / 0.45)" : undefined,
                }}
              />
              <span className="nx-muted" style={{ fontSize: 10, fontWeight: today ? 700 : 500 }}>{dayLetter(iso)}</span>
            </div>
          );
        })}
      </div>

      {(s.topStat || s.weakStat || s.achievements.length > 0) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 14 }}>
          {s.topStat && <span className="nx-chip">Forte: {STAT_META[s.topStat].label}</span>}
          {s.weakStat && <span className="nx-chip" style={{ opacity: 0.8 }}>Esquecido: {STAT_META[s.weakStat].label}</span>}
          {s.achievements.map((a) => <span key={a} className="nx-chip">✦ {a}</span>)}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 12, alignItems: "start", marginTop: 16, paddingTop: 14, borderTop: "1px solid rgb(var(--nx-gold) / 0.15)" }}>
        <Lumi rank="C" size={44} mood={s.xp > s.xpPrev ? "happy" : "idle"} />
        <div>
          <div className="nx-eyebrow">Recado da Lumi</div>
          <p style={{ fontSize: 14, lineHeight: 1.55, margin: "4px 0 0", whiteSpace: "pre-line" }}>{recap.text}</p>
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, children }: { label: string; value: string; children?: React.ReactNode }): JSX.Element {
  return (
    <div style={{ padding: "10px 12px", borderRadius: 12, background: "rgb(var(--nx-gold) / 0.06)", border: "1px solid rgb(var(--nx-gold) / 0.14)" }}>
      <div className="nx-eyebrow" style={{ fontSize: 10 }}>{label}</div>
      <div className="nx-serif" style={{ fontSize: 26, lineHeight: 1.1, marginTop: 2 }}>{value}</div>
      {children}
    </div>
  );
}
