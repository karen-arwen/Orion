import { BookOpen, Crosshair, Dumbbell, Flame, HeartPulse, Users, type LucideIcon } from "lucide-react";
import type { GameAchievement, HunterRank, StatKey } from "@orion/types";

export const STAT_META: Record<StatKey, { label: string; icon: LucideIcon }> = {
  forca: { label: "Força", icon: Dumbbell },
  foco: { label: "Foco", icon: Crosshair },
  vontade: { label: "Vontade", icon: Flame },
  intelecto: { label: "Intelecto", icon: BookOpen },
  vitalidade: { label: "Vitalidade", icon: HeartPulse },
  carisma: { label: "Carisma", icon: Users },
};

export const STAT_ORDER: StatKey[] = ["forca", "foco", "vontade", "intelecto", "vitalidade", "carisma"];

export const RANK_ORDER: HunterRank[] = ["E", "D", "C", "B", "A", "S", "SS", "SSS"];

export const RARITY_LABEL: Record<GameAchievement["rarity"], string> = {
  common: "Comum",
  rare: "Rara",
  epic: "Épica",
  legendary: "Lendária",
};

/** Saudação da Lumi de acordo com a hora e o progresso do dia. */
export function lumiLine(opts: { hour: number; done: number; total: number; streak: number; activeToday: boolean }): string {
  const { hour, done, total, streak, activeToday } = opts;
  if (total > 0 && done >= total) return "Tudo concluído hoje. Descanse — você mereceu.";
  if (!activeToday && streak > 0) {
    return `Sua sequência de ${streak} dia${streak > 1 ? "s" : ""} está esperando. Uma missão já mantém a chama acesa.`;
  }
  if (done > 0) return `Já foram ${done} de ${total}. Continue nesse ritmo.`;
  if (hour < 12) return "Bom dia. Escolha uma missão leve para começar.";
  if (hour < 18) return "Boa tarde. Ainda dá tempo de fazer o dia render.";
  return "Boa noite. Uma última missão antes de encerrar?";
}
