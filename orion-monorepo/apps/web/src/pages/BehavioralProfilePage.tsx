import { useBehavioralProfile, useAnalyzeBehavioralProfile } from "../hooks/useBehavioralProfile.js";
import type { BehavioralProfileResult } from "../lib/api.js";

/* ═══════════════════════════════════════════════════════════════════
   BEHAVIORAL PROFILE PAGE — como o NEXUS aprendeu a te conhecer.

   Mostra o perfil comportamental detectado automaticamente e permite
   o usuário entender e validar o que o NEXUS aprendeu sobre ele.
═══════════════════════════════════════════════════════════════════ */

const PRIMARY = "#D4AF6A";
const BG = "#1B1310";
const SURFACE = "#241A15";
const BORDER = "#D4AF6A18";

const STYLE_LABELS = {
  direct:    { label: "DIRETO",     desc: "Vai ao ponto, frases curtas, sem rodeios" },
  elaborate: { label: "ELABORADO",  desc: "Explica bastante, contexto rico, detalhado" },
  casual:    { label: "CASUAL",     desc: "Descontraído, gírias, tom de conversa" },
  formal:    { label: "FORMAL",     desc: "Formal, profissional, educado" },
  unknown:   { label: "DESCONHECIDO", desc: "Ainda analisando..." },
};

const LENGTH_LABELS = {
  short:    { label: "CURTO",     desc: "Prefere respostas concisas e diretas" },
  medium:   { label: "MÉDIO",     desc: "Equilíbrio entre completude e brevidade" },
  detailed: { label: "DETALHADO", desc: "Quer explicação completa com contexto" },
  unknown:  { label: "VARIÁVEL",  desc: "Depende do assunto" },
};

const TECH_LABELS = {
  beginner:     { label: "INICIANTE",     desc: "Prefere analogias e linguagem acessível" },
  intermediate: { label: "INTERMEDIÁRIO", desc: "Conhecimento técnico moderado" },
  expert:       { label: "EXPERT",        desc: "Vocabulário técnico avançado, pula básico" },
  unknown:      { label: "VARIÁVEL",      desc: "Ainda calibrando..." },
};

const OPENNESS_LABELS = {
  low:    { label: "OBJETIVO",      desc: "Foco em tarefas, pouco contexto pessoal" },
  medium: { label: "EQUILIBRADO",   desc: "Mistura objetivos e contexto pessoal" },
  high:   { label: "ABERTO",        desc: "Compartilha sentimentos e contexto pessoal" },
  unknown: { label: "VARIÁVEL",     desc: "Ainda calibrando..." },
};

function ConfidenceBar({ value }: { value: number }): JSX.Element {
  const pct = Math.round(value * 100);
  const color = pct >= 70 ? "#96B280" : pct >= 40 ? "#E0A458" : "#C8685C";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <div style={{ flex: 1, height: "4px", background: "#2C201A", borderRadius: "2px", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, transition: "width 0.5s ease", borderRadius: "2px" }} />
      </div>
      <span style={{ fontFamily: "'Manrope', monospace", fontSize: "11px", color, minWidth: "32px" }}>
        {pct}%
      </span>
    </div>
  );
}

interface ProfileDimensionProps {
  label: string;
  value: string;
  meta: { label: string; desc: string };
  icon: string;
  color?: string;
}

