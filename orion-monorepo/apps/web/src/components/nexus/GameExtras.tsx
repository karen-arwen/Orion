import { useState } from "react";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Crown, Lock, Share2, Swords, UserPlus, Users, X } from "lucide-react";
import type { GameDungeon, GameProfile, GameSocial, SkillBranch } from "@orion/types";
import { api } from "../../lib/api.js";
import { STAT_META } from "../../lib/game.js";
import { Lumi } from "./Lumi.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · camada de jogo 2
   Avatar (classe que evolui) · Dungeon semanal · Skill tree ·
   Amigos + raid em grupo · Card para compartilhar
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;

export function NxSection({ eyebrow, title, id, children }: { eyebrow: string; title: string; id?: string; children: React.ReactNode }): JSX.Element {
  return (
    <section id={id} style={{ marginTop: 36, scrollMarginTop: 20 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, margin: "0 4px 14px" }}>
        <h2 className="nx-display" style={{ fontSize: 32, margin: 0 }}>{title}</h2>
        <span className="nx-eyebrow" style={{ textAlign: "right" }}>{eyebrow}</span>
      </div>
      {children}
    </section>
  );
}

const TIER_LABEL = ["", "Iniciante", "Desperto", "Veterano", "Mestre", "Lendário"];

// ── Avatar / classe ──────────────────────────────────────────────

export function HunterAvatar({ profile }: { profile: GameProfile }): JSX.Element {
  const c = profile.hunterClass;
  const P = STAT_META[c.primary];
  const S = STAT_META[c.secondary];
  return (
    <NxSection eyebrow={`Tier ${c.tier} · ${TIER_LABEL[c.tier]}`} title="Avatar" id="avatar">
      <div className="nx-card nx-frame" style={{ padding: 20, display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 18, alignItems: "center" }}>
        <div style={{ position: "relative", width: 112, height: 112 }}>
          <Lumi rank={profile.rank} size={112} />
          <span
            aria-hidden
            style={{
              position: "absolute", right: -4, bottom: -2, width: 40, height: 40, borderRadius: 999,
              display: "grid", placeItems: "center", fontSize: 20,
              color: "rgb(var(--nx-bg))",
              background: "radial-gradient(circle at 35% 30%, rgb(var(--nx-gold-hi)), rgb(var(--nx-gold)) 60%, rgb(var(--nx-gold-lo)))",
              boxShadow: "0 0 0 3px rgb(var(--nx-surface)), 0 6px 18px rgb(var(--nx-gold) / 0.35)",
            }}
          >
            {c.sigil}
          </span>
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="nx-eyebrow">Classe</div>
          <div className="nx-display nx-gold-text" style={{ fontSize: 30, lineHeight: 1.05, margin: "2px 0 4px" }}>{c.name}</div>
          <p className="nx-serif" style={{ fontStyle: "italic", fontSize: 17, margin: "0 0 10px", color: "rgb(var(--nx-muted))" }}>{c.motto}</p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <span className="nx-chip nx-chip-gold"><P.icon size={12} /> {P.label}</span>
            <span className="nx-chip"><S.icon size={12} /> {S.label}</span>
          </div>
          <div style={{ display: "flex", gap: 4, marginTop: 12 }} aria-label={`Tier ${c.tier} de 5`}>
            {[1, 2, 3, 4, 5].map((t) => (
              <i key={t} style={{ flex: 1, height: 4, borderRadius: 4, background: t <= c.tier ? "rgb(var(--nx-gold))" : "rgb(var(--nx-raised))" }} />
            ))}
          </div>
          <p className="nx-faint" style={{ fontSize: 12, margin: "8px 0 0" }}>A classe muda conforme seus dois atributos mais fortes. O tier sobe com eles.</p>
        </div>
      </div>
    </NxSection>
  );
}

// ── Dungeon semanal ──────────────────────────────────────────────

