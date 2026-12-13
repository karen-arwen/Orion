import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Swords, Trash2, X } from "lucide-react";
import type { Duel, LifeBoss, StatKey } from "@orion/types";
import { api } from "../../lib/api.js";
import { STAT_META, STAT_ORDER } from "../../lib/game.js";
import { NxSection } from "../../components/nexus/GameExtras.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Chefes da vida real e duelos
   Problema grande vira chefe; cada etapa é um golpe. Chame alguém para
   lutar junto. Duelo: 7 dias de XP contra um(a) amigo(a).
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;
const BOSSES = ["quest", "bosses"] as const;
const DUELS = ["quest", "duels"] as const;

export function BossesPage(): JSX.Element {
  const bosses = useQuery({ queryKey: BOSSES, queryFn: () => api.quest.bosses() });
  const [creating, setCreating] = useState(false);
  const alive = bosses.data?.filter((b) => b.status === "alive") ?? [];
  const past = bosses.data?.filter((b) => b.status !== "alive") ?? [];

  return (
    <div className="nx-root">
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 18px calc(120px + var(--nx-safe-bottom))" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link to="/m/quest" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
          <span className="nx-eyebrow" style={{ letterSpacing: "0.4em" }}>Chefes</span>
          <button type="button" className="nx-btn nx-btn-gold" style={{ width: 44, padding: 0 }} aria-label="Novo chefe" onClick={() => setCreating(true)}><Plus size={18} /></button>
        </header>

        <section style={{ textAlign: "center", margin: "20px 0 4px" }}>
          <h1 className="nx-display" style={{ fontSize: "clamp(40px, 10vw, 60px)", margin: 0 }}>Chefes da Vida Real</h1>
          <p className="nx-muted" style={{ maxWidth: 460, margin: "6px auto 0", fontSize: 14 }}>
            Imposto, TCC, mudança, aquela conversa difícil. Quebre em golpes, derrube etapa por etapa. Dá para lutar em dupla.
          </p>
        </section>

        <AnimatePresence>{creating && <NewBoss onClose={() => setCreating(false)} />}</AnimatePresence>

        {bosses.data && alive.length === 0 && !creating && (
          <div className="nx-card" style={{ padding: 22, textAlign: "center", marginTop: 22 }}>
            <p className="nx-serif" style={{ fontSize: 21, margin: "0 0 6px" }}>Nenhum chefe à vista.</p>
            <p className="nx-muted" style={{ fontSize: 13.5, margin: "0 0 14px" }}>Qual problema grande está te rondando?</p>
            <button type="button" className="nx-btn nx-btn-gold" onClick={() => setCreating(true)}>Invocar um chefe</button>
          </div>
        )}
        <div style={{ display: "grid", gap: 14, marginTop: 22 }}>
          {alive.map((b, i) => <BossCard key={b.id} boss={b} index={i} />)}
        </div>

        <Duels />

        {past.length > 0 && (
          <NxSection eyebrow={`${past.filter((b) => b.status === "defeated").length} derrotados`} title="Salão dos caídos">
            <div style={{ display: "grid", gap: 8 }}>
              {past.map((b) => (
                <div key={b.id} className="nx-card" style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 12, opacity: b.status === "escaped" ? 0.6 : 1 }}>
                  <span style={{ fontSize: 22 }}>{b.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="nx-serif" style={{ fontSize: 18 }}>{b.name}</div>
                    <div className="nx-faint" style={{ fontSize: 11.5 }}>{b.epithet}{b.ally ? ` · em dupla com ${b.isOwner ? b.ally.name : b.owner.name}` : ""}</div>
                  </div>
                  <span className={`nx-chip ${b.status === "defeated" ? "nx-chip-gold" : ""}`}>{b.status === "defeated" ? `+${b.reward} XP` : "Fugiu"}</span>
                </div>
              ))}
            </div>
          </NxSection>
        )}
      </div>
    </div>
  );
}

