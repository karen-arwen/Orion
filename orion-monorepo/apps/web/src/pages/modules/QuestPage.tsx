import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Flame, Lock, Palette as PaletteIcon, Sparkles } from "lucide-react";
import type { GameProfile, GameQuest, StatKey } from "@orion/types";
import { useQuestBoard, useToggleQuest } from "../../hooks/modules/useQuest.js";
import { Lumi, LumiSays } from "../../components/nexus/Lumi.js";
import { Medallion, SoundButton } from "../../components/nexus/SystemLayer.js";
import { RARITY_LABEL, STAT_META, STAT_ORDER } from "../../lib/game.js";
import { lumiPoke, lumiSay } from "../../lib/lumiVoice.js";
import { AwakeningCard, GateCard, Sanctuary, Worlds, useLumiAura } from "../../components/nexus/JarvisCards.js";
import { PALETTES, useThemeStore } from "../../stores/theme.store.js";
import { CompanionCard } from "../../components/nexus/CompanionCard.js";
import { LumiAsks } from "../../components/nexus/LumiAsks.js";
import { WeeklyCard } from "../../components/nexus/WeeklyCard.js";
import { DungeonCard, HunterAvatar, SkillTree, SocialPanel } from "../../components/nexus/GameExtras.js";
import { ShareSheet } from "../../components/nexus/ShareCards.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Missões
   Hábitos e tarefas do NEXUS viram missões. Concluir aqui marca o hábito
   ou fecha a tarefa — e vice-versa.
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;

export function QuestPage(): JSX.Element {
  const { data, isLoading, error, refetch } = useQuestBoard();

  return (
    <div className="nx-root">
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 18px calc(120px + var(--nx-safe-bottom))" }}>
        <TopBar />
        {isLoading && <Skeleton />}
        {error && !data && (
          <div className="nx-card" style={{ padding: 24, textAlign: "center", marginTop: 40 }}>
            <p className="nx-serif" style={{ fontSize: 22, margin: "0 0 6px" }}>O Sistema não respondeu.</p>
            <p className="nx-muted" style={{ fontSize: 13, margin: "0 0 16px" }}>
              {error instanceof Error ? error.message : "Verifique se a API está rodando."}
            </p>
            <button type="button" className="nx-btn" onClick={() => void refetch()}>Tentar de novo</button>
          </div>
        )}
        {data && (
          <>
            <Hero profile={data.profile} quests={data.quests} />
            {data.gate && <GateCard gate={data.gate} />}
            <JumpNav />
            <Quests quests={data.quests} profile={data.profile} />
            <Worlds />
            <LumiAsks />
            <CompanionCard />
            <WeeklyCard />
            {data.dungeon && <DungeonCard dungeon={data.dungeon} />}
            <Stats stats={data.profile.stats} />
            {data.awakening
              ? <AwakeningCard awakening={data.awakening} profile={data.profile} />
              : data.profile.hunterClass && <HunterAvatar profile={data.profile} />}
            <Sanctuary />
            {data.profile.skills && <SkillTree skills={data.profile.skills} />}
            <Achievements profile={data.profile} />
            <SocialPanel />
            <Appearance />
          </>
        )}
      </div>
    </div>
  );
}

// ── Topo ─────────────────────────────────────────────────────────

function TopBar(): JSX.Element {
  return (
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
      <Link to="/" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar">
        <ArrowLeft size={18} />
      </Link>
      <span className="nx-eyebrow" style={{ letterSpacing: "0.5em" }}>NEXUS</span>
      <span style={{ display: "flex", gap: 8 }}>
        <SoundButton />
        <a href="#aparencia" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Aparência">
          <PaletteIcon size={17} />
        </a>
      </span>
    </header>
  );
}