function ProfileDimension({ label, value, meta, icon, color = PRIMARY }: ProfileDimensionProps): JSX.Element {
  const isUnknown = value === "unknown";
  return (
    <div style={{
      background: SURFACE,
      border: `1px solid ${isUnknown ? "#2C201A" : BORDER}`,
      borderLeft: `3px solid ${isUnknown ? "#4A3B33" : color}`,
      borderRadius: "4px",
      padding: "14px 16px",
      opacity: isUnknown ? 0.5 : 1,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
        <span style={{ fontSize: "14px" }}>{icon}</span>
        <span style={{ fontFamily: "'Manrope', monospace", fontSize: "9px", color: "#6E5E54", letterSpacing: "0.1em" }}>
          {label}
        </span>
      </div>
      <div style={{ fontFamily: "'Manrope', monospace", fontSize: "14px", color: isUnknown ? "#4A3B33" : color, letterSpacing: "0.08em", marginBottom: "4px" }}>
        {meta.label}
      </div>
      <div style={{ fontFamily: "'Manrope', monospace", fontSize: "10px", color: "#857468", lineHeight: 1.5 }}>
        {meta.desc}
      </div>
    </div>
  );
}

function EmptyState({ onAnalyze, loading }: { onAnalyze: () => void; loading: boolean }): JSX.Element {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "60px 20px", gap: "20px" }}>
      <div style={{ fontFamily: "'Manrope', monospace", fontSize: "32px", color: "#2C201A" }}>◌</div>
      <div style={{ textAlign: "center" }}>
        <p style={{ fontFamily: "'Manrope', monospace", fontSize: "13px", color: "#857468", marginBottom: "6px", letterSpacing: "0.05em" }}>
          Perfil comportamental ainda não analisado
        </p>
        <p style={{ fontFamily: "'Manrope', monospace", fontSize: "10px", color: "#4A3B33", letterSpacing: "0.04em" }}>
          O NEXUS analisa suas conversas e aprende como você se comunica
        </p>
      </div>
      <button onClick={onAnalyze} disabled={loading} style={analyzeButtonStyle(loading)}>
        {loading ? "ANALISANDO..." : "INICIAR ANÁLISE"}
      </button>
    </div>
  );
}

function analyzeButtonStyle(loading: boolean): React.CSSProperties {
  return {
    padding: "8px 20px",
    border: `1px solid ${loading ? "#4A3B33" : `${PRIMARY}60`}`,
    borderRadius: "3px",
    background: loading ? "transparent" : `${PRIMARY}12`,
    color: loading ? "#4A3B33" : PRIMARY,
    fontFamily: "'Manrope', monospace",
    fontSize: "11px",
    letterSpacing: "0.1em",
    cursor: loading ? "not-allowed" : "pointer",
    transition: "all 0.2s",
  };
}

