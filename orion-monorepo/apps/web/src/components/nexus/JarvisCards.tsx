import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil } from "lucide-react";
import type { Awakening, GameGate, GameProfile, LumiPet, Season } from "@orion/types";
import { api } from "../../lib/api.js";
import { STAT_META } from "../../lib/game.js";
import { QUEST_BOARD_KEY } from "../../hooks/modules/useQuest.js";
import { GateArch, Medallion } from "./SystemLayer.js";
import { NxSection } from "./GameExtras.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · cards da rodada "jarvis" na página de Missões
   Portão · Despertar · Santuário (Brasa + temporada) · Mundos
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;

// ── Portão ───────────────────────────────────────────────────────

function useCountdown(iso: string): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const ms = Math.max(0, Date.parse(iso) - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}min` : `${m}:${String(s).padStart(2, "0")}`;
}

export function GateCard({ gate }: { gate: GameGate }): JSX.Element {
  const qc = useQueryClient();
  const claim = useMutation({
    mutationFn: () => api.quest.claimGate(gate.id),
    onSettled: () => void qc.invalidateQueries({ queryKey: QUEST_BOARD_KEY }),
  });
  const left = useCountdown(gate.closesAtIso);
  const o = gate.objective;
  const S = STAT_META[o.stat];
  const tone = gate.red ? "var(--nx-danger)" : "var(--nx-gold)";
  const open = gate.status === "open";

  return (
    <motion.section
      id="portao"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
      className="nx-frame"
      style={{
        marginTop: 26, padding: 18, scrollMarginTop: 20, position: "relative", overflow: "hidden",
        borderColor: `rgb(${tone} / 0.55)`,
        background: `radial-gradient(120% 90% at 0% 0%, rgb(${tone} / ${open ? 0.16 : 0.05}), transparent 60%), rgb(var(--nx-surface) / 0.6)`,
        opacity: gate.status === "closed" ? 0.6 : 1,
      }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 16, alignItems: "center" }}>
        <GateArch rank={gate.rank} red={gate.red} size={78} sealed={gate.status === "cleared"} />
        <div style={{ minWidth: 0 }}>
          <div className="nx-eyebrow" style={{ color: `rgb(${tone})` }}>
            [ Sistema ] {gate.status === "open" ? (gate.red ? "Portão vermelho" : "Portão aberto") : gate.status === "cleared" ? "Portão selado" : "Portão fechado"}
          </div>
          <div className="nx-display" style={{ fontSize: 26, lineHeight: 1.05, margin: "4px 0 2px" }}>{gate.name}</div>
          <p className="nx-serif" style={{ fontStyle: "italic", fontSize: 15, margin: 0, color: "rgb(var(--nx-muted))" }}>{gate.flavor}</p>
        </div>
      </div>

      <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 12, background: "rgb(var(--nx-bg) / 0.35)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
          <S.icon size={14} style={{ color: `rgb(${tone})`, flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{o.text}</span>
        </div>
        {o.kind === "stat" && (
          <div style={{ display: "flex", gap: 5, marginTop: 10 }}>
            {Array.from({ length: o.count }).map((_, i) => (
              <div key={i} className="nx-progress" style={{ flex: 1, height: 4 }}><i style={{ width: i < o.progress || gate.status === "cleared" ? "100%" : "0%" }} /></div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <span className="nx-chip nx-chip-gold">+{gate.xp} XP</span>
        {open && <span className="nx-chip" style={{ fontVariantNumeric: "tabular-nums" }}>Fecha em {left}</span>}
        {gate.status === "closed" && <span className="nx-chip">O portão se fechou. Outros virão.</span>}
        <span style={{ flex: 1 }} />
        {open && o.kind === "feat" && (
          <button type="button" className="nx-btn nx-btn-gold" disabled={claim.isPending} onClick={() => claim.mutate()}>
            <Check size={15} /> Feito
          </button>
        )}
      </div>
    </motion.section>
  );
}

// ── Despertar ────────────────────────────────────────────────────

export function AwakeningCard({ awakening, profile }: { awakening: Awakening; profile: GameProfile }): JSX.Element {
  const a = awakening;
  const D = STAT_META[a.domain];
  return (
    <NxSection eyebrow={a.awakened ? a.rhythm : `${Math.round(a.progress * 100)}% desperto`} title="Despertar" id="avatar">
      <div className="nx-card nx-frame" style={{ padding: 20 }}>
        <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 18, alignItems: "center" }}>
          <div style={{ position: "relative" }}>
            <Medallion icon={a.sigil} size={84} locked={!a.awakened} glow={a.awakened} />
            {!a.awakened && (
              <svg viewBox="0 0 100 100" width={96} height={96} style={{ position: "absolute", left: -6, top: -6 }} aria-hidden>
                <circle cx="50" cy="50" r="46" fill="none" stroke="rgb(var(--nx-raised))" strokeWidth="3" />
                <circle cx="50" cy="50" r="46" fill="none" stroke="rgb(var(--nx-gold))" strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${a.progress * 289} 289`} transform="rotate(-90 50 50)" />
              </svg>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="nx-eyebrow">Classe pelo comportamento</div>
            <div className={`nx-display ${a.awakened ? "nx-gold-text" : ""}`} style={{ fontSize: 30, lineHeight: 1.05, margin: "2px 0 4px" }}>{a.name}</div>
            <p className="nx-serif" style={{ fontStyle: "italic", fontSize: 16, margin: 0, color: "rgb(var(--nx-muted))" }}>{a.motto}</p>
          </div>
        </div>
        <ul style={{ listStyle: "none", padding: 0, margin: "16px 0 0", display: "grid", gap: 6 }}>
          {a.traits.map((t) => (
            <li key={t.label} style={{ fontSize: 13, padding: "8px 12px", borderRadius: 10, background: "rgb(var(--nx-raised) / 0.35)", display: "flex", gap: 8, flexWrap: "wrap" }}>
              <b style={{ fontWeight: 700 }}>{t.label}</b><span className="nx-muted">{t.evidence}</span>
            </li>
          ))}
        </ul>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
          {a.awakened && <span className="nx-chip nx-chip-gold"><D.icon size={12} /> Domínio: {D.label}</span>}
          <span className="nx-chip" title="Forma pelos atributos">{profile.hunterClass.sigil} Forma: {profile.hunterClass.name} · tier {profile.hunterClass.tier}</span>
        </div>
        <p className="nx-faint" style={{ fontSize: 12, margin: "10px 0 0" }}>{a.requirement}</p>
      </div>
    </NxSection>
  );
}