function Hero({ profile, quests }: { profile: GameProfile; quests: GameQuest[] }): JSX.Element {
  const pct = Math.round(profile.progress * 100);
  const aura = useLumiAura();
  const [poke, setPoke] = useState<string | null>(null);
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: EASE }}
      style={{ textAlign: "center", padding: "8px 0 4px" }}
    >
      <Lumi rank={profile.rank} size={176} aura={aura} mood={profile.today.completed > 0 ? "happy" : "idle"} style={{ margin: "0 auto" }}
        onPoke={(n) => setPoke(lumiPoke(profile.rank, n + Math.floor(Date.now() / 60_000)))} />

      <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginTop: 4 }}>
        <RankBadge rank={profile.rank} />
        <span className="nx-serif" style={{ fontSize: 20, fontStyle: "italic", color: "rgb(var(--nx-muted))" }}>{profile.title}</span>
      </div>

      <h1 className="nx-display" style={{ fontSize: "clamp(48px, 12vw, 68px)", margin: "6px 0 14px" }}>
        Nível <span className="nx-gold-text">{profile.level}</span>
      </h1>

      <div style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="nx-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do nível">
          <i style={{ width: `${Math.max(2, pct)}%` }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 12 }} className="nx-muted">
          <span>{profile.xpIntoLevel.toLocaleString("pt-BR")} / {profile.xpForNext.toLocaleString("pt-BR")} XP</span>
          <span>
            {profile.nextRank ? `Rank ${profile.nextRank.rank} no nível ${profile.nextRank.level}` : "Rank máximo"}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        <span className={`nx-chip ${profile.streak.activeToday ? "nx-chip-gold" : ""}`}>
          <Flame size={12} /> {profile.streak.current} {profile.streak.current === 1 ? "dia" : "dias"}
        </span>
        {profile.multiplier > 1 && <span className="nx-chip nx-chip-gold"><Sparkles size={12} /> ×{profile.multiplier.toFixed(2)} XP</span>}
        <span className="nx-chip">Hoje · {profile.today.completed}/{profile.today.total}</span>
        <span className="nx-chip">{profile.totalXp.toLocaleString("pt-BR")} XP total</span>
      </div>

      {profile.hunterClass && (
        <div style={{ marginTop: 14, display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
          <a href="#avatar" className="nx-chip nx-chip-gold" style={{ textDecoration: "none" }}>
            {profile.hunterClass.sigil} {profile.hunterClass.name}
          </a>
          <ShareSheet profile={profile} quests={quests} />
        </div>
      )}

      <div style={{ maxWidth: 460, margin: "18px auto 0", textAlign: "left" }}>
        <LumiSays>
          {poke ?? lumiSay({
            rank: profile.rank,
            hour: new Date().getHours(),
            done: profile.today.completed,
            total: profile.today.total,
            streak: profile.streak.current,
            activeToday: profile.streak.activeToday,
          })}
        </LumiSays>
      </div>
    </motion.section>
  );
}

function RankBadge({ rank }: { rank: string }): JSX.Element {
  return (
    <span
      className="nx-frame"
      style={{
        display: "inline-grid", placeItems: "center", minWidth: 34, height: 30, padding: "0 9px",
        fontFamily: "var(--nx-serif)", fontWeight: 700, fontSize: 18, letterSpacing: "0.06em",
        color: "rgb(var(--nx-gold-hi))", background: "rgb(var(--nx-gold) / 0.08)",
      }}
    >
      {rank}
    </span>
  );
}

/** Atalhos para as seções da página. */
function JumpNav(): JSX.Element {
  const items: Array<[string, string]> = [
    ["#missoes", "Missões"], ["#mundos", "Mundos"], ["#semana", "Semana"], ["#dungeon", "Dungeon"], ["#avatar", "Despertar"],
    ["#santuario", "Santuário"], ["#arvore", "Árvore"], ["#conquistas", "Conquistas"], ["#amigos", "Amigos"],
  ];
  return (
    <nav aria-label="Seções" style={{ display: "flex", gap: 6, overflowX: "auto", margin: "22px -18px 0", padding: "2px 18px", scrollbarWidth: "none" }}>
      {items.map(([href, label]) => (
        <a key={href} href={href} className="nx-chip" style={{ textDecoration: "none", whiteSpace: "nowrap", flexShrink: 0 }}>{label}</a>
      ))}
    </nav>
  );
}

// ── Missões ──────────────────────────────────────────────────────

