import { useEffect, useState } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useGameStore, type SystemEvent, type XpToast } from "../../stores/game.store.js";
import { QUEST_BOARD_KEY } from "../../hooks/modules/useQuest.js";
import { RARITY_LABEL, STAT_META } from "../../lib/game.js";
import { Lumi } from "./Lumi.js";
import { lumiOn } from "../../lib/lumiVoice.js";
import { useSoundtrack, wantsSoundtrack } from "../../lib/soundtrack.js";
import { Music2 } from "lucide-react";
import type { HunterRank } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   Camada global do jogo: janela "[ Sistema ]", toasts de XP e sync.
   Montada uma vez no App — funciona em qualquer tela.
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;

export function SystemLayer(): JSX.Element {
  return (
    <>
      <GameSync />
      <SoundtrackSync />
      <SystemWindow />
      <XpToasts />
    </>
  );
}

/** Recarrega o quadro de missões quando algo mexe no jogo em outra tela. */
function GameSync(): null {
  const qc = useQueryClient();
  const version = useGameStore((s) => s.version);
  useEffect(() => {
    if (version > 0) void qc.invalidateQueries({ queryKey: QUEST_BOARD_KEY });
  }, [version, qc]);
  return null;
}

/** Trilha: humor pelo perfil, vinhetas nos eventos, religa no 1º toque. */
function SoundtrackSync(): null {
  const profile = useGameStore((s) => s.profile);
  const head = useGameStore((s) => s.queue[0]);
  const toasts = useGameStore((s) => s.toasts.length);
  const { on, setMood, stinger, toggle } = useSoundtrack();

  useEffect(() => {
    if (on || !wantsSoundtrack()) return;
    const resume = (): void => { if (!useSoundtrack.getState().on) toggle(); };
    window.addEventListener("pointerdown", resume, { once: true });
    return () => window.removeEventListener("pointerdown", resume);
  }, [on, toggle]);

  useEffect(() => {
    if (!profile) return;
    const total = Math.max(1, profile.today.total);
    setMood({ rank: profile.rank, hour: new Date().getHours(), progress: Math.min(1, profile.today.completed / total), focus: location.pathname === "/m/foco" });
  }, [profile, setMood, on]);

  useEffect(() => {
    if (!head) return;
    if (head.kind === "rank_up" || head.kind === "awakening") stinger("rank");
    else if (head.kind === "gate_open" || head.kind === "gate_cleared") stinger("gate");
    else stinger("level");
  }, [head, stinger]);

  useEffect(() => { if (toasts > 0) stinger("quest"); }, [toasts, stinger]);
  return null;
}

/** Botão de ligar/desligar a trilha. */
export function SoundButton({ style }: { style?: React.CSSProperties }): JSX.Element {
  const { on, toggle } = useSoundtrack();
  return (
    <button type="button" className={`nx-btn ${on ? "nx-btn-gold" : ""}`} style={{ width: 44, padding: 0, ...style }} onClick={toggle}
      aria-pressed={on} aria-label={on ? "Desligar trilha sonora" : "Ligar trilha sonora"} title="Trilha sonora viva">
      <Music2 size={17} />
    </button>
  );
}

// ── Janela do Sistema ────────────────────────────────────────────