// ── Santuário: Brasa + temporada ─────────────────────────────────

export function useSeason() {
  return useQuery({ queryKey: ["quest", "season"], queryFn: () => api.quest.season(), staleTime: 60_000 });
}

/** Aura ativa da Lumi: a melhor aura liberada na temporada. */
export function useLumiAura(): string | null {
  const { data } = useSeason();
  const auras = data?.rewards.filter((r) => r.kind === "aura" && r.unlocked) ?? [];
  return auras.length ? auras[auras.length - 1]!.value : null;
}

export function Sanctuary(): JSX.Element {
  const qc = useQueryClient();
  const pet = useQuery({ queryKey: ["quest", "pet"], queryFn: () => api.quest.pet(), staleTime: 60_000 });
  const season = useSeason();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const rename = useMutation({
    mutationFn: (n: string) => api.quest.renamePet(n),
    onSuccess: (p) => { qc.setQueryData(["quest", "pet"], p); setEditing(false); },
  });

  return (
    <NxSection eyebrow={season.data ? `Temporada ${season.data.number} · ${season.data.daysLeft} dias` : "Santuário"} title="Santuário" id="santuario">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
        {pet.data && (
          <div className="nx-card" style={{ padding: 18, display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 14, alignItems: "center" }}>
            <PetSprite pet={pet.data} size={104} />
            <div style={{ minWidth: 0 }}>
              <div className="nx-eyebrow">{pet.data.stageLabel} · {pet.data.species}</div>
              {editing ? (
                <form onSubmit={(e) => { e.preventDefault(); rename.mutate(name); }} style={{ display: "flex", gap: 6, margin: "4px 0" }}>
                  <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={18} aria-label="Nome do pet"
                    style={{ flex: 1, minWidth: 0, background: "rgb(var(--nx-bg) / 0.5)", border: "1px solid rgb(var(--nx-gold) / 0.3)", borderRadius: 10, padding: "6px 10px", color: "inherit", font: "inherit" }} />
                  <button type="submit" className="nx-btn" style={{ width: 40, padding: 0 }} aria-label="Salvar"><Check size={15} /></button>
                </form>
              ) : (
                <button type="button" onClick={() => { setName(pet.data!.name); setEditing(true); }}
                  style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: 0, padding: 0, color: "inherit", cursor: "pointer" }}>
                  <span className="nx-display" style={{ fontSize: 28 }}>{pet.data.name}</span><Pencil size={12} style={{ opacity: 0.5 }} />
                </button>
              )}
              <p style={{ fontSize: 13, margin: "2px 0 8px", color: "rgb(var(--nx-muted))" }}>{pet.data.line}</p>
              <div className="nx-progress" aria-label="Saciedade"><i style={{ width: `${Math.round(pet.data.satiety * 100)}%` }} /></div>
              <div className="nx-faint" style={{ fontSize: 11, marginTop: 6 }}>
                {pet.data.activeDays} dias ativos{pet.data.nextStageAt ? ` · evolui com ${pet.data.nextStageAt}` : " · forma final"}
              </div>
            </div>
          </div>
        )}
        {season.data && <SeasonTrack season={season.data} />}
      </div>
    </NxSection>
  );
}