function ProfileCard({ profile, onReanalyze, loading }: {
  profile: BehavioralProfileResult;
  onReanalyze: () => void;
  loading: boolean;
}): JSX.Element {
  const analyzedDate = profile.analyzedAt
    ? new Date(profile.analyzedAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "—";

  return (
    <div>
      {/* Header com confiança */}
      <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: "4px", padding: "16px 20px", marginBottom: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
          <div>
            <div style={{ fontFamily: "'Manrope', monospace", fontSize: "11px", color: "#6E5E54", letterSpacing: "0.1em", marginBottom: "4px" }}>
              PERFIL APRENDIDO · {profile.basedOnMessages} MENSAGENS ANALISADAS
            </div>
            {profile.primaryLanguageTone && (
              <div style={{ fontFamily: "'Manrope', monospace", fontSize: "15px", color: PRIMARY, letterSpacing: "0.06em" }}>
                "{profile.primaryLanguageTone}"
              </div>
            )}
          </div>
          <button onClick={onReanalyze} disabled={loading} style={{ ...analyzeButtonStyle(loading), padding: "5px 14px", fontSize: "9px" }}>
            {loading ? "..." : "RE-ANALISAR"}
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
            <span style={{ fontFamily: "'Manrope', monospace", fontSize: "10px", color: "#6E5E54", letterSpacing: "0.08em" }}>
              CONFIANÇA NA ANÁLISE
            </span>
            <span style={{ fontFamily: "'Manrope', monospace", fontSize: "9px", color: "#4A3B33" }}>
              {analyzedDate}
            </span>
          </div>
          <ConfidenceBar value={profile.confidence} />
          {profile.confidence < 0.5 && (
            <p style={{ fontFamily: "'Manrope', monospace", fontSize: "10px", color: "#E0A458", marginTop: "6px", letterSpacing: "0.04em" }}>
              ⚠ Converse mais com o NEXUS para melhorar a precisão
            </p>
          )}
        </div>

        {/* Humor flag */}
        {profile.usesHumor && (
          <div style={{ marginTop: "12px", display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", border: `1px solid #E0A45840`, borderRadius: "2px", background: "#E0A45808" }}>
            <span style={{ fontSize: "11px" }}>◎</span>
            <span style={{ fontFamily: "'Manrope', monospace", fontSize: "10px", color: "#E0A458", letterSpacing: "0.06em" }}>
              HUMOR DETECTADO — o NEXUS pode responder na mesma frequência
            </span>
          </div>
        )}
      </div>

      {/* Dimensões */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
        <ProfileDimension
          label="ESTILO DE COMUNICAÇÃO"
          value={profile.communicationStyle}
          meta={STYLE_LABELS[profile.communicationStyle]}
          icon="◈"
          color={PRIMARY}
        />
        <ProfileDimension
          label="TAMANHO DE RESPOSTA"
          value={profile.preferredResponseLength}
          meta={LENGTH_LABELS[profile.preferredResponseLength]}
          icon="◎"
          color="#C4A484"
        />
        <ProfileDimension
          label="NÍVEL TÉCNICO"
          value={profile.technicalLevel}
          meta={TECH_LABELS[profile.technicalLevel]}
          icon="◉"
          color="#96B280"
        />
        <ProfileDimension
          label="ABERTURA EMOCIONAL"
          value={profile.emotionalOpenness}
          meta={OPENNESS_LABELS[profile.emotionalOpenness]}
          icon="◌"
          color="#E0A458"
        />
      </div>

      {/* Explicação */}
      <div style={{ marginTop: "20px", background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: "4px", padding: "14px 16px" }}>
        <div style={{ fontFamily: "'Manrope', monospace", fontSize: "9px", color: "#4A3B33", letterSpacing: "0.12em", marginBottom: "8px" }}>
          COMO ISSO É USADO
        </div>
        <p style={{ fontFamily: "'Manrope', monospace", fontSize: "10px", color: "#857468", lineHeight: 1.7, margin: 0, letterSpacing: "0.03em" }}>
          O NEXUS usa esse perfil para adaptar o tom de cada resposta automaticamente.
          Se você é direto, ele vai direto. Se é casual, ele relaxa. Se é expert, ele
          pula os básicos. Quanto mais você conversa, mais preciso fica.
        </p>
      </div>
    </div>
  );
}

export function BehavioralProfilePage(): JSX.Element {
  const { data: profile, isLoading: profileLoading } = useBehavioralProfile();
  const { mutate: analyze, isPending: analyzing } = useAnalyzeBehavioralProfile();

  const loading = profileLoading || analyzing;

  return (
    <div style={{ background: BG, minHeight: "100%", padding: "28px 32px", color: "#F3E9DC", maxWidth: "720px" }}>
      {/* Header */}
      <div style={{ marginBottom: "28px" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: "12px", marginBottom: "6px" }}>
          <h1 style={{ fontFamily: "'Manrope', monospace", fontSize: "18px", letterSpacing: "0.15em", color: PRIMARY, margin: 0 }}>
            PERFIL ADAPTATIVO
          </h1>
          <span style={{ fontFamily: "'Manrope', monospace", fontSize: "10px", color: "#4A3B33", letterSpacing: "0.1em" }}>
            COMO O NEXUS APRENDEU A TE CONHECER
          </span>
        </div>
        <p style={{ color: "#6E5E54", fontSize: "11px", fontFamily: "'Manrope', monospace", margin: 0, letterSpacing: "0.04em" }}>
          Analisado automaticamente a partir das suas conversas. Atualiza com o tempo.
        </p>
      </div>

      {profileLoading ? (
        <div style={{ color: "#4A3B33", fontFamily: "'Manrope', monospace", fontSize: "11px", padding: "40px 0", textAlign: "center" }}>
          CARREGANDO PERFIL...
        </div>
      ) : profile ? (
        <ProfileCard profile={profile} onReanalyze={() => analyze()} loading={analyzing} />
      ) : (
        <EmptyState onAnalyze={() => analyze()} loading={analyzing} />
      )}
    </div>
  );
}
