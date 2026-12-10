import type { GameAchievement, HunterRank, StatKey } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · regras do jogo (funções puras, sem banco — ver tests/game-rules.test.ts)
═══════════════════════════════════════════════════════════════════ */

export const STAT_KEYS: readonly StatKey[] = [
  "forca", "foco", "vontade", "intelecto", "vitalidade", "carisma",
] as const;

export const STAT_LABELS: Record<StatKey, string> = {
  forca: "Força",
  foco: "Foco",
  vontade: "Vontade",
  intelecto: "Intelecto",
  vitalidade: "Vitalidade",
  carisma: "Carisma",
};

export const STAT_BASE = 10;
export const XP_PER_STAT_POINT = 150;

// ── Tempo ────────────────────────────────────────────────────────

export const DEFAULT_TZ = process.env.APP_TZ ?? "America/Sao_Paulo";

/** "YYYY-MM-DD" no fuso informado (padrão: Brasília). */
export function dayKey(date: Date = new Date(), tz: string = DEFAULT_TZ): string {
  // en-CA formata como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

/** Desloca um dayKey em N dias (aritmética de calendário, sem fuso). */
export function shiftDay(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

// ── Níveis e ranks ───────────────────────────────────────────────

/** XP necessário para sair do nível `level` e chegar ao próximo. */
export function xpToNext(level: number): number {
  return Math.round(40 * Math.pow(level, 1.15) + 60);
}

export interface LevelInfo {
  level: number;
  xpIntoLevel: number;
  xpForNext: number;
  progress: number;
}

export function levelFromXp(totalXp: number): LevelInfo {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  // limite alto só por segurança contra loop infinito
  while (level < 1000) {
    const need = xpToNext(level);
    if (remaining < need) {
      return { level, xpIntoLevel: remaining, xpForNext: need, progress: remaining / need };
    }
    remaining -= need;
    level++;
  }
  return { level, xpIntoLevel: 0, xpForNext: xpToNext(level), progress: 0 };
}

/** XP total acumulado para *chegar* ao nível informado. */
export function totalXpForLevel(level: number): number {
  let sum = 0;
  for (let l = 1; l < level; l++) sum += xpToNext(l);
  return sum;
}

export const RANKS: ReadonlyArray<{ rank: HunterRank; minLevel: number }> = [
  { rank: "E", minLevel: 1 },
  { rank: "D", minLevel: 10 },
  { rank: "C", minLevel: 20 },
  { rank: "B", minLevel: 35 },
  { rank: "A", minLevel: 50 },
  { rank: "S", minLevel: 70 },
  { rank: "SS", minLevel: 85 },
  { rank: "SSS", minLevel: 100 },
];

export function rankForLevel(level: number): HunterRank {
  let current: HunterRank = "E";
  for (const r of RANKS) if (level >= r.minLevel) current = r.rank;
  return current;
}

export function rankIndex(rank: HunterRank): number {
  return RANKS.findIndex((r) => r.rank === rank);
}

export function nextRank(level: number): { rank: HunterRank; level: number } | null {
  const next = RANKS.find((r) => r.minLevel > level);
  return next ? { rank: next.rank, level: next.minLevel } : null;
}

/** Títulos neutros em gênero. */
const RANK_TITLES: Record<HunterRank, string> = {
  E: "Aspirante",
  D: "Combatente",
  C: "Estrategista",
  B: "Especialista",
  A: "Elite",
  S: "Lenda",
  SS: "Ascendente",
  SSS: "Monarca",
};

export function titleFor(rank: HunterRank): string {
  return RANK_TITLES[rank];
}

// ── XP por ação ──────────────────────────────────────────────────

export const HABIT_XP = 20;
export const SYSTEM_QUEST_XP = 50;
export const SYSTEM_QUEST_TARGET = 3;

/** priority 1 = alta · 3 = baixa (mesma convenção do módulo Vida). */
export function taskXp(priority: number, energy: number): number {
  const base = priority === 1 ? 60 : priority === 3 ? 25 : 40;
  return base + (energy >= 3 ? 10 : 0);
}

/** +5% por dia de streak, máximo 1.5x. */
export function streakMultiplier(streak: number): number {
  const m = 1 + Math.min(Math.max(streak, 0), 10) * 0.05;
  return Math.round(m * 100) / 100;
}

export function applyMultiplier(xp: number, multiplier: number): number {
  return Math.round(xp * multiplier);
}

// ── Stats ────────────────────────────────────────────────────────

const STAT_KEYWORDS: Array<{ stat: StatKey; words: string[] }> = [
  { stat: "forca", words: ["treino", "academia", "corr", "muscula", "flex", "pedal", "bike", "nata", "caminh", "yoga", "pilates", "alonga", "exerc", "esporte", "lutar", "gym", "workout", "run"] },
  { stat: "vitalidade", words: ["dorm", "sono", "água", "agua", "medit", "respir", "comer", "salada", "fruta", "vitamina", "remédio", "remedio", "skincare", "descans", "saúde", "saude", "jejum", "sleep"] },
  { stat: "intelecto", words: ["ler", "leitura", "livro", "estud", "curso", "aula", "inglês", "ingles", "idioma", "espanhol", "duolingo", "pesquis", "aprend", "revis", "artigo", "podcast", "read", "study"] },
  { stat: "carisma", words: ["ligar", "amig", "família", "familia", "mãe", "mae", "pai", "encontr", "social", "conversar", "mensagem", "network", "date", "namor", "call"] },
  { stat: "foco", words: ["foco", "deep work", "pomodoro", "trabalh", "projeto", "código", "codigo", "programar", "escrever", "relatório", "relatorio", "reunião", "reuniao", "email", "e-mail", "planej"] },
  { stat: "vontade", words: ["acordar", "cedo", "arrumar", "limpar", "organiz", "diário", "diario", "gratid", "sem açúcar", "sem acucar", "não fumar", "nao fumar", "finan", "economizar", "orçamento", "orcamento", "cama"] },
];

/** Deduz o stat de um hábito/tarefa pelo texto. */
export function inferStat(text: string, fallback: StatKey = "vontade"): StatKey {
  const t = text.toLowerCase();
  for (const { stat, words } of STAT_KEYWORDS) {
    if (words.some((w) => t.includes(w))) return stat;
  }
  return fallback;
}

export const STAT_CATEGORY: Record<StatKey, string> = {
  forca: "corpo",
  foco: "foco",
  vontade: "disciplina",
  intelecto: "estudo",
  vitalidade: "saude",
  carisma: "social",
};

export function statValue(statXp: number): number {
  return STAT_BASE + Math.floor(Math.max(0, statXp) / XP_PER_STAT_POINT);
}

// ── Streak ───────────────────────────────────────────────────────

/**
 * Streak atual e melhor streak a partir dos dias com atividade.
 * O streak atual continua valendo se o último dia ativo foi ontem
 * (ainda dá tempo de manter hoje).
 */
export function computeStreak(activeDays: Iterable<string>, today: string): { current: number; best: number; activeToday: boolean } {
  const set = new Set(activeDays);
  const activeToday = set.has(today);

  let current = 0;
  let cursor = activeToday ? today : shiftDay(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = shiftDay(cursor, -1);
  }

  let best = 0;
  const sorted = [...set].sort();
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current), activeToday };
}