function SeasonTrack({ season }: { season: Season }): JSX.Element {
  const into = season.xp % season.xpPerTier;
  const maxed = season.tier >= season.maxTier;
  return (
    <div className="nx-card" style={{ padding: 18 }}>
      <div className="nx-eyebrow">Temporada {season.number} · {season.motif}</div>
      <div className="nx-display" style={{ fontSize: 30, margin: "2px 0 2px" }}>{season.name}</div>
      <div className="nx-muted" style={{ fontSize: 13 }}>Degrau <b className="nx-gold-text">{season.tier}</b> de {season.maxTier} · {season.xp.toLocaleString("pt-BR")} XP na temporada</div>
      {/* trilha: 30 degraus, recompensas marcadas */}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${season.maxTier}, 1fr)`, gap: 2, margin: "14px 0 6px" }} aria-hidden>
        {Array.from({ length: season.maxTier }).map((_, i) => {
          const t = i + 1;
          const reward = season.rewards.find((r) => r.tier === t);
          const on = season.tier >= t;
          return (
            <i key={t} style={{
              height: reward ? 14 : 8, alignSelf: "end", borderRadius: 2,
              background: on ? "rgb(var(--nx-gold))" : reward ? "rgb(var(--nx-gold) / 0.25)" : "rgb(var(--nx-raised))",
              boxShadow: on && reward ? "0 0 8px rgb(var(--nx-gold) / 0.6)" : undefined,
            }} />
          );
        })}
      </div>
      <div className="nx-faint" style={{ fontSize: 11 }}>{maxed ? "Temporada completa." : `${season.xpPerTier - into} XP para o próximo degrau · acaba em ${season.daysLeft} dias`}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
        {season.rewards.map((r) => (
          <span key={r.tier} className={`nx-chip ${r.unlocked ? "nx-chip-gold" : ""}`} style={{ opacity: r.unlocked ? 1 : 0.55 }} title={`Degrau ${r.tier}`}>
            {r.tier} · {r.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Brasa: salamandra de brasa. Cresce por estágio (ovo → ancestral),
 * brilha mais quando está alimentada, fecha os olhos quando dorme.
 */
export function PetSprite({ pet, size = 100 }: { pet: LumiPet; size?: number }): JSX.Element {
  const glow = 0.25 + pet.satiety * 0.6;
  const asleep = pet.mood === "sonolento";
  const sad = pet.mood === "saudoso";
  const st = pet.stage;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${pet.name}, ${pet.stageLabel}`} style={{ overflow: "visible", animation: "nx-float 5s ease-in-out infinite" }}>
      <defs>
        <radialGradient id="ember" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#FFE7B0" />
          <stop offset="45%" stopColor="#F29A4A" />
          <stop offset="100%" stopColor="#8E3B22" />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="90" rx="30" ry="5" fill="rgb(0 0 0 / 0.35)" />
      <circle cx="50" cy="58" r="40" fill={`rgb(242 154 74 / ${glow * 0.35})`} style={{ filter: "blur(8px)" }} />
      {st === 0 ? (
        <g>
          <ellipse cx="50" cy="60" rx="20" ry="26" fill="url(#ember)" />
          <path d="M36 56 l6 -5 l5 6 l6 -7 l5 6 l6 -4" fill="none" stroke="#FFF1CC" strokeWidth="1.6" opacity={0.4 + pet.satiety * 0.6} />
        </g>
      ) : (
        <g>
          {/* cauda */}
          <path d={`M60 72 Q ${78 + st * 3} 80 ${82 + st * 3} ${62 - st * 2} Q ${86 + st * 2} ${54 - st} ${80 + st} 50`} fill="none" stroke="url(#ember)" strokeWidth={6 - st * 0.4} strokeLinecap="round"
            style={{ transformOrigin: "60px 72px", animation: asleep ? undefined : "nx-flicker 2.4s ease-in-out infinite" }} />
          {/* asas de brasa (ancestral) */}
          {st >= 4 && [-1, 1].map((s) => (
            <path key={s} d={`M50 52 Q ${50 + s * 34} 22 ${50 + s * 38} 46 Q ${50 + s * 24} 44 50 60 Z`} fill="rgb(242 154 74 / 0.45)" stroke="#FFD08A" strokeWidth="0.8" />
          ))}
          {/* corpo */}
          <ellipse cx="50" cy="66" rx={16 + st * 3} ry={13 + st * 2} fill="url(#ember)" />
          {/* patinhas (jovem+) */}
          {st >= 2 && [38, 62].map((x) => <ellipse key={x} cx={x} cy={79 + st} rx="5" ry="3" fill="#8E3B22" />)}
          {/* cabeça */}
          <circle cx="50" cy={48 - st} r={13 + st * 1.5} fill="url(#ember)" />
          {/* crista de chama (adulto+) */}
          {st >= 3 && (
            <path d={`M42 ${36 - st} Q 44 ${24 - st} 50 ${20 - st} Q 52 ${28 - st} 58 ${24 - st} Q 58 ${32 - st} 56 ${36 - st} Z`} fill="#FFD08A"
              style={{ transformOrigin: `50px ${36 - st}px`, animation: "nx-flicker 1.4s ease-in-out infinite" }} />
          )}
          {/* olhos */}
          {asleep ? (
            [44, 56].map((x) => <path key={x} d={`M${x - 3} ${48 - st} q3 2 6 0`} stroke="#3A1A10" strokeWidth="1.6" fill="none" strokeLinecap="round" />)
          ) : (
            [44, 56].map((x) => (
              <g key={x}>
                <ellipse cx={x} cy={47 - st} rx="2.6" ry={sad ? 2.2 : 3.2} fill="#2A120B" />
                <circle cx={x + 0.9} cy={46 - st} r="0.9" fill="#FFF6E0" />
              </g>
            ))
          )}
          {sad && <path d={`M46 ${55 - st} q4 -3 8 0`} stroke="#3A1A10" strokeWidth="1.3" fill="none" />}
          {pet.mood === "radiante" && <path d={`M46 ${54 - st} q4 3 8 0`} stroke="#3A1A10" strokeWidth="1.3" fill="none" />}
        </g>
      )}
    </svg>
  );
}