function SystemWindow(): JSX.Element {
  const event = useGameStore((s) => s.queue[0]);
  const profile = useGameStore((s) => s.profile);
  const next = useGameStore((s) => s.nextSystem);

  useEffect(() => {
    if (!event) return;
    if (event.kind === "rank_up") navigator.vibrate?.([20, 50, 20, 50, 60]);
    else if (event.kind === "level_up" || event.kind === "boss_defeated" || event.kind === "raid_cleared") navigator.vibrate?.([18, 40, 18]);
    else if (event.kind === "achievement") navigator.vibrate?.(24);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape" || e.key === "Enter") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [event, next]);

  const rank = profile?.rank ?? "E";

  return (
    <AnimatePresence mode="wait">
      {event && (
        <motion.div
          key={JSON.stringify(event)}
          className="nx-root"
          role="dialog"
          aria-modal="true"
          aria-label="Sistema"
          onClick={next}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          style={{
            position: "fixed", inset: 0, zIndex: 9000, minHeight: 0, display: "grid", placeItems: "center",
            padding: "max(24px, var(--nx-safe-top)) 20px max(24px, var(--nx-safe-bottom))",
            background: "rgb(var(--nx-bg) / 0.72)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
          }}
        >
          <Celebration kind={event.kind} />
          <motion.div
            onClick={(e) => e.stopPropagation()}
            className="nx-frame"
            initial={{ opacity: 0, scale: 0.9, y: 16, filter: "blur(8px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.96, y: -8, filter: "blur(4px)" }}
            transition={{ duration: 0.6, ease: EASE }}
            style={{
              width: "100%", maxWidth: 420, minWidth: 0, boxSizing: "border-box", padding: "30px 24px 24px", textAlign: "center",
              background: "linear-gradient(180deg, rgb(var(--nx-raised) / 0.92), rgb(var(--nx-bg-2) / 0.96))",
              boxShadow: "0 30px 80px -20px rgb(0 0 0 / 0.8), 0 0 60px -10px rgb(var(--nx-gold) / 0.25)",
            }}
          >
            {/* linha dourada que varre o topo */}
            <motion.div
              aria-hidden
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.9, delay: 0.15, ease: EASE }}
              style={{ position: "absolute", top: 0, left: 16, right: 16, height: 1, transformOrigin: "left",
                background: "linear-gradient(90deg, transparent, rgb(var(--nx-gold-hi)), transparent)" }}
            />
            <Stagger i={0}>
              <div className="nx-eyebrow" style={{ letterSpacing: "0.42em" }}>[ Sistema ]</div>
            </Stagger>
            <SystemBody event={event} rank={rank} title={profile?.title ?? ""} />
            <Stagger i={5}>
              <button type="button" className="nx-btn nx-btn-gold" style={{ marginTop: 22, minWidth: 160 }} onClick={next}>
                Aceitar
              </button>
            </Stagger>
          </motion.div>
          <Celebration kind={event.kind} front />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Stagger({ i, children }: { i: number; children: React.ReactNode }): JSX.Element {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.25 + i * 0.09, ease: EASE }}>
      {children}
    </motion.div>
  );
}

function SystemBody({ event, rank, title }: { event: SystemEvent; rank: string; title: string }): JSX.Element {
  const lumiRank = rank as Parameters<typeof Lumi>[0]["rank"];
  switch (event.kind) {
    case "level_up":
      return (
        <>
          <Stagger i={1}><Lumi rank={lumiRank} size={120} mood="celebrate" style={{ margin: "14px auto 4px" }} /></Stagger>
          <Stagger i={2}><p className="nx-muted" style={{ fontSize: 14, margin: 0 }}>Você subiu de nível.</p></Stagger>
          <Stagger i={3}>
            <div className="nx-display nx-gold-text" style={{ fontSize: 64, margin: "4px 0 2px" }}>Nível <CountUp from={event.from} to={event.to} /></div>
          </Stagger>
          <Stagger i={4}><p className="nx-faint" style={{ fontSize: 13, margin: 0 }}>Seus atributos ficam mais fortes.</p></Stagger>
        </>
      );
    case "rank_up":
      return (
        <>
          <Stagger i={1}><Lumi rank={event.to} size={150} mood="celebrate" style={{ margin: "10px auto 0" }} /></Stagger>
          <Stagger i={2}><p className="nx-muted" style={{ fontSize: 14, margin: 0 }}>Um novo anel se forma ao redor da Lumi.</p></Stagger>
          <Stagger i={3}>
            <div className="nx-display nx-gold-text" style={{ fontSize: 76, margin: "2px 0 0" }}>Rank {event.to}</div>
          </Stagger>
          <Stagger i={4}><p className="nx-serif" style={{ fontSize: 22, fontStyle: "italic", margin: 0 }}>{title}</p></Stagger>
        </>
      );
    case "achievement":
      return (
        <>
          <Stagger i={1}><p className="nx-muted" style={{ fontSize: 13, margin: "14px 0 12px" }}>Conquista desbloqueada</p></Stagger>
          <Stagger i={2}><FlipIn><Medallion icon={event.achievement.icon} size={88} glow /></FlipIn></Stagger>
          <Stagger i={3}>
            <div className="nx-display" style={{ fontSize: 34, margin: "14px 0 4px" }}>{event.achievement.title}</div>
          </Stagger>
          <Stagger i={4}>
            <p className="nx-muted" style={{ fontSize: 14, margin: "0 0 10px" }}>{event.achievement.description}</p>
            <span className="nx-chip nx-chip-gold">{RARITY_LABEL[event.achievement.rarity]}</span>
          </Stagger>
        </>
      );
    case "streak":
      return (
        <>
          <Stagger i={1}><Lumi rank={lumiRank} size={110} mood="happy" style={{ margin: "14px auto 4px" }} /></Stagger>
          <Stagger i={3}>
            <div className="nx-display nx-gold-text" style={{ fontSize: 56, margin: "2px 0" }}>{event.days} dias</div>
          </Stagger>
          <Stagger i={4}><p className="nx-muted" style={{ fontSize: 14, margin: 0 }}>seguidos. A chama continua acesa.</p></Stagger>
        </>
      );
    case "boss_defeated":
      return (
        <>
          <Stagger i={1}><p className="nx-muted" style={{ fontSize: 13, margin: "14px 0 12px" }}>Dungeon da semana concluída</p></Stagger>
          <Stagger i={2}><FlipIn><Medallion icon="⚔" size={88} glow /></FlipIn></Stagger>
          <Stagger i={3}>
            <div className="nx-display" style={{ fontSize: 30, margin: "14px 0 4px" }}>{event.boss}</div>
          </Stagger>
          <Stagger i={4}>
            <p className="nx-muted" style={{ fontSize: 14, margin: "0 0 10px" }}>foi derrotado(a). O espólio é seu.</p>
            <span className="nx-chip nx-chip-gold">+{event.reward} XP</span>
          </Stagger>
        </>
      );
    case "gate_open": {
      const g = event.gate;
      return (
        <>
          <Stagger i={1}><p className="nx-muted" style={{ fontSize: 13, margin: "12px 0 14px" }}>{g.red ? "Alerta: um portão vermelho se abriu" : "Um portão se abriu perto de você"}</p></Stagger>
          <Stagger i={2}><GateArch rank={g.rank} red={g.red} size={120} /></Stagger>
          <Stagger i={3}>
            <div className="nx-display" style={{ fontSize: 30, margin: "14px 0 2px" }}>{g.name}</div>
            <p className="nx-serif" style={{ fontStyle: "italic", fontSize: 16, margin: "0 0 12px", color: "rgb(var(--nx-muted))" }}>{g.flavor}</p>
          </Stagger>
          <Stagger i={4}>
            <p style={{ fontSize: 14, margin: "0 0 10px" }}>{g.objective.text}</p>
            <div style={{ display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap" }}>
              <span className="nx-chip">Fecha às {hhmm(g.closesAt)}</span>
              <span className="nx-chip nx-chip-gold">+{g.xp} XP</span>
            </div>
            <p className="nx-faint" style={{ fontSize: 12.5, margin: "12px 0 0" }}>Lumi: {lumiOn(g.red ? "redGate" : "gate", rank as HunterRank)}</p>
          </Stagger>
        </>
      );
    }
    case "gate_cleared":
      return (
        <>
          <Stagger i={1}><p className="nx-muted" style={{ fontSize: 13, margin: "12px 0 14px" }}>Portão selado</p></Stagger>
          <Stagger i={2}><GateArch rank={event.gate.rank} red={event.gate.red} size={110} sealed /></Stagger>
          <Stagger i={3}><div className="nx-display" style={{ fontSize: 30, margin: "14px 0 6px" }}>{event.gate.name}</div></Stagger>
          <Stagger i={4}>
            <span className="nx-chip nx-chip-gold">+{event.gate.xp} XP</span>
            <p className="nx-faint" style={{ fontSize: 12.5, margin: "12px 0 0" }}>Lumi: {lumiOn("gateCleared", rank as HunterRank)}</p>
          </Stagger>
        </>
      );
    case "awakening": {
      const a = event.awakening;
      return (
        <>
          <Stagger i={1}><p className="nx-muted" style={{ fontSize: 13, margin: "14px 0 12px" }}>{event.first ? "O Sistema observou como você age. Você despertou." : "Seu jeito de agir mudou. A classe acompanhou."}</p></Stagger>
          <Stagger i={2}><FlipIn><Medallion icon={a.sigil} size={92} glow /></FlipIn></Stagger>
          <Stagger i={3}>
            <div className="nx-display nx-gold-text" style={{ fontSize: 34, margin: "14px 0 2px", lineHeight: 1.05 }}>{a.name}</div>
            <p className="nx-serif" style={{ fontStyle: "italic", fontSize: 17, margin: "0 0 12px" }}>{a.motto}</p>
          </Stagger>
          <Stagger i={4}>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6, textAlign: "left" }}>
              {a.traits.map((t) => (
                <li key={t.label} style={{ fontSize: 13, padding: "6px 10px", borderRadius: 10, background: "rgb(var(--nx-raised) / 0.4)" }}>
                  <b style={{ fontWeight: 700 }}>{t.label}</b> <span className="nx-muted">· {t.evidence}</span>
                </li>
              ))}
            </ul>
          </Stagger>
        </>
      );
    }
    case "shadow_risen": {
      const sh = event.shadow;
      return (
        <>
          <Stagger i={1}><ShadowRise sigil={sh.sigil} /></Stagger>
          <Stagger i={2}><div className="nx-display" style={{ fontSize: 46, margin: "6px 0 0", letterSpacing: "0.04em" }}>Erga-se.</div></Stagger>
          <Stagger i={3}>
            <div className="nx-serif nx-gold-text" style={{ fontSize: 26, margin: "4px 0 0" }}>{sh.name}, {sh.epithet}</div>
            <p className="nx-muted" style={{ fontSize: 13.5, margin: "4px 0 10px" }}>{sh.gradeLabel} · nascido(a) de “{sh.habitName}” · {sh.logs} check-ins</p>
          </Stagger>
          <Stagger i={4}>
            {sh.bonus > 0 && <span className="nx-chip nx-chip-gold">+{Math.round(sh.bonus * 100)}% XP neste ritual</span>}
            <p className="nx-faint" style={{ fontSize: 12.5, margin: "12px 0 0" }}>Lumi: {lumiOn("shadow", rank as HunterRank)}</p>
          </Stagger>
        </>
      );
    }
    case "life_boss_defeated":
      return (
        <>
          <Stagger i={1}><p className="nx-muted" style={{ fontSize: 13, margin: "14px 0 12px" }}>Chefe da vida real derrotado</p></Stagger>
          <Stagger i={2}><FlipIn><Medallion icon="☠" size={88} glow /></FlipIn></Stagger>
          <Stagger i={3}><div className="nx-display" style={{ fontSize: 30, margin: "14px 0 4px" }}>{event.boss}</div></Stagger>
          <Stagger i={4}>
            <span className="nx-chip nx-chip-gold">+{event.reward} XP</span>
            <p className="nx-faint" style={{ fontSize: 12.5, margin: "12px 0 0" }}>Lumi: {lumiOn("boss", rank as HunterRank)}</p>
          </Stagger>
        </>
      );
    case "duel_result":
      return (
        <>
          <Stagger i={1}><p className="nx-muted" style={{ fontSize: 13, margin: "14px 0 12px" }}>Duelo encerrado contra {event.opponent}</p></Stagger>
          <Stagger i={3}>
            <div className="nx-display nx-gold-text" style={{ fontSize: 52, margin: "2px 0" }}>{event.won === null ? "Empate" : event.won ? "Vitória" : "Derrota"}</div>
          </Stagger>
          <Stagger i={4}>
            {event.reward > 0 && <span className="nx-chip nx-chip-gold">+{event.reward} XP</span>}
            <p className="nx-faint" style={{ fontSize: 12.5, margin: "12px 0 0" }}>Lumi: {lumiOn(event.won === false ? "duelLost" : "duelWon", rank as HunterRank)}</p>
          </Stagger>
        </>
      );
    case "raid_cleared":
      return (
        <>
          <Stagger i={1}><Lumi rank={lumiRank} size={110} mood="celebrate" style={{ margin: "14px auto 4px" }} /></Stagger>
          <Stagger i={3}>
            <div className="nx-display nx-gold-text" style={{ fontSize: 44, margin: "2px 0" }}>Raid concluída</div>
          </Stagger>
          <Stagger i={4}>
            <p className="nx-muted" style={{ fontSize: 14, margin: "0 0 10px" }}>Seu grupo bateu a meta da semana juntos.</p>
            <span className="nx-chip nx-chip-gold">+{event.reward} XP</span>
          </Stagger>
        </>
      );
  }
}

// ── Efeitos de comemoração ───────────────────────────────────────

const BIG: ReadonlySet<SystemEvent["kind"]> = new Set(["level_up", "rank_up", "boss_defeated", "raid_cleared", "awakening", "gate_cleared", "life_boss_defeated"]);

const hhmm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * Portão: arco de pedra com o rank no meio e um vórtice girando atrás.
 * Vermelho usa o tom de perigo da paleta. Selado: vórtice some, arco fica ouro.
 */
export function GateArch({ rank, red = false, size = 110, sealed = false }: { rank: string; red?: boolean; size?: number; sealed?: boolean }): JSX.Element {
  const tone = red ? "var(--nx-danger)" : "var(--nx-gold)";
  const w = size;
  const h = size * 1.18;
  return (
    <div aria-hidden style={{ position: "relative", width: w, height: h, margin: "0 auto" }}>
      <svg viewBox="0 0 100 118" width={w} height={h} style={{ overflow: "visible" }}>
        <defs>
          <clipPath id={`arch-${rank}-${red}-${sealed}`}><path d="M14 116 V48 A36 36 0 0 1 86 48 V116 Z" /></clipPath>
          <radialGradient id={`vortex-${rank}-${red}`} cx="50%" cy="58%" r="60%">
            <stop offset="0%" style={{ stopColor: `rgb(${tone} / 0.95)` }} />
            <stop offset="35%" style={{ stopColor: `rgb(${tone} / 0.35)` }} />
            <stop offset="100%" style={{ stopColor: "rgb(var(--nx-bg) / 0.95)" }} />
          </radialGradient>
        </defs>
        <g clipPath={`url(#arch-${rank}-${red}-${sealed})`}>
          <rect x="0" y="0" width="100" height="118" fill={sealed ? "rgb(var(--nx-gold) / 0.14)" : `url(#vortex-${rank}-${red})`} />
          {!sealed && (
            <g style={{ transformOrigin: "50px 70px", animation: "nx-spin 7s linear infinite" }}>
              {[0, 45, 90, 135].map((d) => (
                <ellipse key={d} cx="50" cy="70" rx="44" ry="10" fill="none" stroke={`rgb(${tone} / 0.35)`} strokeWidth="0.8" transform={`rotate(${d} 50 70)`} />
              ))}
            </g>
          )}
        </g>
        {/* pedras do arco */}
        <path d="M14 116 V48 A36 36 0 0 1 86 48 V116" fill="none" stroke={`rgb(${sealed ? "var(--nx-gold-hi)" : tone})`} strokeWidth="2.4" />
        <path d="M8 116 V47 A42 42 0 0 1 92 47 V116" fill="none" stroke={`rgb(${tone} / 0.35)`} strokeWidth="1" strokeDasharray="7 3" />
        <text x="50" y="80" textAnchor="middle" style={{ fontFamily: "var(--nx-serif)", fontWeight: 700, fontSize: rank.length > 1 ? 26 : 34, fill: sealed ? "rgb(var(--nx-gold-hi))" : "#FFF8EC" }}>{rank}</text>
      </svg>
    </div>
  );
}

/** Sombra subindo do chão: silhueta escura com olhos de luz. */
function ShadowRise({ sigil }: { sigil: string }): JSX.Element {
  return (
    <div aria-hidden style={{ position: "relative", width: 120, height: 120, margin: "10px auto 0" }}>
      <motion.div
        initial={{ scaleX: 0.2, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ duration: 0.8, ease: EASE }}
        style={{ position: "absolute", left: 6, right: 6, bottom: 8, height: 16, borderRadius: "50%", background: "radial-gradient(ellipse, rgb(0 0 0 / 0.85), transparent 70%)" }}
      />
      <motion.svg
        viewBox="0 0 100 100" width={120} height={120}
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 1.1, delay: 0.3, ease: EASE }}
        style={{ position: "absolute", inset: 0 }}
      >
        <path d="M50 8 C62 8 68 18 67 30 C78 34 86 46 88 66 L92 96 L8 96 L12 66 C14 46 22 34 33 30 C32 18 38 8 50 8 Z" fill="rgb(8 6 10 / 0.92)" stroke="rgb(var(--nx-gold) / 0.35)" strokeWidth="0.8" />
        <ellipse cx="43" cy="25" rx="3.4" ry="1.6" fill="rgb(var(--nx-gold-hi))" />
        <ellipse cx="57" cy="25" rx="3.4" ry="1.6" fill="rgb(var(--nx-gold-hi))" />
        <text x="50" y="70" textAnchor="middle" style={{ fontSize: 20, fill: "rgb(var(--nx-gold) / 0.8)" }}>{sigil}</text>
      </motion.svg>
    </div>
  );
}

/** Raios, onda de choque e faíscas douradas atrás da janela do Sistema. */
function Celebration({ kind, front = false }: { kind: SystemEvent["kind"]; front?: boolean }): JSX.Element | null {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const big = BIG.has(kind);
  const sparks = big ? (kind === "rank_up" ? 46 : 32) : 16;
  if (front) return <Sparks count={sparks} />;
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      {/* raios girando */}
      <motion.div
        initial={{ opacity: 0, scale: 0.6, rotate: 0 }}
        animate={{ opacity: big ? 0.55 : 0.3, scale: 1, rotate: 90 }}
        transition={{ opacity: { duration: 0.8 }, scale: { duration: 1.2, ease: EASE }, rotate: { duration: 18, ease: "linear" } }}
        style={{
          position: "absolute", left: "50%", top: "50%", width: "160vmax", height: "160vmax", marginLeft: "-80vmax", marginTop: "-80vmax",
          background: "repeating-conic-gradient(from 0deg, rgb(var(--nx-gold) / 0.16) 0deg 6deg, transparent 6deg 22deg)",
          maskImage: "radial-gradient(circle, black 0%, transparent 42%)", WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 42%)",
        }}
      />
      {/* onda de choque */}
      {big && [0, 0.25].map((d) => (
        <motion.span
          key={d}
          initial={{ scale: 0.2, opacity: 0.8 }}
          animate={{ scale: 3.2, opacity: 0 }}
          transition={{ duration: 1.4, delay: 0.15 + d, ease: "easeOut" }}
          style={{ position: "absolute", left: "50%", top: "50%", width: 220, height: 220, marginLeft: -110, marginTop: -110, borderRadius: "50%",
            border: "1.5px solid rgb(var(--nx-gold-hi) / 0.7)", boxShadow: "0 0 30px rgb(var(--nx-gold) / 0.4)" }}
        />
      ))}
    </div>
  );
}