// ── Conquistas ───────────────────────────────────────────────────

export interface AchievementSnapshot {
  level: number;
  rank: HunterRank;
  questsCompleted: number;
  streak: number;
  stats: Record<StatKey, number>;
  /** Todas as missões de hoje concluídas (com pelo menos 3 no dia)? */
  perfectDay: boolean;
}

export type AchievementDef = Omit<GameAchievement, "unlockedAt"> & {
  xp: number;
  check: (s: AchievementSnapshot) => boolean;
};

const rankAch = (rank: HunterRank, rarity: GameAchievement["rarity"], xp: number): AchievementDef => ({
  slug: `rank_${rank.toLowerCase()}`,
  title: `Despertar · Rank ${rank}`,
  description: `Alcançou o rank ${rank}.`,
  icon: rank,
  rarity,
  xp,
  check: (s) => rankIndex(s.rank) >= rankIndex(rank),
});

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { slug: "primeira_missao", title: "O Chamado", description: "Concluiu a primeira missão.", icon: "✦", rarity: "common", xp: 25, check: (s) => s.questsCompleted >= 1 },
  { slug: "missoes_10", title: "Em Ritmo", description: "10 missões concluídas.", icon: "❖", rarity: "common", xp: 50, check: (s) => s.questsCompleted >= 10 },
  { slug: "missoes_50", title: "Persistência", description: "50 missões concluídas.", icon: "◈", rarity: "rare", xp: 150, check: (s) => s.questsCompleted >= 50 },
  { slug: "missoes_200", title: "Incansável", description: "200 missões concluídas.", icon: "✷", rarity: "epic", xp: 400, check: (s) => s.questsCompleted >= 200 },
  { slug: "streak_3", title: "Chama Acesa", description: "3 dias seguidos.", icon: "🜂", rarity: "common", xp: 30, check: (s) => s.streak >= 3 },
  { slug: "streak_7", title: "Semana de Ouro", description: "7 dias seguidos.", icon: "☀", rarity: "rare", xp: 100, check: (s) => s.streak >= 7 },
  { slug: "streak_30", title: "Disciplina de Aço", description: "30 dias seguidos.", icon: "♛", rarity: "epic", xp: 400, check: (s) => s.streak >= 30 },
  { slug: "streak_100", title: "Lenda Viva", description: "100 dias seguidos.", icon: "✺", rarity: "legendary", xp: 1500, check: (s) => s.streak >= 100 },
  { slug: "dia_perfeito", title: "Dia Impecável", description: "Concluiu todas as missões do dia.", icon: "◉", rarity: "rare", xp: 60, check: (s) => s.perfectDay },
  { slug: "stat_25", title: "Atributo Desperto", description: "Um atributo chegou a 25.", icon: "▲", rarity: "rare", xp: 120, check: (s) => Object.values(s.stats).some((v) => v >= 25) },
  { slug: "stat_50", title: "Atributo Lendário", description: "Um atributo chegou a 50.", icon: "♦", rarity: "legendary", xp: 600, check: (s) => Object.values(s.stats).some((v) => v >= 50) },
  rankAch("D", "common", 100),
  rankAch("C", "rare", 250),
  rankAch("B", "rare", 500),
  rankAch("A", "epic", 1000),
  rankAch("S", "epic", 2000),
  rankAch("SS", "legendary", 4000),
  rankAch("SSS", "legendary", 8000),
];
