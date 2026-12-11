import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Share2, X } from "lucide-react";
import type { GameProfile, GameQuest } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Cards para compartilhar (1080×1350, feed/story)
   Tipos: Rank · Resumo do dia · Streak
   Estilos: Ouro (paleta do app) · Sombra (preto, prata e violeta)
═══════════════════════════════════════════════════════════════════ */

export type CardKind = "rank" | "dia" | "streak";
export type CardTheme = "ouro" | "sombra";

const KIND_LABEL: Record<CardKind, string> = { rank: "Rank", dia: "Resumo do dia", streak: "Streak" };
const THEME_LABEL: Record<CardTheme, string> = { ouro: "Ouro", sombra: "Sombra" };

const W = 1080;
const H = 1350;
const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "Manrope, system-ui, sans-serif";
const RANKS = ["E", "D", "C", "B", "A", "S", "SS", "SSS"];

interface Palette {
  bg: string; bg2: string; accent: string; hi: string; lo: string; text: string; muted: string; raised: string;
  glow: (a: number) => string; line: (a: number) => string;
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "212 175 106";
}
const rgba = (triplet: string, a = 1): string => `rgba(${triplet.split(/\s+/).join(",")},${a})`;

function palette(theme: CardTheme): Palette {
  if (theme === "sombra") {
    return {
      bg: "#060609", bg2: "#14131c", accent: "#C9CED8", hi: "#FFFFFF", lo: "#5D6270", text: "#ECEEF3", muted: "#8C91A0", raised: "#1E1D29",
      glow: (a) => `rgba(124,92,255,${a})`, line: (a) => `rgba(201,206,216,${a})`,
    };
  }
  const gold = cssVar("--nx-gold");
  return {
    bg: rgba(cssVar("--nx-bg")), bg2: rgba(cssVar("--nx-bg-2")), accent: rgba(gold), hi: rgba(cssVar("--nx-gold-hi")),
    lo: rgba(cssVar("--nx-gold-lo")), text: rgba(cssVar("--nx-text")), muted: rgba(cssVar("--nx-muted")), raised: rgba(cssVar("--nx-raised")),
    glow: (a) => rgba(gold, a), line: (a) => rgba(gold, a),
  };
}

function base(g: CanvasRenderingContext2D, P: Palette, theme: CardTheme): void {
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, P.bg2);
  bg.addColorStop(1, P.bg);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 430, 20, W / 2, 430, 560);
  glow.addColorStop(0, P.glow(theme === "sombra" ? 0.3 : 0.22));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  if (theme === "sombra") {
    // névoa que sobe do chão
    const fog = g.createLinearGradient(0, H, 0, H - 420);
    fog.addColorStop(0, "rgba(124,92,255,0.18)");
    fog.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fog;
    g.fillRect(0, H - 420, W, 420);
  }
  g.strokeStyle = P.line(0.55);
  g.lineWidth = 3;
  g.strokeRect(48, 48, W - 96, H - 96);
  g.strokeStyle = P.line(0.18);
  g.lineWidth = 1.5;
  g.strokeRect(64, 64, W - 128, H - 128);
  g.textAlign = "center";
  g.fillStyle = P.accent;
  g.font = `600 30px ${SANS}`;
  g.fillText(theme === "sombra" ? "N E X U S  ·  S O M B R A" : "N E X U S", W / 2, 140);
}

function orb(g: CanvasRenderingContext2D, P: Palette, cx: number, cy: number, rank: string, r = 104): void {
  const rings = RANKS.indexOf(rank);
  for (let i = 0; i <= rings; i++) {
    g.beginPath();
    g.ellipse(cx, cy, r * 1.45 + i * 22, r * 0.5 + i * 9, -0.35, 0, Math.PI * 2);
    g.strokeStyle = P.line(0.5 - i * 0.05);
    g.lineWidth = 2;
    g.stroke();
  }
  const grad = g.createRadialGradient(cx - r * 0.3, cy - r * 0.33, 10, cx, cy, r * 1.06);
  grad.addColorStop(0, P.hi);
  grad.addColorStop(0.6, P.accent);
  grad.addColorStop(1, P.lo);
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = grad;
  g.shadowColor = P.glow(0.7);
  g.shadowBlur = 60;
  g.fill();
  g.shadowBlur = 0;
}

function footer(g: CanvasRenderingContext2D, P: Palette, text: string): void {
  g.textAlign = "center";
  g.fillStyle = P.muted;
  g.font = `500 26px ${SANS}`;
  g.fillText(text, W / 2, H - 110);
}