/** Faíscas por cima da janela: sobem do centro e caem devagar. */
function Sparks({ count }: { count: number }): JSX.Element {
  const sparks = count;
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 2 }}>
      {/* faíscas: sobem do centro e caem devagar */}
      {Array.from({ length: sparks }).map((_, i) => {
        const a = (i / sparks) * Math.PI * 2 + (i % 2) * 0.2;
        const dist = 140 + ((i * 53) % 160);
        const size = 3 + (i % 4);
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.3 }}
            animate={{ x: Math.cos(a) * dist, y: [0, Math.sin(a) * dist - 40, Math.sin(a) * dist + 120], opacity: [0, 1, 0], scale: [0.3, 1, 0.7] }}
            transition={{ duration: 1.8 + (i % 5) * 0.18, delay: 0.1 + (i % 7) * 0.04, ease: [0.16, 1, 0.3, 1] }}
            style={{ position: "absolute", left: "50%", top: "50%", width: size, height: size, borderRadius: i % 3 === 0 ? 1 : "50%",
              background: i % 4 === 0 ? "#FFF8E8" : "rgb(var(--nx-gold-hi))", boxShadow: "0 0 8px rgb(var(--nx-gold) / 0.9)" }}
          />
        );
      })}
    </div>
  );
}

/** Número que conta de `from` até `to`. */
function CountUp({ from, to }: { from: number; to: number }): JSX.Element {
  const [n, setN] = useState(from);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) { setN(to); return; }
    const c = animate(from, to, { duration: 0.9, delay: 0.55, ease: EASE, onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [from, to, reduce]);
  return <motion.span key={n} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} style={{ display: "inline-block" }}>{n}</motion.span>;
}