function Quests({ quests, profile }: { quests: GameQuest[]; profile: GameProfile }): JSX.Element {
  const system = quests.find((q) => q.type === "system");
  const rituals = quests.filter((q) => q.source?.type === "habit");
  const missions = quests.filter((q) => q.source?.type === "task");
  const doneNonSystem = quests.filter((q) => q.type !== "system" && q.completed).length;

  return (
    <Section eyebrow="Hoje" title="Missões" id="missoes">
      {system && <SystemQuest quest={system} progress={Math.min(doneNonSystem, 3)} />}

      {rituals.length === 0 && missions.length === 0 ? (
        <div className="nx-card" style={{ padding: 22, textAlign: "center" }}>
          <p className="nx-serif" style={{ fontSize: 21, margin: "0 0 6px" }}>Nenhuma missão por enquanto.</p>
          <p className="nx-muted" style={{ fontSize: 13.5, margin: "0 0 16px" }}>
            Seus hábitos viram rituais diários, e as tarefas do dia viram missões.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <Link to="/m/habits" className="nx-btn nx-btn-gold">Criar hábito</Link>
            <Link to="/m/life" className="nx-btn">Criar tarefa</Link>
          </div>
        </div>
      ) : (
        <>
          {rituals.length > 0 && <QuestGroup label="Rituais" quests={rituals} multiplier={profile.multiplier} />}
          {missions.length > 0 && <QuestGroup label="Missões" quests={missions} multiplier={profile.multiplier} />}
        </>
      )}
    </Section>
  );
}

function SystemQuest({ quest, progress }: { quest: GameQuest; progress: number }): JSX.Element {
  return (
    <div className="nx-frame" style={{ padding: "16px 18px", marginBottom: 16, background: "linear-gradient(180deg, rgb(var(--nx-gold) / 0.07), transparent)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div className="nx-eyebrow" style={{ fontSize: 9.5, marginBottom: 4 }}>[ Sistema ]</div>
          <div className="nx-serif" style={{ fontSize: 22, lineHeight: 1.1 }}>{quest.title}</div>
          <div className="nx-muted" style={{ fontSize: 13, marginTop: 2 }}>{quest.description}</div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div className="nx-display nx-gold-text" style={{ fontSize: 30 }}>{quest.completed ? "✓" : `${progress}/3`}</div>
          <div className="nx-faint" style={{ fontSize: 11 }}>+{quest.xpReward} XP</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="nx-progress" style={{ flex: 1, height: 4 }}>
            <i style={{ width: i < progress || quest.completed ? "100%" : "0%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function QuestGroup({ label, quests, multiplier }: { label: string; quests: GameQuest[]; multiplier: number }): JSX.Element {
  // pendentes primeiro; ordem estável dentro de cada grupo
  const sorted = useMemo(() => [...quests].sort((a, b) => Number(a.completed) - Number(b.completed)), [quests]);
  return (
    <div style={{ marginBottom: 18 }}>
      <div className="nx-faint" style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", margin: "4px 4px 10px" }}>
        {label}
      </div>
      <motion.ul layout style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
        <AnimatePresence initial={false}>
          {sorted.map((q, i) => <QuestCard key={q.id} quest={q} index={i} multiplier={multiplier} />)}
        </AnimatePresence>
      </motion.ul>
    </div>
  );
}

function QuestCard({ quest, index, multiplier }: { quest: GameQuest; index: number; multiplier: number }): JSX.Element {
  const toggle = useToggleQuest();
  const [burst, setBurst] = useState(0);
  const meta = STAT_META[quest.stat];
  const Icon = meta.icon;
  const xp = Math.round(quest.xpReward * multiplier);

  const onToggle = (): void => {
    if (toggle.isPending) return;
    const completed = !quest.completed;
    if (completed) {
      setBurst((b) => b + 1);
      navigator.vibrate?.(12);
    }
    toggle.mutate({ id: quest.id, completed });
  };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.45, delay: Math.min(index, 8) * 0.04, ease: EASE }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={quest.completed}
        className="nx-card"
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", textAlign: "left",
          cursor: "pointer", color: "inherit", font: "inherit", minHeight: 64,
          borderColor: quest.completed ? "rgb(var(--nx-gold) / 0.3)" : undefined,
          transition: "border-color .3s, opacity .3s",
          opacity: quest.completed ? 0.72 : 1,
        }}
      >
        <span style={{ position: "relative", flexShrink: 0 }}>
          <motion.span
            animate={quest.completed ? { scale: [1, 1.25, 1] } : { scale: 1 }}
            transition={{ duration: 0.45, ease: EASE }}
            style={{
              width: 30, height: 30, borderRadius: "50%", display: "grid", placeItems: "center",
              border: `1.5px solid rgb(var(--nx-gold) / ${quest.completed ? 0 : 0.5})`,
              background: quest.completed
                ? "radial-gradient(circle at 35% 30%, rgb(var(--nx-gold-hi)), rgb(var(--nx-gold)) 60%, rgb(var(--nx-gold-lo)))"
                : "transparent",
              boxShadow: quest.completed ? "0 0 16px rgb(var(--nx-gold) / 0.5)" : "none",
              color: "rgb(var(--nx-bg))",
            }}
          >
            {quest.completed && <Check size={16} strokeWidth={3} />}
          </motion.span>
          <Burst key={burst} active={burst > 0} />
        </span>

        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="nx-serif" style={{
            display: "block", fontSize: 19, lineHeight: 1.2,
            textDecoration: quest.completed ? "line-through" : "none",
            textDecorationColor: "rgb(var(--nx-gold) / 0.6)",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {quest.title}
          </span>
          <span className="nx-muted" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginTop: 3 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Icon size={12} /> {meta.label}</span>
            <span className="nx-faint">·</span>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{quest.description}</span>
          </span>
        </span>

        <span className="nx-serif" style={{ flexShrink: 0, fontSize: 17, fontWeight: 600, color: quest.completed ? "rgb(var(--nx-muted))" : "rgb(var(--nx-gold-hi))" }}>
          +{xp}
        </span>
      </button>
    </motion.li>
  );
}

/** Pequena explosão de partículas douradas ao concluir. */
function Burst({ active }: { active: boolean }): JSX.Element | null {
  if (!active) return null;
  return (
    <span aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * 26, y: Math.sin(a) * 26, opacity: 0, scale: 0.3 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            style={{
              position: "absolute", left: 13, top: 13, width: 4, height: 4, borderRadius: 9,
              background: "rgb(var(--nx-gold-hi))", boxShadow: "0 0 8px rgb(var(--nx-gold))",
            }}
          />
        );
      })}
    </span>
  );
}

