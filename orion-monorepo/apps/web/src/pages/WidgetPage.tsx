import { Link } from "react-router-dom";
import { Flame } from "lucide-react";
import { useQuestBoard, useToggleQuest } from "../hooks/modules/useQuest.js";
import { Lumi } from "../components/nexus/Lumi.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Widget
   Tela mínima para deixar aberta numa janelinha (PWA no PC) ou como
   atalho na tela inicial: Lumi, nível, streak, portão e as 3 próximas
   missões, que dá para marcar com um toque. Widget nativo de verdade
   (na tela inicial do Android/iOS) depende do app nativo.
═══════════════════════════════════════════════════════════════════ */

export function WidgetPage(): JSX.Element {
  const { data } = useQuestBoard();
  const toggle = useToggleQuest();
  if (!data) return <div className="nx-root" style={{ minHeight: "100dvh" }} />;
  const p = data.profile;
  const next = data.quests.filter((q) => q.type !== "system" && !q.completed).slice(0, 3);
  const gate = data.gate?.status === "open" ? data.gate : null;

  return (
    <div className="nx-root" style={{ minHeight: "100dvh", padding: "calc(12px + var(--nx-safe-top)) 14px 14px", boxSizing: "border-box", display: "grid", alignContent: "start", gap: 10 }}>
      <Link to="/m/quest" style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "center", textDecoration: "none", color: "inherit" }}>
        <Lumi rank={p.rank} size={58} mood={p.today.completed ? "happy" : "idle"} />
        <div style={{ minWidth: 0 }}>
          <div className="nx-display" style={{ fontSize: 24, lineHeight: 1 }}>Nível <span className="nx-gold-text">{p.level}</span> · {p.rank}</div>
          <div className="nx-progress" style={{ marginTop: 6, height: 4 }}><i style={{ width: `${Math.round(p.progress * 100)}%` }} /></div>
        </div>
        <span className={`nx-chip ${p.streak.activeToday ? "nx-chip-gold" : ""}`}><Flame size={11} /> {p.streak.current}</span>
      </Link>
      {gate && (
        <Link to="/m/quest#portao" className="nx-chip" style={{ textDecoration: "none", justifySelf: "start", borderColor: gate.red ? "rgb(var(--nx-danger))" : undefined }}>
          ⛩ Portão {gate.rank} aberto · {gate.objective.text}
        </Link>
      )}
      {next.length === 0 ? (
        <p className="nx-muted" style={{ fontSize: 13, margin: 0 }}>{p.today.total ? "Tudo concluído hoje." : "Sem missões por enquanto."}</p>
      ) : (
        next.map((q) => (
          <button key={q.id} type="button" className="nx-card" onClick={() => toggle.mutate({ id: q.id, completed: true })}
            style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}>
            <span style={{ width: 18, height: 18, borderRadius: "50%", border: "1.5px solid rgb(var(--nx-gold) / 0.6)", flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14 }}>{q.title}</span>
            <span className="nx-gold-text" style={{ fontSize: 13, fontWeight: 700 }}>+{q.xpReward}</span>
          </button>
        ))
      )}
      <div className="nx-faint" style={{ fontSize: 11 }}>Hoje {p.today.completed}/{p.today.total} · +{p.today.xp} XP</div>
    </div>
  );
}
