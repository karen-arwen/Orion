import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Lock, Pencil } from "lucide-react";
import type { ShadowSoldier } from "@orion/types";
import { api } from "../../lib/api.js";
import { STAT_META } from "../../lib/game.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Exército de sombras
   Cada hábito é uma sombra. Dormente até o 7º check-in; depois se ergue,
   ganha nome e patente, e as habilidades rendem XP de verdade.
   Visual: fundo quase preto, silhuetas com olhos de ouro, fila de marcha.
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;
const KEY = ["quest", "army"] as const;

export function ArmyPage(): JSX.Element {
  const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: () => api.quest.army() });

  return (
    <div className="nx-root" style={{ background: "radial-gradient(120% 60% at 50% 0%, rgb(var(--nx-gold) / 0.08), transparent 60%), #0B0809" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 18px calc(120px + var(--nx-safe-bottom))" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link to="/m/quest" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
          <span className="nx-eyebrow" style={{ letterSpacing: "0.4em" }}>Exército</span>
          <span style={{ width: 44 }} />
        </header>

        <section style={{ textAlign: "center", margin: "18px 0 8px" }}>
          <Formation soldiers={data?.soldiers ?? []} />
          <h1 className="nx-display" style={{ fontSize: "clamp(40px, 10vw, 60px)", margin: "8px 0 0" }}>Exército de Sombras</h1>
          {data && (
            <p className="nx-muted" style={{ margin: "4px 0 0" }}>
              <b className="nx-gold-text">{data.risen}</b> erguida(s) de {data.soldiers.length} · poder <b className="nx-gold-text">{data.power.toLocaleString("pt-BR")}</b>
            </p>
          )}
          <p className="nx-faint" style={{ fontSize: 12.5, maxWidth: 440, margin: "10px auto 0" }}>
            Cada hábito é uma sombra. No 7º check-in ela se ergue. Com prática ela sobe de patente, e a partir de Cavaleiro(a) o ritual rende mais XP.
          </p>
        </section>

        {isLoading && <div className="nx-card" style={{ height: 120, opacity: 0.4, marginTop: 20 }} />}
        {data && data.soldiers.length === 0 && (
          <div className="nx-card" style={{ padding: 22, textAlign: "center", marginTop: 20 }}>
            <p className="nx-serif" style={{ fontSize: 21, margin: "0 0 6px" }}>Nenhuma sombra ainda.</p>
            <p className="nx-muted" style={{ fontSize: 13.5, margin: "0 0 14px" }}>Crie um hábito: ele vira o primeiro soldado.</p>
            <Link to="/m/habits" className="nx-btn nx-btn-gold">Criar hábito</Link>
          </div>
        )}
        <div style={{ display: "grid", gap: 12, marginTop: 22 }}>
          {data?.soldiers.map((s, i) => <SoldierCard key={s.habitId} s={s} index={i} />)}
        </div>
      </div>
    </div>
  );
}

/** Fileira de silhuetas: as erguidas com olhos acesos, as dormentes apagadas. */
function Formation({ soldiers }: { soldiers: ShadowSoldier[] }): JSX.Element {
  const shown = soldiers.slice(0, 9);
  const slots = Math.max(5, shown.length);
  return (
    <svg viewBox={`0 0 ${slots * 60} 120`} style={{ width: "min(100%, 520px)", height: "auto", display: "block", margin: "0 auto" }} aria-hidden>
      <ellipse cx={slots * 30} cy={110} rx={slots * 30} ry={8} fill="rgb(var(--nx-gold) / 0.08)" />
      {Array.from({ length: slots }).map((_, i) => {
        const s = shown[i];
        const risen = s && s.grade !== "dormente";
        const center = (slots - 1) / 2;
        const scale = 1 - Math.abs(i - center) * 0.06;
        return (
          <motion.g key={i} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.8, delay: 0.1 + Math.abs(i - center) * 0.08, ease: EASE }}>
            <g transform={`translate(${i * 60 + 30} 108) scale(${scale}) translate(-30 -100)`}>
              <path d="M30 6 C38 6 42 13 41 21 C49 24 54 33 55 47 L58 98 L2 98 L5 47 C6 33 11 24 19 21 C18 13 22 6 30 6 Z"
                fill={risen ? "#060406" : "rgb(var(--nx-gold) / 0.05)"} stroke={`rgb(var(--nx-gold) / ${risen ? 0.4 : 0.15})`} strokeWidth="0.8"
                strokeDasharray={s ? undefined : "3 3"} />
              {risen && (
                <>
                  <ellipse cx="25.5" cy="17" rx="2.4" ry="1.1" fill="rgb(var(--nx-gold-hi))" />
                  <ellipse cx="34.5" cy="17" rx="2.4" ry="1.1" fill="rgb(var(--nx-gold-hi))" />
                </>
              )}
            </g>
          </motion.g>
        );
      })}
    </svg>
  );
}

