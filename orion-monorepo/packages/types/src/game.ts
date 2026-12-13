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
  | { kind: "raid_cleared"; reward: number }
  | { kind: "gate_open"; gate: GameGate }
  | { kind: "gate_cleared"; gate: GameGate }
  | { kind: "awakening"; awakening: Awakening; first: boolean }
  | { kind: "shadow_risen"; shadow: ShadowSoldier }
  | { kind: "life_boss_defeated"; boss: string; reward: number }
  | { kind: "duel_result"; won: boolean | null; opponent: string; reward: number };

// ── Portões surpresa ─────────────────────────────────────────────

export type GateStatus = "open" | "cleared" | "closed";

export interface GameGate {
  id: string;
  day: string;
  rank: HunterRank;
  /** vermelho: mais raro, janela curta, recompensa dobrada */
  red: boolean;
  name: string;
  flavor: string;
  objective:
    | { kind: "stat"; stat: StatKey; count: number; progress: number; text: string }
    | { kind: "feat"; stat: StatKey; text: string };
  /** minutos desde 00:00 no fuso do usuário */
  opensAt: number;
  closesAt: number;
  /** ISO do fechamento, para contagem regressiva no cliente */
  closesAtIso: string;
  xp: number;
  status: GateStatus;
}

// ── Despertar (classe pelo comportamento real) ───────────────────

export interface AwakeningTrait {
  label: string;
  evidence: string;
}

export interface Awakening {
  awakened: boolean;
  /** 0..1 até despertar */
  progress: number;
  requirement: string;
  key: string;
  name: string;
  sigil: string;
  motto: string;
  rhythm: string;
  domain: StatKey;
  traits: AwakeningTrait[];
}

// ── Exército de sombras (hábitos) ────────────────────────────────

export type ShadowGrade = "dormente" | "soldado" | "cavaleiro" | "elite" | "comandante" | "marechal";

export interface ShadowAbility {
  name: string;
  description: string;
  unlocked: boolean;
  requires: number;
}

export interface ShadowSoldier {
  habitId: string;
  habitName: string;
  name: string;
  epithet: string;
  stat: StatKey;
  grade: ShadowGrade;
  gradeLabel: string;
  logs: number;
  nextAt: number | null;
  streak: number;
  /** bônus de XP no ritual, 0..0.4 */
  bonus: number;
  abilities: ShadowAbility[];
  sigil: string;
}

export interface ShadowArmy {
  soldiers: ShadowSoldier[];
  power: number;
  risen: number;
}

// ── Chefes da vida real e duelos ─────────────────────────────────

export interface LifeBossStep {
  id: string;
  text: string;
  done: boolean;
  doneAt: string | null;
  doneBy: string | null;
}

export interface LifeBoss {
  id: string;
  name: string;
  epithet: string;
  icon: string;
  stat: StatKey;
  hp: number;
  damage: number;
  phase: 1 | 2 | 3;
  steps: LifeBossStep[];
  deadline: string | null;
  status: "alive" | "defeated" | "escaped";
  reward: number;
  owner: { id: string; name: string };
  ally: { id: string; name: string } | null;
  isOwner: boolean;
  createdAt: string;
}

export interface Duel {
  id: string;
  stat: StatKey | null;
  startDay: string;
  endDay: string;
  status: "pending" | "active" | "done" | "declined";
  me: { score: number };
  rival: { id: string; name: string; score: number };
  iChallenged: boolean;
  winnerId: string | null;
  stake: number;
}

// ── Temporada, pet, finanças, replay ─────────────────────────────

export interface Season {
  id: string;
  number: number;
  name: string;
  motif: string;
  start: string;
  end: string;
  daysLeft: number;
  xp: number;
  tier: number;
  maxTier: number;
  xpPerTier: number;
  rewards: Array<{ tier: number; label: string; kind: "aura" | "title" | "frame"; value: string; unlocked: boolean }>;
}

export interface LumiPet {
  name: string;
  species: string;
  stage: 0 | 1 | 2 | 3 | 4;
  stageLabel: string;
  /** 0..1 */
  satiety: number;
  mood: "radiante" | "contente" | "sonolento" | "saudoso";
  activeDays: number;
  nextStageAt: number | null;
  line: string;
}

export interface FinanceGame {
  noSpendStreak: number;
  noSpendDaysMonth: number;
  vaults: Array<{ id: string; name: string; target: number; current: number; pct: number; milestones: number[] }>;
  budgetsOk: number;
  budgetsTotal: number;
  xpThisMonth: number;
  events: GameEvent[];
}

export interface MonthReplay {
  month: string;
  chapter: number;
  title: string;
  xp: number;
  quests: number;
  activeDays: number;
  bestDay: { day: string; xp: number } | null;
  topStat: StatKey | null;
  levelFrom: number;
  levelTo: number;
  rank: HunterRank;
  gates: number;
  bosses: number;
  achievements: string[];
  daily: number[];
  logline: string;
}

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
  gate?: GameGate | null;
  awakening?: Awakening;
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
