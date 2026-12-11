import type { OrionMode, ProactiveAlert, Project, UserProfile } from "@orion/types";
import { AlertCard } from "./AlertCard.js";

interface RightRailProps {
  profile: UserProfile;
  mode: OrionMode;
  alerts: ProactiveAlert[];
  projects: Project[];
  onAlertApprove: (a: ProactiveAlert) => void;
  onAlertDismiss: (a: ProactiveAlert) => void;
  connectedProviders: string[];
}

const MODE_COLORS: Record<OrionMode, string> = {
  SILENCIOSO: "#8C7B6E",
  NORMAL: "#D4AF6A",
  STARK: "#E0A458",
};

export function RightRail({
  profile,
  mode,
  alerts,
  projects,
  onAlertApprove,
  onAlertDismiss,
  connectedProviders,
}: RightRailProps): JSX.Element {
  const color = profile.theme.primary;

  const statusRows: Array<{ label: string; state: string; color: string }> = [
    { label: "Núcleo IA", state: "ONLINE", color: "#96B280" },
    { label: "Gmail MCP", state: connectedProviders.includes("gmail") ? "CONECTADO" : "OFF", color: connectedProviders.includes("gmail") ? "#96B280" : "#8C7B6E" },
    { label: "Calendar MCP", state: connectedProviders.includes("gcal") ? "CONECTADO" : "OFF", color: connectedProviders.includes("gcal") ? "#96B280" : "#8C7B6E" },
    { label: "Drive MCP", state: connectedProviders.includes("gdrive") ? "CONECTADO" : "OFF", color: connectedProviders.includes("gdrive") ? "#96B280" : "#8C7B6E" },
    { label: "Memória", state: "ATIVA", color: "#96B280" },
    { label: "Modo", state: mode, color: MODE_COLORS[mode] ?? "#D4AF6A" },
  ];

  return (
    <div
      style={{
        borderLeft: `1px solid ${color}12`,
        overflowY: "auto",
        padding: "14px 12px",
        display: "flex",
        flexDirection: "column",
        gap: 14,
        background: "linear-gradient(180deg, rgba(243,233,220,0.01), transparent)",
      }}
    >
      <div>
        <div className="hud-label" style={{ fontSize: 8, color: "rgba(243,233,220,0.13)", marginBottom: 10 }}>
          ALERTAS PROATIVOS · {alerts.length}
        </div>
        <div style={{ maxHeight: 340, overflowY: "auto", paddingRight: 2 }}>
          {alerts.length === 0 ? (
            <div
              className="hud-label"
              style={{
                fontSize: 10,
                color: "rgba(243,233,220,0.13)",
                textAlign: "center",
                padding: 16,
                lineHeight: 1.8,
              }}
            >
              Sistema silencioso.
              <br />
              Nenhum alerta pendente.
            </div>
          ) : (
            alerts.map((a) => (
              <AlertCard
                key={a.id}
                alert={a}
                onApprove={() => onAlertApprove(a)}
                onDismiss={() => onAlertDismiss(a)}
              />
            ))
          )}
        </div>
      </div>

      <div>
        <div className="hud-label" style={{ fontSize: 8, color: "rgba(243,233,220,0.13)", marginBottom: 8 }}>
          STATUS
        </div>
        {statusRows.map((s) => (
          <div
            key={s.label}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "6px 0",
              borderBottom: "1px solid rgba(243,233,220,0.02)",
            }}
          >
            <span style={{ fontSize: 10, color: "rgba(243,233,220,0.21)" }}>{s.label}</span>
            <span
              className="hud-label"
              style={{ fontSize: 8, color: s.color, textShadow: `0 0 6px ${s.color}40` }}
            >
              {s.state}
            </span>
          </div>
        ))}
      </div>

      <div>
        <div className="hud-label" style={{ fontSize: 8, color: "rgba(243,233,220,0.13)", marginBottom: 10 }}>
          PROJETOS
        </div>
        {projects.length === 0 ? (
          <div style={{ fontSize: 10, color: "rgba(243,233,220,0.18)" }}>—</div>
        ) : (
          projects.map((p) => (
            <div key={p.id} style={{ marginBottom: 9 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 10, color: "rgba(243,233,220,0.66)" }}>{p.name}</span>
                <span style={{ fontSize: 8, color: "rgba(243,233,220,0.15)" }}>{p.progress}%</span>
              </div>
              <div style={{ height: 2.5, background: "rgba(243,233,220,0.03)", borderRadius: 2 }}>
                <div
                  style={{
                    width: `${p.progress}%`,
                    height: "100%",
                    background: p.color,
                    borderRadius: 2,
                    boxShadow: `0 0 5px ${p.color}50`,
                  }}
                />
              </div>
            </div>
          ))
        )}
      </div>

      <div
        className="hud-label"
        style={{
          marginTop: "auto",
          textAlign: "center",
          padding: "10px 0",
          borderTop: "1px solid rgba(243,233,220,0.02)",
          fontSize: 8,
          color: "rgba(243,233,220,0.07)",
          lineHeight: 2,
        }}
      >
        NEXUS · powered by ORION
        <br />
        MODO {mode}
        <br />
        <span style={{ color: `${color}25` }}>© by Karen Arwen</span>
      </div>
    </div>
  );
}