function SoldierCard({ s, index }: { s: ShadowSoldier; index: number }): JSX.Element {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(s.name);
  const rename = useMutation({
    mutationFn: (n: string) => api.quest.renameShadow(s.habitId, n),
    onSuccess: () => { setEditing(false); void qc.invalidateQueries({ queryKey: KEY }); },
  });
  const M = STAT_META[s.stat];
  const risen = s.grade !== "dormente";
  const pct = s.nextAt ? Math.min(100, (s.logs / s.nextAt) * 100) : 100;

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: Math.min(index, 8) * 0.05, ease: EASE }}
      className="nx-card"
      style={{ padding: 16, background: risen ? "linear-gradient(160deg, rgb(20 14 16 / 0.95), rgb(var(--nx-surface) / 0.7))" : undefined, opacity: risen ? 1 : 0.78 }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 14, alignItems: "center" }}>
        <div aria-hidden style={{
          width: 52, height: 52, borderRadius: 14, display: "grid", placeItems: "center", fontSize: 22,
          background: risen ? "#060406" : "rgb(var(--nx-raised) / 0.5)", border: `1px solid rgb(var(--nx-gold) / ${risen ? 0.5 : 0.15})`,
          color: risen ? "rgb(var(--nx-gold-hi))" : "rgb(var(--nx-faint))", boxShadow: risen ? "0 0 22px -6px rgb(var(--nx-gold) / 0.6)" : undefined,
        }}>{s.sigil}</div>
        <div style={{ minWidth: 0 }}>
          {editing ? (
            <form onSubmit={(e) => { e.preventDefault(); rename.mutate(name); }} style={{ display: "flex", gap: 6 }}>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={24} aria-label="Nome da sombra"
                style={{ flex: 1, minWidth: 0, background: "rgb(var(--nx-bg) / 0.5)", border: "1px solid rgb(var(--nx-gold) / 0.3)", borderRadius: 10, padding: "6px 10px", color: "inherit", font: "inherit" }} />
              <button type="submit" className="nx-btn" style={{ width: 40, padding: 0 }} aria-label="Salvar"><Check size={15} /></button>
            </form>
          ) : (
            <button type="button" onClick={() => setEditing(true)} disabled={!risen}
              style={{ display: "flex", alignItems: "baseline", gap: 8, background: "none", border: 0, padding: 0, color: "inherit", cursor: risen ? "pointer" : "default", textAlign: "left", maxWidth: "100%" }}>
              <span className="nx-display" style={{ fontSize: 24, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{risen ? s.name : "Sombra dormente"}</span>
              {risen && <Pencil size={11} style={{ opacity: 0.45, flexShrink: 0 }} />}
            </button>
          )}
          <div className="nx-serif" style={{ fontStyle: "italic", fontSize: 14.5, color: "rgb(var(--nx-muted))" }}>{risen ? s.epithet : "ainda sem nome"} · de “{s.habitName}”</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="nx-eyebrow" style={{ fontSize: 9.5 }}>{s.gradeLabel}</div>
          <div className="nx-serif" style={{ fontSize: 22 }}>{s.logs}</div>
          <div className="nx-faint" style={{ fontSize: 10 }}>check-ins</div>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <div className="nx-progress"><i style={{ width: `${pct}%` }} /></div>
        <div className="nx-faint" style={{ fontSize: 11, marginTop: 5, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span><M.icon size={10} /> {M.label}{s.streak > 0 ? ` · ${s.streak} dia(s) seguidos` : ""}</span>
          <span>{s.nextAt ? (risen ? `próxima patente em ${s.nextAt}` : `ergue-se em ${s.nextAt - s.logs} check-in(s)`) : "patente máxima"}</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 6, marginTop: 12 }}>
        {s.abilities.map((a) => (
          <div key={a.name} title={a.description} style={{
            padding: "7px 10px", borderRadius: 10, fontSize: 12,
            background: a.unlocked ? "rgb(var(--nx-gold) / 0.1)" : "rgb(var(--nx-raised) / 0.25)",
            border: `1px solid rgb(var(--nx-gold) / ${a.unlocked ? 0.35 : 0.08})`, opacity: a.unlocked ? 1 : 0.6,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 700 }}>
              {!a.unlocked && <Lock size={10} />}{a.name}
              <span className="nx-faint" style={{ marginLeft: "auto", fontWeight: 400, fontSize: 10 }}>{a.requires}</span>
            </div>
            <div className="nx-muted" style={{ fontSize: 11, marginTop: 2 }}>{a.description}</div>
          </div>
        ))}
      </div>
    </motion.article>
  );
}