// ── Atributos ────────────────────────────────────────────────────

function Stats({ stats }: { stats: Record<StatKey, number> }): JSX.Element {
  return (
    <Section eyebrow="Atributos" title="Status">
      <div className="nx-card" style={{ padding: 18, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}>
        <Radar stats={stats} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
          {STAT_ORDER.map((k) => {
            const { label, icon: Icon } = STAT_META[k];
            return (
              <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 12, background: "rgb(var(--nx-raised) / 0.35)" }}>
                <Icon size={15} style={{ color: "rgb(var(--nx-gold))" }} />
                <span style={{ flex: 1, fontSize: 13 }}>{label}</span>
                <span className="nx-serif" style={{ fontSize: 20, fontWeight: 600 }}>{stats[k]}</span>
              </div>
            );
          })}
        </div>
      </div>
    </Section>
  );
}

/** Radar hexagonal dos 6 atributos. A escala acompanha o maior valor. */
function Radar({ stats }: { stats: Record<StatKey, number> }): JSX.Element {
  const S = 240;
  const C = S / 2;
  const R = 86;
  const max = Math.max(20, ...Object.values(stats)) * 1.1;
  const pt = (i: number, r: number): [number, number] => {
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r];
  };
  const poly = (r: (i: number) => number): string => STAT_ORDER.map((_, i) => pt(i, r(i)).join(",")).join(" ");
  const shape = poly((i) => (stats[STAT_ORDER[i]!] / max) * R);

  return (
    <svg viewBox={`0 0 ${S} ${S}`} style={{ width: "min(280px, 100%)", margin: "0 auto", display: "block", overflow: "visible" }} aria-label="Radar de atributos">
      {[0.33, 0.66, 1].map((f) => (
        <polygon key={f} points={poly(() => R * f)} fill="none" stroke="rgb(var(--nx-gold) / 0.14)" strokeWidth={1} />
      ))}
      {STAT_ORDER.map((_, i) => {
        const [x, y] = pt(i, R);
        return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="rgb(var(--nx-gold) / 0.1)" />;
      })}
      <motion.polygon
        points={shape}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1, ease: EASE }}
        style={{ transformOrigin: "50% 50%", transformBox: "view-box" }}
        fill="rgb(var(--nx-gold) / 0.18)"
        stroke="rgb(var(--nx-gold-hi))"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      {STAT_ORDER.map((k, i) => {
        const [x, y] = pt(i, R + 20);
        return (
          <text key={k} x={x} y={y} textAnchor="middle" dominantBaseline="middle"
            style={{ fontFamily: "var(--nx-sans)", fontSize: 9.5, fontWeight: 700, letterSpacing: "0.12em", fill: "rgb(var(--nx-muted))", textTransform: "uppercase" }}>
            {STAT_META[k].label.toUpperCase()}
          </text>
        );
      })}
    </svg>
  );
}

