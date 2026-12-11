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
  /** Avatar: classe que evolui com os dois atributos mais fortes. */
  hunterClass: HunterClass;
  skills: SkillBranch[];
}

export interface HunterClass {
  key: string;
  name: string;
  sigil: string;
  motto: string;
  primary: StatKey;
  secondary: StatKey;
  /** 1..5 */
  tier: number;
}

export interface SkillNode {
  stat: StatKey;
  tier: number;
  name: string;
  requires: number;
  unlocked: boolean;
}

export interface SkillBranch {
  stat: StatKey;
  label: string;
  description: string;
  value: number;
  nodes: SkillNode[];
}

export interface GameDungeon {
  week: string;
  name: string;
  epithet: string;
  icon: string;
  lore: string;
  weakness: StatKey;
  hp: number;
  damage: number;
  /** 0..1 de vida restante */
  hpLeft: number;
  reward: number;
  defeated: boolean;
  defeatedCount: number;
}

export interface GameFriend {
  userId: string;
  name: string;
  avatar: string | null;
  level: number;
  rank: HunterRank;
  className: string;
  classSigil: string;
  streak: number;
  weekXp: number;
  isMe: boolean;
}

export interface GameSocial {
  myCode: string;
  friends: GameFriend[];
  raid: { target: number; progress: number; cleared: boolean; reward: number; members: number };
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
  | { kind: "streak"; days: number }
  | { kind: "boss_defeated"; boss: string; reward: number }
  | { kind: "raid_cleared"; reward: number };

/** Resultado de qualquer ação que mexe no jogo. */
export interface GameOutcome {
  xpGained: number;
  events: GameEvent[];
  profile: GameProfile;
}

export interface GameBoard {
  profile: GameProfile;
  quests: GameQuest[];
  dungeon: GameDungeon;
}

// ── Resumo semanal da Lumi ───────────────────────────────────────

export interface WeekStats {
  from: string; // YYYY-MM-DD
  to: string;
  xp: number;
  xpPrev: number;
  quests: number;
  /** 0..7 */
  activeDays: number;
  /** XP por dia, do mais antigo pro mais recente (7 posições). */
  daily: number[];
  topStat: StatKey | null;
  weakStat: StatKey | null;
  achievements: string[];
  streak: number;
  level: number;
  rank: string;
}

export interface WeeklyRecap {
  stats: WeekStats;
  text: string;
  /** "lumi" quando veio do modelo; "base" quando é o texto pronto. */
  source: "lumi" | "base";
}
