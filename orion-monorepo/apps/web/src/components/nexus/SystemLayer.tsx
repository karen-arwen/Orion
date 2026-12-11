import { useEffect, useState } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useGameStore, type SystemEvent, type XpToast } from "../../stores/game.store.js";
import { QUEST_BOARD_KEY } from "../../hooks/modules/useQuest.js";
import { RARITY_LABEL, STAT_META } from "../../lib/game.js";
import { Lumi } from "./Lumi.js";

/* ═══════════════════════════════════════════════════════════════════
   Camada global do jogo: janela "[ Sistema ]", toasts de XP e sync.
   Montada uma vez no App — funciona em qualquer tela.
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;

export function SystemLayer(): JSX.Element {
  return (
    <>
      <GameSync />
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

const BIG: ReadonlySet<SystemEvent["kind"]> = new Set(["level_up", "rank_up", "boss_defeated", "raid_cleared"]);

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