/** Medalha que entra girando em 3D e ganha um brilho que atravessa. */
function FlipIn({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <div style={{ perspective: 600, position: "relative", width: "fit-content", margin: "0 auto" }}>
      <motion.div initial={{ rotateY: 200, scale: 0.6 }} animate={{ rotateY: 0, scale: 1 }} transition={{ duration: 1.1, delay: 0.35, ease: EASE }}>
        {children}
      </motion.div>
      <span aria-hidden style={{ position: "absolute", inset: 0, borderRadius: "50%", overflow: "hidden", pointerEvents: "none" }}>
      <motion.span
        initial={{ x: "-120%", opacity: 0 }}
        animate={{ x: "120%", opacity: [0, 0.9, 0] }}
        transition={{ duration: 0.9, delay: 1.3, ease: "easeInOut" }}
        style={{ position: "absolute", inset: 0, borderRadius: "50%", pointerEvents: "none", mixBlendMode: "screen",
          background: "linear-gradient(105deg, transparent 35%, rgb(255 250 235 / 0.85) 50%, transparent 65%)" }}
      />
      </span>
    </div>
  );
}

/** Medalhão dourado com o ícone da conquista. */
export function Medallion({ icon, size = 56, locked = false, glow = false }: { icon: string; size?: number; locked?: boolean; glow?: boolean }): JSX.Element {
  return (
    <div
      aria-hidden
      style={{
        width: size, height: size, margin: "0 auto", borderRadius: "50%", display: "grid", placeItems: "center",
        fontFamily: "var(--nx-serif)", fontWeight: 600, fontSize: size * (icon.length > 1 ? 0.3 : 0.42),
        color: locked ? "rgb(var(--nx-faint))" : "rgb(var(--nx-bg))",
        background: locked
          ? "radial-gradient(circle at 35% 30%, rgb(var(--nx-raised)), rgb(var(--nx-surface)))"
          : "radial-gradient(circle at 35% 30%, rgb(var(--nx-gold-hi)), rgb(var(--nx-gold)) 55%, rgb(var(--nx-gold-lo)))",
        border: `1px solid rgb(var(--nx-gold) / ${locked ? 0.15 : 0.6})`,
        boxShadow: locked
          ? "inset 0 1px 0 rgb(255 255 255 / 0.04)"
          : `inset 0 2px 0 rgb(255 255 255 / 0.35), 0 0 0 4px rgb(var(--nx-gold) / 0.08)${glow ? ", 0 0 40px rgb(var(--nx-gold) / 0.45)" : ""}`,
        filter: locked ? "grayscale(0.6)" : undefined,
      }}
    >
      {icon}
    </div>
  );
}