function BossCard({ boss, index }: { boss: LifeBoss; index: number }): JSX.Element {
  const qc = useQueryClient();
  const hit = useMutation({
    mutationFn: ({ stepId, done }: { stepId: string; done: boolean }) => api.quest.hitBoss(boss.id, stepId, done),
    onSuccess: (b) => qc.setQueryData<LifeBoss[]>(BOSSES, (old) => old?.map((x) => (x.id === b.id ? b : x))),
  });
  const del = useMutation({
    mutationFn: () => api.quest.deleteBoss(boss.id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: BOSSES }),
  });
  const [shake, setShake] = useState(0);
  const hpLeft = boss.hp ? 1 - boss.damage / boss.hp : 0;
  const M = STAT_META[boss.stat];
  const phaseLabel = ["", "Fase 1 · Desperto", "Fase 2 · Enfurecido", "Fase 3 · Última resistência"][boss.phase];
  const daysLeft = boss.deadline ? Math.ceil((Date.parse(boss.deadline) - Date.now()) / 86_400_000) : null;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: index * 0.06, ease: EASE }}
      className="nx-frame"
      style={{ padding: 18, background: `radial-gradient(100% 70% at 100% 0%, rgb(var(--nx-danger) / ${0.06 + boss.phase * 0.05}), transparent 60%), rgb(var(--nx-surface) / 0.6)` }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 14, alignItems: "center" }}>
        <motion.div key={shake} animate={shake ? { x: [0, -8, 7, -4, 2, 0], rotate: [0, -4, 3, 0] } : {}} transition={{ duration: 0.45 }}
          style={{ width: 64, height: 64, borderRadius: 18, display: "grid", placeItems: "center", fontSize: 32, background: "#120A0B", border: "1px solid rgb(var(--nx-danger) / 0.45)", boxShadow: `0 0 ${10 + boss.phase * 8}px -4px rgb(var(--nx-danger) / 0.6)` }}>
          {boss.icon}
        </motion.div>
        <div style={{ minWidth: 0 }}>
          <div className="nx-eyebrow" style={{ color: "rgb(var(--nx-danger))" }}>{phaseLabel}</div>
          <div className="nx-display" style={{ fontSize: 28, lineHeight: 1.05 }}>{boss.name}</div>
          <div className="nx-serif" style={{ fontStyle: "italic", color: "rgb(var(--nx-muted))", fontSize: 15 }}>{boss.epithet}</div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{ height: 10, borderRadius: 6, background: "rgb(var(--nx-bg) / 0.6)", overflow: "hidden", border: "1px solid rgb(var(--nx-danger) / 0.3)" }}>
          <motion.div animate={{ width: `${hpLeft * 100}%` }} transition={{ duration: 0.7, ease: EASE }}
            style={{ height: "100%", background: "linear-gradient(90deg, rgb(var(--nx-danger)), rgb(var(--nx-gold)))" }} />
        </div>
        <div className="nx-faint" style={{ fontSize: 11, marginTop: 5, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span>{boss.hp - boss.damage} / {boss.hp} HP · <M.icon size={10} /> {M.label}</span>
          <span>{daysLeft !== null ? (daysLeft >= 0 ? `foge em ${daysLeft} dia(s)` : "prazo vencido") : "sem prazo"} · +{boss.reward} XP</span>
        </div>
      </div>

      {boss.ally && (
        <div className="nx-chip" style={{ marginTop: 10 }}><Swords size={11} /> Em dupla com {boss.isOwner ? boss.ally.name : boss.owner.name}</div>
      )}

      <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0", display: "grid", gap: 6 }}>
        {boss.steps.map((st) => (
          <li key={st.id}>
            <button type="button" disabled={hit.isPending}
              onClick={() => { if (!st.done) { setShake((n) => n + 1); navigator.vibrate?.([14, 30, 14]); } hit.mutate({ stepId: st.id, done: !st.done }); }}
              className="nx-card"
              style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", textAlign: "left", color: "inherit", font: "inherit", cursor: "pointer", opacity: st.done ? 0.6 : 1 }}>
              <span style={{ width: 22, height: 22, borderRadius: 6, flexShrink: 0, display: "grid", placeItems: "center", fontSize: 13,
                border: `1.5px solid rgb(var(--nx-danger) / ${st.done ? 0 : 0.6})`, background: st.done ? "rgb(var(--nx-danger))" : "transparent", color: "#fff" }}>
                {st.done ? "✕" : ""}
              </span>
              <span style={{ flex: 1, textDecoration: st.done ? "line-through" : "none", fontSize: 14 }}>{st.text}</span>
              {st.done && st.doneBy && boss.ally && <span className="nx-faint" style={{ fontSize: 10.5 }}>{st.doneBy === boss.owner.id ? boss.owner.name : boss.ally.name}</span>}
            </button>
          </li>
        ))}
      </ul>
      {boss.isOwner && (
        <button type="button" className="nx-btn" style={{ marginTop: 12, fontSize: 12, opacity: 0.7 }}
          onClick={() => { if (confirm(`Desistir de ${boss.name}?`)) del.mutate(); }}>
          <Trash2 size={13} /> Desistir
        </button>
      )}
    </motion.article>
  );
}

