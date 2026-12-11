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
  /** Chefes semanais derrotados */
  bosses?: number;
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
  { slug: "boss_1", title: "Primeira Dungeon", description: "Derrotou o primeiro chefe semanal.", icon: "⚔", rarity: "rare", xp: 100, check: (s) => (s.bosses ?? 0) >= 1 },
  { slug: "boss_4", title: "Caçador(a) de Chefes", description: "4 chefes semanais derrotados.", icon: "☠", rarity: "epic", xp: 300, check: (s) => (s.bosses ?? 0) >= 4 },
  { slug: "boss_12", title: "Conquistador(a) de Dungeons", description: "12 chefes semanais derrotados.", icon: "♛", rarity: "legendary", xp: 1000, check: (s) => (s.bosses ?? 0) >= 12 },
  rankAch("D", "common", 100),
  rankAch("C", "rare", 250),
  rankAch("B", "rare", 500),
  rankAch("A", "epic", 1000),
  rankAch("S", "epic", 2000),
  rankAch("SS", "legendary", 4000),
  rankAch("SSS", "legendary", 8000),
];

// ── Classe do caçador (avatar que evolui) ────────────────────────

/** Classe pelos dois atributos mais fortes. Muda conforme você evolui. */
const CLASS_TABLE: Record<string, { name: string; sigil: string; motto: string }> = {
  "forca+vitalidade": { name: "Guardiã(o)", sigil: "⛨", motto: "Corpo forte, presença inabalável." },
  "forca+vontade": { name: "Berserker", sigil: "⚔", motto: "Nada te para quando decide." },
  "forca+foco": { name: "Duelista", sigil: "✕", motto: "Precisão e potência no mesmo golpe." },
  "forca+intelecto": { name: "Paladino(a)", sigil: "✠", motto: "Força guiada por estudo." },
  "forca+carisma": { name: "Capitã(o)", sigil: "⚑", motto: "Lidera pelo exemplo." },
  "foco+intelecto": { name: "Arcanista", sigil: "✶", motto: "Mente afiada, trabalho profundo." },
  "foco+vontade": { name: "Assassina(o) Silenciosa(o)", sigil: "☾", motto: "Disciplina invisível, resultado certeiro." },
  "foco+vitalidade": { name: "Monge", sigil: "◎", motto: "Calma que vira foco." },
  "foco+carisma": { name: "Estrategista", sigil: "♜", motto: "Planeja e move pessoas." },
  "intelecto+vontade": { name: "Erudita(o)", sigil: "✎", motto: "Aprender todo dia é seu ritual." },
  "intelecto+vitalidade": { name: "Alquimista", sigil: "⚗", motto: "Conhecimento que cuida." },
  "intelecto+carisma": { name: "Bardo", sigil: "♪", motto: "Ideias que encantam." },
  "vontade+vitalidade": { name: "Asceta", sigil: "✧", motto: "Constância acima de tudo." },
  "vontade+carisma": { name: "Comandante", sigil: "♔", motto: "Firmeza que inspira." },
  "vitalidade+carisma": { name: "Curandeira(o)", sigil: "✚", motto: "Energia que contagia." },
};

export interface HunterClassInfo {
  key: string;
  name: string;
  sigil: string;
  motto: string;
  primary: StatKey;
  secondary: StatKey;
  /** 1..5: evolui com a soma dos dois atributos principais */
  tier: number;
}

export function hunterClass(stats: Record<StatKey, number>): HunterClassInfo {
  const sorted = [...STAT_KEYS].sort((a, b) => stats[b] - stats[a] || STAT_KEYS.indexOf(a) - STAT_KEYS.indexOf(b));
  const [primary, secondary] = sorted as [StatKey, StatKey];
  const key = [primary, secondary].sort((a, b) => STAT_KEYS.indexOf(a) - STAT_KEYS.indexOf(b)).join("+");
  const sum = stats[primary] + stats[secondary];
  const tier = sum >= 120 ? 5 : sum >= 80 ? 4 : sum >= 50 ? 3 : sum >= 30 ? 2 : 1;
  const allBase = STAT_KEYS.every((k) => stats[k] === STAT_BASE);
  const info = allBase
    ? { name: "Desperta(o)", sigil: "✦", motto: "Sua classe surge com as primeiras missões." }
    : CLASS_TABLE[key]!;
  return { key: allBase ? "novice" : key, ...info, primary, secondary, tier };
}

// ── Skill tree ───────────────────────────────────────────────────

export const SKILL_TIERS = [15, 25, 40, 60] as const;