function fit(g: CanvasRenderingContext2D, text: string, max: number): string {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

function drawRank(g: CanvasRenderingContext2D, P: Palette, p: GameProfile): void {
  orb(g, P, W / 2, 430, p.rank);
  g.fillStyle = P.hi;
  g.font = `700 150px ${SERIF}`;
  g.fillText(`Rank ${p.rank}`, W / 2, 760);
  g.fillStyle = P.text;
  g.font = `italic 500 52px ${SERIF}`;
  g.fillText(fit(g, `${p.title} · ${p.hunterClass.name}`, W - 200), W / 2, 836);
  g.fillStyle = P.muted;
  g.font = `600 34px ${SANS}`;
  g.fillText(`Nível ${p.level}  ·  ${p.totalXp.toLocaleString("pt-BR")} XP  ·  🔥 ${p.streak.current} dias`, W / 2, 906);
  const keys = ["forca", "foco", "vontade", "intelecto", "vitalidade", "carisma"] as const;
  const labels = ["Força", "Foco", "Vontade", "Intelecto", "Vitalidade", "Carisma"];
  const max = Math.max(...keys.map((k) => p.stats[k]), 20);
  keys.forEach((k, i) => {
    const x = 140 + (i % 2) * 420;
    const y = 1000 + Math.floor(i / 2) * 76;
    g.textAlign = "left";
    g.fillStyle = P.muted;
    g.font = `600 26px ${SANS}`;
    g.fillText(labels[i]!, x, y);
    g.fillStyle = P.text;
    g.textAlign = "right";
    g.fillText(String(p.stats[k]), x + 380, y);
    g.fillStyle = P.raised;
    g.fillRect(x, y + 14, 380, 8);
    g.fillStyle = P.accent;
    g.fillRect(x, y + 14, Math.max(8, (380 * p.stats[k]) / max), 8);
  });
  const unlocked = p.achievements.filter((a) => a.unlockedAt).length;
  footer(g, P, `${unlocked} ${unlocked === 1 ? "conquista" : "conquistas"}  ·  sua vida, um rank de cada vez`);
}

function drawDay(g: CanvasRenderingContext2D, P: Palette, p: GameProfile, quests: GameQuest[]): void {
  const date = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  g.fillStyle = P.muted;
  g.font = `600 30px ${SANS}`;
  g.fillText(date.charAt(0).toUpperCase() + date.slice(1), W / 2, 210);
  g.fillStyle = P.hi;
  g.font = `700 120px ${SERIF}`;
  g.fillText("Resumo do dia", W / 2, 340);

  // anel de progresso
  const cx = W / 2, cy = 560, r = 150;
  const frac = p.today.total ? p.today.completed / p.today.total : 0;
  g.lineWidth = 22;
  g.lineCap = "round";
  g.strokeStyle = P.raised;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = P.accent;
  g.shadowColor = P.glow(0.6); g.shadowBlur = 30;
  g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(frac, 0.002)); g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = P.text;
  g.font = `700 104px ${SERIF}`;
  g.fillText(`${p.today.completed}/${p.today.total}`, cx, cy + 20);
  g.fillStyle = P.muted;
  g.font = `600 26px ${SANS}`;
  g.fillText("missões", cx, cy + 66);

  g.fillStyle = P.hi;
  g.font = `700 46px ${SANS}`;
  g.fillText(`+${p.today.xp} XP   ·   🔥 ${p.streak.current} dias   ·   Nível ${p.level}`, W / 2, 800);

  const list = [...quests.filter((q) => q.completed), ...quests.filter((q) => !q.completed)].slice(0, 6);
  g.textAlign = "left";
  list.forEach((q, i) => {
    const y = 900 + i * 62;
    g.fillStyle = q.completed ? P.accent : P.muted;
    g.font = `700 32px ${SANS}`;
    g.fillText(q.completed ? "✓" : "○", 170, y);
    g.fillStyle = q.completed ? P.text : P.muted;
    g.font = `500 32px ${SANS}`;
    g.fillText(fit(g, q.title, 640), 220, y);
    g.textAlign = "right";
    g.fillStyle = P.muted;
    g.font = `600 26px ${SANS}`;
    g.fillText(`+${q.xpReward}`, W - 170, y);
    g.textAlign = "left";
  });
  footer(g, P, `Rank ${p.rank} · ${p.title}`);
}

function drawStreak(g: CanvasRenderingContext2D, P: Palette, p: GameProfile): void {
  const n = p.streak.current;
  // chama estilizada
  const cx = W / 2, cy = 470;
  const flame = g.createRadialGradient(cx, cy + 60, 10, cx, cy, 230);
  flame.addColorStop(0, P.hi);
  flame.addColorStop(0.45, P.accent);
  flame.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = flame;
  g.beginPath();
  g.moveTo(cx, cy - 230);
  g.bezierCurveTo(cx + 150, cy - 90, cx + 170, cy + 60, cx, cy + 170);
  g.bezierCurveTo(cx - 170, cy + 60, cx - 150, cy - 90, cx, cy - 230);
  g.shadowColor = P.glow(0.8); g.shadowBlur = 80;
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = P.bg;
  g.font = `700 150px ${SERIF}`;
  g.fillText(String(n), cx, cy + 90);

  g.fillStyle = P.hi;
  g.font = `700 112px ${SERIF}`;
  g.fillText(n === 1 ? "1 dia seguido" : `${n} dias seguidos`, W / 2, 790);
  g.fillStyle = P.muted;
  g.font = `italic 500 46px ${SERIF}`;
  g.fillText(n >= p.streak.best ? "meu recorde — e contando" : `recorde: ${p.streak.best} dias`, W / 2, 860);

  // últimos 7 dias
  const size = 74, gap = 26, total = 7 * size + 6 * gap, x0 = (W - total) / 2;
  const lit = Math.min(n, 7);
  const days = ["D", "S", "T", "Q", "Q", "S", "S"];
  const today = new Date().getDay();
  for (let i = 0; i < 7; i++) {
    const x = x0 + i * (size + gap) + size / 2;
    const on = i >= 7 - lit;
    g.beginPath();
    g.arc(x, 1010, size / 2, 0, Math.PI * 2);
    g.fillStyle = on ? P.accent : P.raised;
    if (on) { g.shadowColor = P.glow(0.6); g.shadowBlur = 24; }
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = on ? P.bg : P.muted;
    g.font = `700 28px ${SANS}`;
    g.fillText(days[(today - 6 + i + 7) % 7]!, x, 1020);
  }
  footer(g, P, `Rank ${p.rank} · Nível ${p.level} · ${p.hunterClass.name}`);
}