function useFriends() {
  return useQuery({ queryKey: ["quest", "social"], queryFn: () => api.quest.social(), staleTime: 60_000 });
}

function NewBoss({ onClose }: { onClose: () => void }): JSX.Element {
  const qc = useQueryClient();
  const friends = useFriends();
  const [name, setName] = useState("");
  const [steps, setSteps] = useState("");
  const [deadline, setDeadline] = useState("");
  const [ally, setAlly] = useState("");
  const create = useMutation({
    mutationFn: () => api.quest.createBoss({
      name,
      steps: steps.split("\n").map((s) => s.trim()).filter(Boolean),
      deadline: deadline || null,
      allyId: ally || null,
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: BOSSES }); onClose(); },
  });
  const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", background: "rgb(var(--nx-bg) / 0.5)", border: "1px solid rgb(var(--nx-gold) / 0.25)", borderRadius: 12, padding: "10px 12px", color: "inherit", font: "inherit", fontSize: 14 };
  const n = steps.split("\n").filter((s) => s.trim()).length;

  return (
    <motion.form
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      onSubmit={(e) => { e.preventDefault(); create.mutate(); }}
      className="nx-card"
      style={{ marginTop: 20, padding: 18, overflow: "hidden", display: "grid", gap: 10 }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span className="nx-display" style={{ fontSize: 24 }}>Invocar chefe</span>
        <button type="button" className="nx-btn" style={{ width: 36, height: 36, padding: 0 }} onClick={onClose} aria-label="Fechar"><X size={16} /></button>
      </div>
      <input style={input} placeholder="Nome do chefe (ex.: Declarar o IR)" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
      <textarea style={{ ...input, minHeight: 120, resize: "vertical" }} placeholder={"Um golpe por linha:\nJuntar informes de rendimento\nBaixar o programa\nPreencher\nEnviar"} value={steps} onChange={(e) => setSteps(e.target.value)} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <label style={{ fontSize: 12 }} className="nx-muted">Prazo (opcional)
          <input type="date" style={{ ...input, marginTop: 4 }} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
        <label style={{ fontSize: 12 }} className="nx-muted">Lutar em dupla
          <select style={{ ...input, marginTop: 4 }} value={ally} onChange={(e) => setAlly(e.target.value)}>
            <option value="">Sozinho(a)</option>
            {friends.data?.friends.filter((f) => !f.isMe).map((f) => <option key={f.userId} value={f.userId}>{f.name}</option>)}
          </select>
        </label>
      </div>
      {create.error && <p style={{ color: "rgb(var(--nx-danger))", fontSize: 13, margin: 0 }}>{(create.error as Error).message}</p>}
      <button type="submit" className="nx-btn nx-btn-gold" disabled={create.isPending || !name.trim() || n < 2}>
        {n < 2 ? "Escreva pelo menos 2 golpes" : `Invocar · ${n * 100} HP`}
      </button>
    </motion.form>
  );
}

// ── Duelos ───────────────────────────────────────────────────────