const SKILL_NAMES: Record<StatKey, [string, string, string, string]> = {
  forca: ["Passo Firme", "Resistência", "Corpo de Aço", "Titã"],
  foco: ["Atenção Plena", "Fluxo", "Mente Afiada", "Visão de Águia"],
  vontade: ["Primeiro Passo", "Constância", "Inabalável", "Vontade de Ferro"],
  intelecto: ["Curiosidade", "Estudo Profundo", "Sabedoria", "Mente Arcana"],
  vitalidade: ["Respiro", "Energia Estável", "Regeneração", "Fonte da Vida"],
  carisma: ["Presença", "Conexão", "Influência", "Magnetismo"],
};

const SKILL_DESC: Record<StatKey, string> = {
  forca: "Missões de corpo e movimento",
  foco: "Trabalho profundo e projetos",
  vontade: "Disciplina e rituais",
  intelecto: "Estudo e leitura",
  vitalidade: "Sono, saúde e descanso",
  carisma: "Pessoas e relações",
};

export interface SkillNodeInfo { stat: StatKey; tier: number; name: string; requires: number; unlocked: boolean }

export function skillTree(stats: Record<StatKey, number>): Array<{ stat: StatKey; label: string; description: string; value: number; nodes: SkillNodeInfo[] }> {
  return STAT_KEYS.map((stat) => ({
    stat,
    label: STAT_LABELS[stat],
    description: SKILL_DESC[stat],
    value: stats[stat],
    nodes: SKILL_TIERS.map((requires, i) => ({
      stat, tier: i + 1, name: SKILL_NAMES[stat][i]!, requires, unlocked: stats[stat] >= requires,
    })),
  }));
}

// ── Dungeon semanal ──────────────────────────────────────────────

/** Segunda-feira da semana do dia informado (YYYY-MM-DD). */
export function weekStart(today: string): string {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  return shiftDay(today, -((dow + 6) % 7));
}

const BOSSES: ReadonlyArray<{ name: string; epithet: string; icon: string; weakness: StatKey; lore: string }> = [
  { name: "Procrastinor", epithet: "o Devorador de Horas", icon: "⌛", weakness: "foco", lore: "Alimenta-se de tudo que fica para amanhã." },
  { name: "Letargia", epithet: "a Rainha do Sofá", icon: "☁", weakness: "forca", lore: "Seu toque deixa os músculos pesados." },
  { name: "Ruído", epithet: "o Senhor das Notificações", icon: "✺", weakness: "foco", lore: "Mil vozes pedindo sua atenção ao mesmo tempo." },
  { name: "Insônia", epithet: "a Sombra da Madrugada", icon: "☾", weakness: "vitalidade", lore: "Rouba o descanso de quem não cuida do corpo." },
  { name: "Caos", epithet: "o Desordeiro", icon: "✷", weakness: "vontade", lore: "Floresce onde não há rotina." },
  { name: "Névoa", epithet: "a Ladra de Ideias", icon: "≋", weakness: "intelecto", lore: "Apaga o que você não revisou." },
  { name: "Isolamento", epithet: "o Muro Silencioso", icon: "▣", weakness: "carisma", lore: "Cresce a cada mensagem não respondida." },
];

function hashKey(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const DUNGEON_WEAKNESS_MULT = 2;

export function dungeonBoss(week: string, level: number) {
  const b = BOSSES[hashKey(week) % BOSSES.length]!;
  const hp = Math.round(320 + level * 45);
  const reward = Math.round(120 + level * 12);
  return { ...b, hp, reward };
}

/**
 * Dano = XP de missões da semana; o atributo fraco do chefe causa dano dobrado.
 * Estornos (valores negativos) desfazem o dano da missão desmarcada.
 */
export function dungeonDamage(events: Array<{ amount: number; stat: string | null }>, weakness: StatKey): number {
  const total = events.reduce((s, e) => s + e.amount * (e.stat === weakness ? DUNGEON_WEAKNESS_MULT : 1), 0);
  return Math.max(0, total);
}

// ── Social ───────────────────────────────────────────────────────

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Código de amigo legível (sem 0/O/1/I), estável por usuário. */
export function friendCodeFor(userId: string, salt = 0): string {
  let h = hashKey(`${userId}:${salt}`);
  let h2 = hashKey(`${salt}:${userId}:nexus`);
  let out = "";
  for (let i = 0; i < 8; i++) {
    const src = i < 4 ? h : h2;
    out += CODE_ALPHABET[src % CODE_ALPHABET.length];
    if (i < 4) h = Math.floor(h / CODE_ALPHABET.length); else h2 = Math.floor(h2 / CODE_ALPHABET.length);
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export function normalizeFriendCode(input: string): string {
  const c = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : input.trim().toUpperCase();
}

/** Raid em grupo: meta semanal somando o XP de missões do grupo. */
export function raidTarget(memberLevels: number[]): number {
  return memberLevels.reduce((s, l) => s + 250 + l * 30, 0);
}
export const RAID_REWARD = 150;