export function DungeonCard({ dungeon }: { dungeon: GameDungeon }): JSX.Element {
  const W = STAT_META[dungeon.weakness];
  const hpPct = Math.round(dungeon.hpLeft * 100);
  const phase = dungeon.defeated ? "Derrotado" : hpPct > 66 ? "Intacto" : hpPct > 33 ? "Ferido" : "Cambaleando";
  return (
    <NxSection eyebrow={`Semana de ${dungeon.week.slice(8, 10)}/${dungeon.week.slice(5, 7)}`} title="Dungeon" id="dungeon">
      <div
        className="nx-card"
        style={{
          padding: 20, position: "relative", overflow: "hidden",
          background: dungeon.defeated
            ? undefined
            : "radial-gradient(120% 90% at 85% 0%, rgb(var(--nx-accent) / 0.35), transparent 60%), rgb(var(--nx-surface) / 0.7)",
        }}
      >
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <motion.div
            aria-hidden
            animate={dungeon.defeated ? { rotate: 0, opacity: 0.45 } : { y: [0, -4, 0] }}
            transition={dungeon.defeated ? { duration: 0.4 } : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            style={{
              width: 76, height: 76, borderRadius: 22, flexShrink: 0, display: "grid", placeItems: "center", fontSize: 36,
              color: "rgb(var(--nx-text))",
              background: "radial-gradient(circle at 40% 35%, rgb(var(--nx-danger) / 0.55), rgb(var(--nx-bg)) 75%)",
              border: "1px solid rgb(var(--nx-danger) / 0.4)",
              boxShadow: dungeon.defeated ? undefined : "0 0 30px rgb(var(--nx-danger) / 0.3)",
              filter: dungeon.defeated ? "grayscale(1)" : undefined,
            }}
          >
            {dungeon.icon}
          </motion.div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="nx-eyebrow" style={{ color: "rgb(var(--nx-danger))" }}>Chefe da semana · {phase}</div>
            <div className="nx-display" style={{ fontSize: 28, lineHeight: 1.05, margin: "2px 0" }}>{dungeon.name}</div>
            <div className="nx-serif" style={{ fontStyle: "italic", fontSize: 16, color: "rgb(var(--nx-muted))" }}>{dungeon.epithet}</div>
          </div>
        </div>

        <p className="nx-muted" style={{ fontSize: 13, margin: "14px 0 12px" }}>{dungeon.lore}</p>

        <div className="nx-progress" role="progressbar" aria-label="Vida do chefe" aria-valuenow={hpPct} aria-valuemin={0} aria-valuemax={100}
          style={{ height: 10 }}>
          <i style={{ width: `${hpPct}%`, background: "linear-gradient(90deg, rgb(var(--nx-danger)), rgb(var(--nx-accent)))" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 8 }} className="nx-muted">
          <span>{Math.max(0, dungeon.hp - dungeon.damage).toLocaleString("pt-BR")} / {dungeon.hp.toLocaleString("pt-BR")} HP</span>
          <span>{dungeon.damage.toLocaleString("pt-BR")} de dano</span>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <span className="nx-chip"><W.icon size={12} /> Fraqueza: {W.label} (dano ×2)</span>
          <span className={`nx-chip ${dungeon.defeated ? "nx-chip-gold" : ""}`}>
            {dungeon.defeated ? <><Check size={12} /> Espólio coletado</> : <><Swords size={12} /> Espólio: +{dungeon.reward} XP</>}
          </span>
          {dungeon.defeatedCount > 0 && <span className="nx-chip"><Crown size={12} /> {dungeon.defeatedCount} chefe(s) no total</span>}
        </div>
        <p className="nx-faint" style={{ fontSize: 12, margin: "12px 0 0" }}>
          Cada XP de missão nesta semana vira dano. Um novo chefe aparece toda segunda.
        </p>
      </div>
    </NxSection>
  );
}

// ── Skill tree ───────────────────────────────────────────────────

export function SkillTree({ skills }: { skills: SkillBranch[] }): JSX.Element {
  const unlocked = skills.reduce((s, b) => s + b.nodes.filter((n) => n.unlocked).length, 0);
  const total = skills.reduce((s, b) => s + b.nodes.length, 0);
  return (
    <NxSection eyebrow={`${unlocked} de ${total} habilidades`} title="Árvore" id="arvore">
      <div style={{ display: "grid", gap: 10 }}>
        {skills.map((b, bi) => {
          const M = STAT_META[b.stat];
          const next = b.nodes.find((n) => !n.unlocked);
          return (
            <motion.div
              key={b.stat}
              className="nx-card"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: bi * 0.05, ease: EASE }}
              style={{ padding: "14px 16px" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <M.icon size={16} style={{ color: "rgb(var(--nx-gold))" }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{b.label}</div>
                  <div className="nx-faint" style={{ fontSize: 11.5 }}>{b.description}</div>
                </div>
                <span className="nx-serif" style={{ fontSize: 22, fontWeight: 600 }}>{b.value}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 6, position: "relative" }}>
                {b.nodes.map((n) => (
                  <div
                    key={n.tier}
                    title={n.unlocked ? n.name : `${n.name} · requer ${b.label} ${n.requires}`}
                    style={{
                      padding: "9px 6px", borderRadius: 12, textAlign: "center", minWidth: 0,
                      background: n.unlocked ? "rgb(var(--nx-gold) / 0.12)" : "rgb(var(--nx-raised) / 0.35)",
                      border: `1px solid rgb(var(--nx-gold) / ${n.unlocked ? 0.45 : 0.08})`,
                      color: n.unlocked ? "rgb(var(--nx-gold-hi))" : "rgb(var(--nx-faint))",
                    }}
                  >
                    <div style={{ fontSize: 11, display: "flex", justifyContent: "center", gap: 4, alignItems: "center", opacity: 0.85 }}>
                      {n.unlocked ? <Check size={11} /> : <Lock size={10} />} {n.requires}
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 600, marginTop: 3, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis" }}>{n.name}</div>
                  </div>
                ))}
              </div>
              {next && (
                <div className="nx-faint" style={{ fontSize: 11.5, marginTop: 8 }}>
                  Próxima: <b style={{ color: "rgb(var(--nx-muted))" }}>{next.name}</b> em {b.label} {next.requires} (faltam {next.requires - b.value})
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </NxSection>
  );
}

// ── Amigos + raid ────────────────────────────────────────────────

const SOCIAL_KEY = ["quest", "social"] as const;

export function SocialPanel(): JSX.Element {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: SOCIAL_KEY, queryFn: () => api.quest.social(), staleTime: 30_000 });
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const add = useMutation({
    mutationFn: (c: string) => api.quest.addFriend(c),
    onSuccess: () => { setCode(""); void qc.invalidateQueries({ queryKey: SOCIAL_KEY }); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.quest.removeFriend(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: SOCIAL_KEY }),
  });

  const copy = async (s: GameSocial): Promise<void> => {
    const text = `Bora evoluir junto no NEXUS? Meu código de amigo: ${s.myCode}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(s.myCode); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    } catch { /* cancelado */ }
  };

  return (
    <NxSection eyebrow="Ranking da semana" title="Amigos" id="amigos">
      {isLoading && <div className="nx-card" style={{ height: 120, opacity: 0.5 }} />}
      {error && !data && <div className="nx-card nx-muted" style={{ padding: 16, fontSize: 13 }}>Não consegui carregar seus amigos agora.</div>}
      {data && (
        <div style={{ display: "grid", gap: 10 }}>
          <div className="nx-card" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div className="nx-eyebrow">Seu código</div>
              <div className="nx-serif nx-gold-text" style={{ fontSize: 28, fontWeight: 700, letterSpacing: "0.12em" }}>{data.myCode}</div>
            </div>
            <button type="button" className="nx-btn" onClick={() => void copy(data)}>
              {copied ? <><Check size={15} /> Copiado</> : <><Copy size={15} /> Convidar</>}
            </button>
          </div>

          <form
            className="nx-card"
            style={{ padding: 12, display: "flex", gap: 8 }}
            onSubmit={(e) => { e.preventDefault(); if (code.trim()) add.mutate(code.trim()); }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABCD-2345"
              aria-label="Código do amigo"
              maxLength={12}
              style={{
                flex: 1, minWidth: 0, background: "rgb(var(--nx-bg) / 0.6)", border: "1px solid rgb(var(--nx-gold) / 0.18)",
                borderRadius: 12, padding: "10px 12px", color: "rgb(var(--nx-text))", fontFamily: "var(--nx-sans)",
                fontSize: 15, letterSpacing: "0.08em", outline: "none",
              }}
            />
            <button type="submit" className="nx-btn nx-btn-gold" disabled={add.isPending || !code.trim()}>
              <UserPlus size={15} /> Adicionar
            </button>
          </form>
          {add.error && <div style={{ fontSize: 12.5, color: "rgb(var(--nx-danger))", margin: "-4px 6px 0" }}>{add.error instanceof Error ? add.error.message : "Não deu certo."}</div>}

          <RaidCard raid={data.raid} />

          <ol className="nx-card" style={{ listStyle: "none", margin: 0, padding: 6 }}>
            {data.friends.map((f, i) => (
              <li key={f.userId} style={{
                display: "grid", gridTemplateColumns: "28px 36px minmax(0,1fr) auto auto", alignItems: "center", gap: 10,
                padding: "10px 10px", borderRadius: 12, background: f.isMe ? "rgb(var(--nx-gold) / 0.07)" : undefined,
              }}>
                <span className="nx-serif" style={{ fontSize: 20, fontWeight: 700, color: i === 0 ? "rgb(var(--nx-gold-hi))" : "rgb(var(--nx-faint))", textAlign: "center" }}>{i + 1}</span>
                <span aria-hidden style={{
                  width: 36, height: 36, borderRadius: 999, display: "grid", placeItems: "center", fontSize: 16,
                  background: "rgb(var(--nx-raised))", border: "1px solid rgb(var(--nx-gold) / 0.25)", color: "rgb(var(--nx-gold))",
                }}>{f.classSigil}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {f.name}{f.isMe && <span className="nx-faint" style={{ fontWeight: 500 }}> · você</span>}
                  </div>
                  <div className="nx-faint" style={{ fontSize: 11.5 }}>Rank {f.rank} · Nv {f.level} · {f.className} · 🔥{f.streak}</div>
                </div>
                <span className="nx-serif" style={{ fontSize: 18, fontWeight: 600 }}>{f.weekXp.toLocaleString("pt-BR")}<span className="nx-faint" style={{ fontSize: 11 }}> XP</span></span>
                {f.isMe ? <span style={{ width: 28 }} /> : (
                  <button type="button" aria-label={`Remover ${f.name}`} title="Remover amigo"
                    onClick={() => { if (confirm(`Remover ${f.name} dos seus amigos?`)) remove.mutate(f.userId); }}
                    style={{ width: 28, height: 28, borderRadius: 999, border: "none", background: "transparent", color: "rgb(var(--nx-faint))", cursor: "pointer", display: "grid", placeItems: "center" }}>
                    <X size={14} />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {data.friends.length === 1 && (
            <p className="nx-faint" style={{ fontSize: 12.5, textAlign: "center", margin: "2px 0 0" }}>
              Convide alguém com o seu código para competir no ranking e fazer raids juntos.
            </p>
          )}
        </div>
      )}
    </NxSection>
  );
}

function RaidCard({ raid }: { raid: GameSocial["raid"] }): JSX.Element {
  const pct = Math.round((raid.progress / Math.max(1, raid.target)) * 100);
  const solo = raid.members < 2;
  return (
    <div className="nx-card" style={{ padding: 16, opacity: solo ? 0.7 : 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Users size={16} style={{ color: "rgb(var(--nx-gold))" }} />
        <b style={{ fontSize: 14, flex: 1 }}>Raid em grupo</b>
        <span className={`nx-chip ${raid.cleared ? "nx-chip-gold" : ""}`}>{raid.cleared ? "Concluída" : `+${raid.reward} XP cada`}</span>
      </div>
      <div className="nx-progress" role="progressbar" aria-label="Progresso da raid" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
      <div className="nx-muted" style={{ fontSize: 12, marginTop: 8 }}>
        {solo
          ? "Adicione pelo menos um amigo para abrir a raid da semana."
          : `${raid.progress.toLocaleString("pt-BR")} / ${raid.target.toLocaleString("pt-BR")} XP somando o grupo (${raid.members} pessoas)`}
      </div>
    </div>
  );
}

// ── Card para compartilhar ───────────────────────────────────────

export function ShareCardButton({ profile }: { profile: GameProfile }): JSX.Element {
  const [busy, setBusy] = useState(false);
  const onClick = async (): Promise<void> => {
    setBusy(true);
    try {
      const blob = await renderShareCard(profile);
      const file = new File([blob], `nexus-rank-${profile.rank}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], text: `Rank ${profile.rank} · Nível ${profile.level} no NEXUS` });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch { /* cancelado */ } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="nx-btn" onClick={() => void onClick()} disabled={busy}>
      <Share2 size={15} /> {busy ? "Gerando…" : "Compartilhar card"}
    </button>
  );
}

function cssRgb(name: string, alpha = 1): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "212 175 106";
  return `rgba(${v.split(/\s+/).join(",")},${alpha})`;
}

