import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Maximize2 } from "lucide-react";
import { api } from "../../lib/api.js";
import { Lumi } from "../../components/nexus/Lumi.js";
import { SoundButton } from "../../components/nexus/SystemLayer.js";
import { useGameStore } from "../../stores/game.store.js";
import { useSoundtrack } from "../../lib/soundtrack.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Modo foco
   Uma sala escura, a Lumi respirando no centro (4s inspira, 4s solta),
   um anel de ouro que se fecha com o tempo. Trilha em modo foco.
   Concluir dá XP de Foco (10 min mínimo). Sair antes conta como pausa.
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;
const PRESETS = [
  { min: 25, label: "Incursão", sub: "25 min" },
  { min: 50, label: "Expedição", sub: "50 min" },
  { min: 90, label: "Travessia", sub: "90 min" },
];

interface Run { id: string; minutes: number; startedAt: number }

export function FocusModePage(): JSX.Element {
  const rank = useGameStore((s) => s.profile?.rank ?? "E");
  const [run, setRun] = useState<Run | null>(() => {
    try { return JSON.parse(localStorage.getItem("nx-focus-run") ?? "null") as Run | null; } catch { return null; }
  });
  const [now, setNow] = useState(Date.now());
  const [result, setResult] = useState<{ minutes: number; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const finishing = useRef(false);
  const setMood = useSoundtrack((s) => s.setMood);

  useEffect(() => {
    if (!run) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [run]);

  useEffect(() => {
    setMood({ rank, hour: new Date().getHours(), progress: 0, focus: true });
    return () => setMood({ rank, hour: new Date().getHours(), progress: 0.3, focus: false });
  }, [rank, setMood]);

  const total = (run?.minutes ?? 25) * 60_000;
  const elapsed = run ? Math.min(total, now - run.startedAt) : 0;
  const left = total - elapsed;
  const pct = run ? elapsed / total : 0;

  const finish = async (ok: boolean): Promise<void> => {
    if (!run || finishing.current) return;
    finishing.current = true;
    setBusy(true);
    try {
      const r = ok ? await api.focus.complete(run.id) : await api.focus.interrupt(run.id);
      setResult({ minutes: r.actualMinutes, ok });
    } catch {
      setResult({ minutes: Math.round(elapsed / 60_000), ok });
    } finally {
      localStorage.removeItem("nx-focus-run");
      setRun(null);
      setBusy(false);
      finishing.current = false;
    }
  };

  useEffect(() => { if (run && left <= 0) void finish(true); }); // fim do tempo

  const start = async (minutes: number): Promise<void> => {
    setBusy(true);
    setResult(null);
    try {
      const s = await api.focus.start(minutes, "Modo foco NEXUS");
      const r: Run = { id: s.id, minutes, startedAt: Date.parse(s.startedAt) || Date.now() };
      localStorage.setItem("nx-focus-run", JSON.stringify(r));
      setRun(r);
      setNow(Date.now());
      document.documentElement.requestFullscreen?.().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const mm = Math.floor(left / 60_000);
  const ss = Math.floor((left % 60_000) / 1000);
  const R = 150;
  const C = 2 * Math.PI * R;

  return (
    <div className="nx-root" style={{ minHeight: "100dvh", background: "radial-gradient(80% 60% at 50% 45%, rgb(var(--nx-gold) / 0.07), transparent 70%), #080607", display: "grid", gridTemplateRows: "auto 1fr auto" }}>
      <header style={{ display: "flex", justifyContent: "space-between", padding: "calc(14px + var(--nx-safe-top)) 18px 0" }}>
        <Link to="/m/quest" className="nx-btn" style={{ width: 44, padding: 0, opacity: run ? 0.35 : 1 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
        <span style={{ display: "flex", gap: 8 }}>
          <SoundButton />
          <button type="button" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Tela cheia" onClick={() => void document.documentElement.requestFullscreen?.()}><Maximize2 size={16} /></button>
        </span>
      </header>

      <main style={{ display: "grid", placeItems: "center", padding: 20 }}>
        <div style={{ position: "relative", width: "min(86vw, 360px)", aspectRatio: "1" }}>
          <svg viewBox="0 0 360 360" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} aria-hidden>
            <circle cx="180" cy="180" r={R} fill="none" stroke="rgb(var(--nx-gold) / 0.1)" strokeWidth="2" />
            {Array.from({ length: 60 }).map((_, i) => {
              const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
              const long = i % 5 === 0;
              return <line key={i} x1={180 + Math.cos(a) * (R + 10)} y1={180 + Math.sin(a) * (R + 10)} x2={180 + Math.cos(a) * (R + (long ? 20 : 15))} y2={180 + Math.sin(a) * (R + (long ? 20 : 15))}
                stroke={`rgb(var(--nx-gold) / ${i / 60 <= pct ? 0.8 : 0.15})`} strokeWidth={long ? 2 : 1} />;
            })}
            <circle cx="180" cy="180" r={R} fill="none" stroke="rgb(var(--nx-gold-hi))" strokeWidth="3" strokeLinecap="round"
              strokeDasharray={`${pct * C} ${C}`} transform="rotate(-90 180 180)" style={{ filter: "drop-shadow(0 0 6px rgb(var(--nx-gold) / 0.7))", transition: "stroke-dasharray .5s linear" }} />
          </svg>
          {/* respiração guiada: 4s expande, 4s contrai */}
          <motion.div
            animate={run ? { scale: [0.86, 1.08, 0.86] } : { scale: 1 }}
            transition={run ? { duration: 8, repeat: Infinity, ease: "easeInOut" } : {}}
            style={{ position: "absolute", inset: "22%", display: "grid", placeItems: "center" }}
          >
            <Lumi rank={rank} size={150} mood={result?.ok ? "celebrate" : "idle"} face />
          </motion.div>
        </div>

        <AnimatePresence mode="wait">
          {run ? (
            <motion.div key="run" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ textAlign: "center", marginTop: 8 }}>
              <div className="nx-display" style={{ fontSize: 64, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}</div>
              <BreathCue />
            </motion.div>
          ) : result ? (
            <motion.div key="res" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ease: EASE }} style={{ textAlign: "center", marginTop: 8 }}>
              <div className="nx-display nx-gold-text" style={{ fontSize: 40 }}>{result.ok ? "Foco concluído" : "Pausa registrada"}</div>
              <p className="nx-muted" style={{ margin: "4px 0 0" }}>{result.minutes} min{result.minutes >= 10 && result.ok ? " · XP de Foco a caminho" : result.ok ? " · menos de 10 min não dá XP" : ""}</p>
            </motion.div>
          ) : (
            <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ textAlign: "center", marginTop: 8 }}>
              <div className="nx-display" style={{ fontSize: 40 }}>Modo foco</div>
              <p className="nx-muted" style={{ margin: "4px 0 0", fontSize: 14 }}>Celular virado para baixo. A Lumi cuida do tempo.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer style={{ padding: "0 18px calc(28px + var(--nx-safe-bottom))", display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
        {run ? (
          <>
            <button type="button" className="nx-btn" disabled={busy} onClick={() => void finish(false)}>Sair do foco</button>
            {elapsed >= 10 * 60_000 && <button type="button" className="nx-btn nx-btn-gold" disabled={busy} onClick={() => void finish(true)}>Concluir agora</button>}
          </>
        ) : (
          PRESETS.map((p) => (
            <button key={p.min} type="button" className="nx-card" disabled={busy} onClick={() => void start(p.min)}
              style={{ padding: "12px 18px", minWidth: 104, color: "inherit", font: "inherit", cursor: "pointer", textAlign: "center" }}>
              <div className="nx-serif" style={{ fontSize: 19 }}>{p.label}</div>
              <div className="nx-faint" style={{ fontSize: 11.5 }}>{p.sub} · +{Math.round(Math.min(p.min, 90) * 1.4)} XP</div>
            </button>
          ))
        )}
      </footer>
    </div>
  );
}

function BreathCue(): JSX.Element {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setPhase((p) => (p + 1) % 2), 4000);
    return () => window.clearInterval(id);
  }, []);
  return <p className="nx-faint" style={{ margin: "8px 0 0", fontSize: 13, letterSpacing: "0.3em", textTransform: "uppercase" }}>{phase ? "solta" : "inspira"}</p>;
}