function Duels(): JSX.Element {
  const qc = useQueryClient();
  const duels = useQuery({ queryKey: DUELS, queryFn: () => api.quest.duels() });
  const friends = useFriends();
  const [rival, setRival] = useState("");
  const [stat, setStat] = useState<StatKey | "">("");
  const send = useMutation({
    mutationFn: () => api.quest.challenge(rival, stat || null),
    onSuccess: () => { setRival(""); void qc.invalidateQueries({ queryKey: DUELS }); },
  });
  const answer = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => api.quest.answerDuel(id, accept),
    onSuccess: () => void qc.invalidateQueries({ queryKey: DUELS }),
  });
  const others = friends.data?.friends.filter((f) => !f.isMe) ?? [];
  const sel: React.CSSProperties = { flex: 1, minWidth: 120, background: "rgb(var(--nx-bg) / 0.5)", border: "1px solid rgb(var(--nx-gold) / 0.25)", borderRadius: 12, padding: "9px 10px", color: "inherit", font: "inherit", fontSize: 13.5 };

  return (
    <NxSection eyebrow="7 dias · aposta de 100 XP" title="Duelos" id="duelos">
      {others.length === 0 ? (
        <div className="nx-card" style={{ padding: 16, fontSize: 13.5 }}>
          <span className="nx-muted">Duelos são entre amigos do NEXUS. </span>
          <Link to="/m/quest#amigos" style={{ color: "rgb(var(--nx-gold-hi))" }}>Adicione alguém pelo código</Link>.
        </div>
      ) : (
        <form className="nx-card" style={{ padding: 14, display: "flex", gap: 8, flexWrap: "wrap" }} onSubmit={(e) => { e.preventDefault(); if (rival) send.mutate(); }}>
          <select style={sel} value={rival} onChange={(e) => setRival(e.target.value)} aria-label="Rival">
            <option value="">Desafiar…</option>
            {others.map((f) => <option key={f.userId} value={f.userId}>{f.name}</option>)}
          </select>
          <select style={sel} value={stat} onChange={(e) => setStat(e.target.value as StatKey | "")} aria-label="Atributo">
            <option value="">Todo XP de missões</option>
            {STAT_ORDER.map((k) => <option key={k} value={k}>Só {STAT_META[k].label}</option>)}
          </select>
          <button type="submit" className="nx-btn nx-btn-gold" disabled={!rival || send.isPending}><Swords size={15} /> Desafiar</button>
          {send.error && <p style={{ width: "100%", margin: 0, fontSize: 12.5, color: "rgb(var(--nx-danger))" }}>{(send.error as Error).message}</p>}
        </form>
      )}
      <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
        {duels.data?.map((d) => <DuelCard key={d.id} d={d} onAnswer={(accept) => answer.mutate({ id: d.id, accept })} />)}
      </div>
    </NxSection>
  );
}

function DuelCard({ d, onAnswer }: { d: Duel; onAnswer: (accept: boolean) => void }): JSX.Element {
  const total = Math.max(1, d.me.score + d.rival.score);
  const mine = d.me.score / total;
  const label = d.stat ? STAT_META[d.stat].label : "XP de missões";
  const fmt = (k: string): string => `${k.slice(8)}/${k.slice(5, 7)}`;
  return (
    <div className="nx-card" style={{ padding: 14, opacity: d.status === "declined" ? 0.5 : 1 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span className="nx-serif" style={{ fontSize: 19 }}>Você <span className="nx-faint">×</span> {d.rival.name}</span>
        <span className="nx-eyebrow" style={{ fontSize: 9.5 }}>
          {d.status === "pending" ? "convite" : d.status === "active" ? `${fmt(d.startDay)} → ${fmt(d.endDay)}` : d.status === "declined" ? "recusado" : "encerrado"}
        </span>
      </div>
      {(d.status === "active" || d.status === "done") && (
        <>
          <div style={{ display: "flex", height: 12, borderRadius: 8, overflow: "hidden", marginTop: 10, background: "rgb(var(--nx-raised))" }}>
            <motion.div animate={{ width: `${mine * 100}%` }} style={{ background: "linear-gradient(90deg, rgb(var(--nx-gold-lo)), rgb(var(--nx-gold-hi)))" }} />
            <div style={{ flex: 1, background: "rgb(var(--nx-accent) / 0.8)" }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginTop: 6 }}>
            <span><b className="nx-gold-text">{d.me.score}</b> XP</span>
            <span className="nx-faint">{label}</span>
            <span><b>{d.rival.score}</b> XP</span>
          </div>
          {d.status === "done" && (
            <div className="nx-chip nx-chip-gold" style={{ marginTop: 8 }}>
              {d.winnerId === null ? "Empate · metade da aposta pra cada" : d.winnerId === d.rival.id ? `${d.rival.name} venceu` : `Você venceu · +${d.stake} XP`}
            </div>
          )}
        </>
      )}
      {d.status === "pending" && (
        d.iChallenged ? (
          <p className="nx-muted" style={{ fontSize: 13, margin: "8px 0 0" }}>Esperando {d.rival.name} aceitar · {label}</p>
        ) : (
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button type="button" className="nx-btn nx-btn-gold" onClick={() => onAnswer(true)}>Aceitar duelo</button>
            <button type="button" className="nx-btn" onClick={() => onAnswer(false)}>Recusar</button>
          </div>
        )
      )}
    </div>
  );
}