// ── Toasts de XP ─────────────────────────────────────────────────

function XpToasts(): JSX.Element {
  const toasts = useGameStore((s) => s.toasts);
  return (
    <div
      aria-live="polite"
      style={{
        position: "fixed", left: 0, right: 0, bottom: "calc(84px + var(--nx-safe-bottom))", zIndex: 8500,
        display: "flex", flexDirection: "column", alignItems: "center", gap: 8, pointerEvents: "none",
      }}
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => <Toast key={t.id} toast={t} />)}
      </AnimatePresence>
    </div>
  );
}

function Toast({ toast }: { toast: XpToast }): JSX.Element {
  const dismiss = useGameStore((s) => s.dismissToast);
  useEffect(() => {
    const id = window.setTimeout(() => dismiss(toast.id), 2600);
    return () => window.clearTimeout(id);
  }, [toast.id, dismiss]);

  const positive = toast.amount > 0;
  const Icon = toast.stat ? STAT_META[toast.stat].icon : null;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.96 }}
      transition={{ duration: 0.45, ease: EASE }}
      className="nx-card"
      style={{
        display: "flex", alignItems: "center", gap: 10, padding: "8px 16px 8px 12px", borderRadius: 999,
        fontFamily: "var(--nx-sans)", color: "rgb(var(--nx-text))", maxWidth: "calc(100vw - 32px)",
      }}
    >
      <span className="nx-serif" style={{ fontSize: 20, fontWeight: 600, color: positive ? "rgb(var(--nx-gold-hi))" : "rgb(var(--nx-muted))" }}>
        {positive ? "+" : ""}{toast.amount} XP
      </span>
      <span style={{ fontSize: 12.5, opacity: 0.8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{toast.reason}</span>
      {Icon && toast.stat && (
        <span className="nx-chip" style={{ height: 20 }}>
          <Icon size={11} /> {STAT_META[toast.stat].label}
        </span>
      )}
    </motion.div>
  );
}
