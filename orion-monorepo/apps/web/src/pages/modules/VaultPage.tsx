import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { api } from "../../lib/api.js";
import { NxSection } from "../../components/nexus/GameExtras.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Cofre
   Metas de dinheiro viram baús que enchem de moedas; cada 25% abre
   um selo e dá XP de Vontade. Dia sem gastar vira moeda de brasa.
   Orçamento dentro do limite aparece como muralha de pé.
   (Os dados vêm do módulo Finanças: lá você registra gastos e metas.)
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;
const brl = (n: number): string => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function VaultPage(): JSX.Element {
  // a leitura já paga o XP pendente (dias sem gasto, selos dos baús)
  const { data, isLoading } = useQuery({ queryKey: ["quest", "finance"], queryFn: () => api.quest.finance(), staleTime: 30_000 });

  return (
    <div className="nx-root">
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 18px calc(120px + var(--nx-safe-bottom))" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link to="/m/quest" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
          <span className="nx-eyebrow" style={{ letterSpacing: "0.4em" }}>Cofre</span>
          <Link to="/m/finance" className="nx-btn" style={{ fontSize: 12.5 }}>Finanças</Link>
        </header>
        <section style={{ textAlign: "center", margin: "18px 0 6px" }}>
          <h1 className="nx-display" style={{ fontSize: "clamp(40px, 10vw, 58px)", margin: 0 }}>O Cofre</h1>
          <p className="nx-muted" style={{ fontSize: 14, margin: "4px auto 0", maxWidth: 440 }}>Guardar dinheiro também é treino de Vontade. Cada selo e cada dia sem gasto dão XP.</p>
        </section>

        {isLoading && <div className="nx-card" style={{ height: 140, opacity: 0.4, marginTop: 18 }} />}
        {data && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8, marginTop: 18 }}>
              <Stat big={String(data.noSpendStreak)} label="dias seguidos sem gastar" />
              <Stat big={String(data.noSpendDaysMonth)} label="dias sem gasto no mês" />
              <Stat big={`+${data.xpThisMonth}`} label="XP do cofre no mês" gold />
            </div>

            <NxSection eyebrow="25 · 50 · 75 · 100%" title="Baús">
              {data.vaults.length === 0 ? (
                <div className="nx-card" style={{ padding: 18, textAlign: "center" }}>
                  <p className="nx-muted" style={{ margin: "0 0 12px", fontSize: 13.5 }}>Nenhuma meta ainda. Crie uma em Finanças e ela vira um baú aqui.</p>
                  <Link to="/m/finance" className="nx-btn nx-btn-gold">Criar meta</Link>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
                  {data.vaults.map((v, i) => (
                    <motion.div key={v.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, ease: EASE }} className="nx-card" style={{ padding: 16, textAlign: "center" }}>
                      <Chest pct={v.pct} />
                      <div className="nx-serif" style={{ fontSize: 19, marginTop: 6 }}>{v.name}</div>
                      <div className="nx-muted" style={{ fontSize: 12.5 }}>{brl(v.current)} de {brl(v.target)}</div>
                      <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 10 }}>
                        {[25, 50, 75, 100].map((m) => (
                          <span key={m} title={`Selo ${m}%`} style={{
                            width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 9, fontWeight: 700,
                            background: v.milestones.includes(m) ? "radial-gradient(circle at 35% 30%, rgb(var(--nx-gold-hi)), rgb(var(--nx-gold-lo)))" : "rgb(var(--nx-raised) / 0.5)",
                            color: v.milestones.includes(m) ? "rgb(var(--nx-bg))" : "rgb(var(--nx-faint))",
                          }}>{m}</span>
                        ))}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </NxSection>

            <NxSection eyebrow="este mês" title="Muralhas">
              <div className="nx-card" style={{ padding: 16 }}>
                {data.budgetsTotal === 0 ? (
                  <p className="nx-muted" style={{ margin: 0, fontSize: 13.5 }}>Defina orçamentos por categoria em Finanças: cada um vira uma muralha que precisa ficar de pé até o fim do mês.</p>
                ) : (
                  <>
                    <div style={{ display: "flex", gap: 4, alignItems: "end", height: 54 }} aria-hidden>
                      {Array.from({ length: data.budgetsTotal }).map((_, i) => (
                        <div key={i} style={{ flex: 1, height: i < data.budgetsOk ? "100%" : "35%", borderRadius: "4px 4px 0 0",
                          background: i < data.budgetsOk ? "linear-gradient(180deg, rgb(var(--nx-gold-hi)), rgb(var(--nx-gold-lo)))" : "rgb(var(--nx-danger) / 0.5)",
                          clipPath: i < data.budgetsOk ? "polygon(0 18%, 20% 18%, 20% 0, 40% 0, 40% 18%, 60% 18%, 60% 0, 80% 0, 80% 18%, 100% 18%, 100% 100%, 0 100%)" : undefined }} />
                      ))}
                    </div>
                    <p style={{ margin: "10px 0 0", fontSize: 14 }}><b className="nx-gold-text">{data.budgetsOk}</b> de {data.budgetsTotal} muralhas de pé.</p>
                  </>
                )}
              </div>
            </NxSection>
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ big, label, gold = false }: { big: string; label: string; gold?: boolean }): JSX.Element {
  return (
    <div className="nx-card" style={{ padding: "14px 10px", textAlign: "center" }}>
      <div className={`nx-display ${gold ? "nx-gold-text" : ""}`} style={{ fontSize: 34, lineHeight: 1 }}>{big}</div>
      <div className="nx-faint" style={{ fontSize: 11, marginTop: 4 }}>{label}</div>
    </div>
  );
}

/** Baú que enche de moedas conforme a meta avança; abre a tampa em 100%. */
function Chest({ pct }: { pct: number }): JSX.Element {
  const coins = Math.round((pct / 100) * 14);
  const open = pct >= 100;
  return (
    <svg viewBox="0 0 120 90" width={120} height={90} aria-hidden style={{ overflow: "visible", display: "block", margin: "0 auto" }}>
      <ellipse cx="60" cy="84" rx="44" ry="5" fill="rgb(0 0 0 / 0.35)" />
      <rect x="18" y="40" width="84" height="42" rx="6" fill="#5A3A26" stroke="rgb(var(--nx-gold) / 0.7)" />
      {Array.from({ length: coins }).map((_, i) => (
        <ellipse key={i} cx={28 + (i % 7) * 10.5} cy={76 - Math.floor(i / 7) * 7 - (i % 2) * 2} rx="6" ry="3" fill="rgb(var(--nx-gold-hi))" stroke="rgb(var(--nx-gold-lo))" strokeWidth="0.6" />
      ))}
      <rect x="18" y="40" width="84" height="6" fill="rgb(var(--nx-gold) / 0.6)" />
      <g style={{ transformOrigin: "18px 40px", transform: open ? "rotate(-28deg)" : "none", transition: "transform .8s" }}>
        <path d="M16 40 Q60 6 104 40 Z" fill="#6B4630" stroke="rgb(var(--nx-gold) / 0.7)" />
        <rect x="54" y="30" width="12" height="14" rx="2" fill="rgb(var(--nx-gold))" />
      </g>
      {open && <circle cx="60" cy="34" r="24" fill="rgb(var(--nx-gold) / 0.3)" style={{ filter: "blur(8px)" }} />}
    </svg>
  );
}
