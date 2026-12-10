/* ═══════════════════════════════════════════════════════════════════
   NEXUS · camada de jogo (quests, XP, ranks, stats, streaks)
═══════════════════════════════════════════════════════════════════ */

export type HunterRank = "E" | "D" | "C" | "B" | "A" | "S" | "SS" | "SSS";

export type StatKey = "forca" | "foco" | "vontade" | "intelecto" | "vitalidade" | "carisma";

export type QuestType = "daily" | "weekly" | "system" | "epic";
export type QuestSourceType = "habit" | "task" | "system";

export interface GameStreak {
  current: number;
  best: number;
  /** Já concluiu ao menos uma missão hoje? */
  activeToday: boolean;
}

export interface GameAchievement {
  slug: string;
  title: string;
  description: string;
  icon: string;
  rarity: "common" | "rare" | "epic" | "legendary";
  unlockedAt: string | null;
}

export interface GameProfile {
  totalXp: number;
  level: number;
  /** XP acumulado dentro do nível atual. */
  xpIntoLevel: number;
  /** XP total necessário para passar do nível atual. */
  xpForNext: number;
  /** 0..1 */
  progress: number;
  rank: HunterRank;
  /** Título exibido ("Caçador de Rank C" etc.). */
  title: string;
  nextRank: { rank: HunterRank; level: number } | null;
  stats: Record<StatKey, number>;
  streak: GameStreak;
  /** Multiplicador de XP atual (streak). */
  multiplier: number;
  today: { completed: number; total: number; xp: number };
  achievements: GameAchievement[];
}

export interface GameQuest {
  id: string;
  title: string;
  description: string;
  category: string;
  stat: StatKey;
  type: QuestType;
  xpReward: number;
  completed: boolean;
  completedAt: string | null;
  day: string | null;
  source: { type: QuestSourceType; id: string } | null;
}

export type GameEvent =
  | { kind: "xp"; amount: number; stat: StatKey | null; reason: string }
  | { kind: "level_up"; from: number; to: number }
  | { kind: "rank_up"; from: HunterRank; to: HunterRank }
  | { kind: "achievement"; achievement: GameAchievement }
  | { kind: "streak"; days: number };

/** Resultado de qualquer ação que mexe no jogo. */
export interface GameOutcome {
  xpGained: number;
  events: GameEvent[];
  profile: GameProfile;
}

export interface GameBoard {
  profile: GameProfile;
  quests: GameQuest[];
}