// ── Conquistas ───────────────────────────────────────────────────

function Achievements({ profile }: { profile: GameProfile }): JSX.Element {
  const unlocked = profile.achievements.filter((a) => a.unlockedAt).length;
  return (
    <Section eyebrow={`${unlocked} de ${profile.achievements.length}`} title="Conquistas" id="conquistas">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 10 }}>
        {profile.achievements.map((a, i) => {
          const locked = !a.unlockedAt;
          return (
            <motion.div
              key={a.slug}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.3 + Math.min(i, 12) * 0.03, ease: EASE }}
              className="nx-card"
              title={a.description}
              style={{ padding: "14px 10px 12px", textAlign: "center", opacity: locked ? 0.55 : 1 }}
            >
              <Medallion icon={locked ? "" : a.icon} size={48} locked={locked} />
              {locked && <Lock size={12} style={{ marginTop: -30, marginBottom: 18, color: "rgb(var(--nx-faint))" }} />}
              <div className="nx-serif" style={{ fontSize: 15, lineHeight: 1.15, marginTop: 8 }}>{a.title}</div>
              <div className="nx-faint" style={{ fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 4 }}>
                {RARITY_LABEL[a.rarity]}
              </div>
            </motion.div>
          );
        })}
      </div>
    </Section>
  );
}

// ── Aparência ────────────────────────────────────────────────────

function Appearance(): JSX.Element {
  const { palette, setPalette } = useThemeStore();
  return (
    <Section eyebrow="Aparência" title="Paleta" id="aparencia">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
        {PALETTES.map((p) => {
          const active = p.id === palette;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPalette(p.id)}
              aria-pressed={active}
              className="nx-card"
              style={{
                display: "flex", alignItems: "center", gap: 12, padding: 14, cursor: "pointer", color: "inherit", font: "inherit",
                borderColor: active ? "rgb(var(--nx-gold) / 0.6)" : undefined,
                boxShadow: active ? "0 0 0 1px rgb(var(--nx-gold) / 0.3), 0 10px 30px -18px rgb(var(--nx-gold) / 0.6)" : undefined,
              }}
            >
              <span style={{ display: "flex" }}>
                {p.swatch.map((c, i) => (
                  <span key={c} style={{ width: 22, height: 22, borderRadius: "50%", background: c, marginLeft: i ? -7 : 0, border: "1.5px solid rgb(var(--nx-bg))" }} />
                ))}
              </span>
              <span className="nx-serif" style={{ fontSize: 18, flex: 1, textAlign: "left" }}>{p.name}</span>
              {active && <Check size={16} style={{ color: "rgb(var(--nx-gold))" }} />}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

// ── Utilitários ──────────────────────────────────────────────────

function Section({ eyebrow, title, id, children }: { eyebrow: string; title: string; id?: string; children: React.ReactNode }): JSX.Element {
  return (
    <section id={id} style={{ marginTop: 36, scrollMarginTop: 20 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "0 4px 14px" }}>
        <h2 className="nx-display" style={{ fontSize: 32, margin: 0 }}>{title}</h2>
        <span className="nx-eyebrow">{eyebrow}</span>
      </div>
      {children}
    </section>
  );
}

function Skeleton(): JSX.Element {
  return (
    <div style={{ display: "grid", gap: 12, marginTop: 24 }} aria-busy="true" aria-label="Carregando">
      <div style={{ width: 160, height: 160, borderRadius: "50%", margin: "0 auto 12px", background: "radial-gradient(circle, rgb(var(--nx-gold) / 0.2), transparent 70%)", animation: "nx-breathe 2.4s ease-in-out infinite" }} />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="nx-card" style={{ height: 64, opacity: 0.6 - i * 0.1 }} />
      ))}
    </div>
  );
}