/** Desenha o card (1080×1350, formato de story/feed) num canvas. */
export async function renderShareCard(profile: GameProfile): Promise<Blob> {
  await document.fonts?.ready;
  const W = 1080;
  const H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d")!;
  const gold = cssRgb("--nx-gold");
  const goldHi = cssRgb("--nx-gold-hi");
  const text = cssRgb("--nx-text");
  const muted = cssRgb("--nx-muted");
  const SERIF = "'Cormorant Garamond', Georgia, serif";
  const SANS = "Manrope, system-ui, sans-serif";

  // fundo
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, cssRgb("--nx-bg-2"));
  bg.addColorStop(1, cssRgb("--nx-bg"));
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 430, 20, W / 2, 430, 520);
  glow.addColorStop(0, cssRgb("--nx-gold", 0.22));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  // moldura
  g.strokeStyle = cssRgb("--nx-gold", 0.55);
  g.lineWidth = 3;
  g.strokeRect(48, 48, W - 96, H - 96);
  g.strokeStyle = cssRgb("--nx-gold", 0.18);
  g.lineWidth = 1.5;
  g.strokeRect(64, 64, W - 128, H - 128);

  g.textAlign = "center";
  g.fillStyle = gold;
  g.font = `600 30px ${SANS}`;
  g.fillText("N E X U S", W / 2, 140);

  // orbe da Lumi + anéis do rank
  const cx = W / 2;
  const cy = 430;
  const rings = ["E", "D", "C", "B", "A", "S", "SS", "SSS"].indexOf(profile.rank);
  for (let i = 0; i <= rings; i++) {
    g.beginPath();
    g.ellipse(cx, cy, 150 + i * 22, 52 + i * 9, -0.35, 0, Math.PI * 2);
    g.strokeStyle = cssRgb("--nx-gold", 0.5 - i * 0.05);
    g.lineWidth = 2;
    g.stroke();
  }
  const orb = g.createRadialGradient(cx - 30, cy - 34, 10, cx, cy, 110);
  orb.addColorStop(0, goldHi);
  orb.addColorStop(0.6, gold);
  orb.addColorStop(1, cssRgb("--nx-gold-lo"));
  g.beginPath();
  g.arc(cx, cy, 104, 0, Math.PI * 2);
  g.fillStyle = orb;
  g.shadowColor = cssRgb("--nx-gold", 0.6);
  g.shadowBlur = 60;
  g.fill();
  g.shadowBlur = 0;

  // rank + nível
  g.fillStyle = goldHi;
  g.font = `700 150px ${SERIF}`;
  g.fillText(`Rank ${profile.rank}`, W / 2, 760);
  g.fillStyle = text;
  g.font = `italic 500 52px ${SERIF}`;
  g.fillText(`${profile.title} · ${profile.hunterClass.name}`, W / 2, 836);
  g.fillStyle = muted;
  g.font = `600 34px ${SANS}`;
  g.fillText(`Nível ${profile.level}  ·  ${profile.totalXp.toLocaleString("pt-BR")} XP  ·  🔥 ${profile.streak.current} dias`, W / 2, 906);

  // atributos
  const keys = ["forca", "foco", "vontade", "intelecto", "vitalidade", "carisma"] as const;
  const labels = ["Força", "Foco", "Vontade", "Intelecto", "Vitalidade", "Carisma"];
  const max = Math.max(...keys.map((k) => profile.stats[k]), 20);
  g.textAlign = "left";
  keys.forEach((k, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 140 + col * 420;
    const y = 1000 + row * 76;
    g.fillStyle = muted;
    g.font = `600 26px ${SANS}`;
    g.fillText(labels[i]!, x, y);
    g.fillStyle = text;
    g.textAlign = "right";
    g.fillText(String(profile.stats[k]), x + 380, y);
    g.textAlign = "left";
    g.fillStyle = cssRgb("--nx-raised");
    g.fillRect(x, y + 14, 380, 8);
    g.fillStyle = gold;
    g.fillRect(x, y + 14, Math.max(8, (380 * profile.stats[k]) / max), 8);
  });

  g.textAlign = "center";
  g.fillStyle = cssRgb("--nx-muted", 0.7);
  g.font = `500 26px ${SANS}`;
  const unlocked = profile.achievements.filter((a) => a.unlockedAt).length;
  g.fillText(`${unlocked} ${unlocked === 1 ? "conquista" : "conquistas"}  ·  sua vida, um rank de cada vez`, W / 2, H - 110);

  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
}
