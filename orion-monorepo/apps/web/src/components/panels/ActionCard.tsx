import type { ChatActionCard } from "../../lib/actionCards.js";

interface ActionCardProps {
  card: ChatActionCard;
  color: string;
  onRun: (command: string) => void;
}

const TONE_COLOR: Record<ChatActionCard["tone"], string> = {
  primary: "#D4AF6A",
  warn: "#E0A458",
  system: "#96B280",
};

export function ActionCard({ card, color, onRun }: ActionCardProps): JSX.Element {
  const tone = card.tone === "primary" ? color : TONE_COLOR[card.tone];
  return (
    <button
      onClick={() => onRun(card.command)}
      className="orion-action-card"
      style={{
        borderColor: `${tone}45`,
        background: `linear-gradient(135deg, ${tone}16, rgba(243,233,220,0.015))`,
        boxShadow: `0 0 14px ${tone}10`,
      }}
    >
      <span className="hud-label" style={{ color: tone, fontSize: 9 }}>{card.title}</span>
      <span>{card.detail}</span>
      <strong style={{ color: tone }}>EXECUTAR</strong>
    </button>
  );
}