// ── Mundos ───────────────────────────────────────────────────────

const WORLDS: Array<{ to: string; sigil: string; title: string; sub: string }> = [
  { to: "/m/mapa", sigil: "✥", title: "Mapa da vida", sub: "Regiões que ganham cor" },
  { to: "/m/sombras", sigil: "☗", title: "Exército", sub: "Hábitos que viram sombras" },
  { to: "/m/chefes", sigil: "☠", title: "Chefes reais", sub: "Problemas grandes, em golpes" },
  { to: "/m/replay", sigil: "❡", title: "Replay do mês", sub: "Seu capítulo, em capa" },
  { to: "/m/foco", sigil: "◎", title: "Modo foco", sub: "Silêncio, trilha e XP" },
  { to: "/m/cofre", sigil: "⛁", title: "Cofre", sub: "Finanças que dão XP" },
];

export function Worlds(): JSX.Element {
  return (
    <NxSection eyebrow="Explorar" title="Mundos" id="mundos">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
        {WORLDS.map((w, i) => (
          <motion.div key={w.to} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: i * 0.04, ease: EASE }}>
            <Link to={w.to} className="nx-card" style={{ display: "block", padding: "16px 14px", textDecoration: "none", color: "inherit", minHeight: 108 }}>
              <span className="nx-gold-text" style={{ fontSize: 26, fontFamily: "var(--nx-serif)" }}>{w.sigil}</span>
              <div className="nx-serif" style={{ fontSize: 19, lineHeight: 1.1, marginTop: 6 }}>{w.title}</div>
              <div className="nx-faint" style={{ fontSize: 11.5, marginTop: 3 }}>{w.sub}</div>
            </Link>
          </motion.div>
        ))}
      </div>
    </NxSection>
  );
}