export async function renderCard(kind: CardKind, theme: CardTheme, profile: GameProfile, quests: GameQuest[] = []): Promise<Blob> {
  await document.fonts?.ready;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d")!;
  const P = palette(theme);
  base(g, P, theme);
  if (kind === "rank") drawRank(g, P, profile);
  else if (kind === "dia") drawDay(g, P, profile, quests);
  else drawStreak(g, P, profile);
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
}

async function shareOrDownload(blob: Blob, name: string, text: string): Promise<void> {
  const file = new File([blob], name, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await nav.share({ files: [file], text });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Botão + folha com prévia: escolhe o card e o estilo, depois compartilha. */
export function ShareSheet({ profile, quests = [] }: { profile: GameProfile; quests?: GameQuest[] }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CardKind>("dia");
  const [theme, setTheme] = useState<CardTheme>("ouro");
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    let url = "";
    void renderCard(kind, theme, profile, quests).then((blob) => {
      if (!alive) return;
      url = URL.createObjectURL(blob);
      setPreview({ url, blob });
    });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [open, kind, theme, profile, quests]);

  const text: Record<CardKind, string> = {
    rank: `Rank ${profile.rank} · Nível ${profile.level} no NEXUS`,
    dia: `Meu dia no NEXUS: ${profile.today.completed}/${profile.today.total} missões, +${profile.today.xp} XP`,
    streak: `${profile.streak.current} dias seguidos no NEXUS 🔥`,
  };

  const go = async (): Promise<void> => {
    if (!preview) return;
    setBusy(true);
    try { await shareOrDownload(preview.blob, `nexus-${kind}-${theme}.png`, text[kind]); } catch { /* cancelado */ } finally { setBusy(false); }
  };

  const seg = (active: boolean): React.CSSProperties => ({ flex: 1, minHeight: 38, padding: "0 10px", fontSize: 12, ...(active ? {} : { opacity: 0.7 }) });

  return (
    <>
      <button type="button" className="nx-btn" onClick={() => setOpen(true)}>
        <Share2 size={15} /> Compartilhar card
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="nx-root"
            role="dialog"
            aria-modal="true"
            aria-label="Compartilhar card"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            style={{ position: "fixed", inset: 0, zIndex: 8500, minHeight: 0, display: "grid", placeItems: "end center",
              background: "rgb(var(--nx-bg) / 0.7)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="nx-card"
              style={{ width: "100%", maxWidth: 460, boxSizing: "border-box", padding: "18px 18px calc(18px + var(--nx-safe-bottom))", borderRadius: "22px 22px 0 0" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span className="nx-eyebrow">Compartilhar</span>
                <button type="button" className="nx-btn" style={{ width: 36, minHeight: 36, padding: 0 }} aria-label="Fechar" onClick={() => setOpen(false)}><X size={16} /></button>
              </div>
              <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                {(Object.keys(KIND_LABEL) as CardKind[]).map((k) => (
                  <button key={k} type="button" className={`nx-btn${k === kind ? " nx-btn-gold" : ""}`} style={seg(k === kind)} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                {(Object.keys(THEME_LABEL) as CardTheme[]).map((t) => (
                  <button key={t} type="button" className={`nx-btn${t === theme ? " nx-btn-gold" : ""}`} style={seg(t === theme)} onClick={() => setTheme(t)}>{THEME_LABEL[t]}</button>
                ))}
              </div>
              <div style={{ aspectRatio: "1080 / 1350", maxHeight: "52vh", margin: "0 auto", borderRadius: 14, overflow: "hidden", background: "rgb(var(--nx-surface))", border: "1px solid rgb(var(--nx-gold) / 0.2)" }}>
                {preview && <img src={preview.url} alt={`Prévia do card ${KIND_LABEL[kind]}`} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />}
              </div>
              <button type="button" className="nx-btn nx-btn-gold" style={{ width: "100%", marginTop: 14 }} disabled={!preview || busy} onClick={() => void go()}>
                {"canShare" in navigator ? <Share2 size={15} /> : <Download size={15} />} {busy ? "Abrindo…" : "Compartilhar"}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
