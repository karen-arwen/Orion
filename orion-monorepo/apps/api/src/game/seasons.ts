import type { FinanceGame, GameEvent, GameOutcome, HunterRank, LumiPet, MonthReplay, Season, StatKey } from "@orion/types";
import { prisma } from "../db/prisma.js";
import { STAT_KEYS, dayKey, levelFromXp, rankForLevel, shiftDay } from "./rules.js";
import { getUserTz } from "./tz.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · ciclos longos
     Temporada — um trimestre, com nome e 30 degraus de recompensas
                 visuais (auras da Lumi, títulos, molduras)
     Pet       — Brasa, a criaturinha que mora com a Lumi: cresce com os
                 dias ativos, fica com fome quando você some
     Finanças  — cofres (metas), dias sem gasto e orçamento em dia viram XP
     Replay    — o mês como capítulo, para a capa estilo manhwa
     Foco      — sessão concluída vira XP de Foco
═══════════════════════════════════════════════════════════════════ */

// ── Temporada ────────────────────────────────────────────────────

const SEASON_NAMES: Array<[string, string]> = [
  ["Brasa", "o ano acende"],
  ["Maré Alta", "o meio do caminho"],
  ["Colheita", "o que você plantou"],
  ["Coroa de Inverno", "o fechamento"],
];

export const SEASON_TIER_XP = 400;
export const SEASON_MAX_TIER = 30;

const SEASON_REWARDS: Array<{ tier: number; label: string; kind: "aura" | "title" | "frame"; value: string }> = [
  { tier: 3, label: "Aura Âmbar", kind: "aura", value: "ambar" },
  { tier: 6, label: "Título: Persistente", kind: "title", value: "Persistente" },
  { tier: 9, label: "Moldura de Cobre", kind: "frame", value: "cobre" },
  { tier: 12, label: "Aura Rubi", kind: "aura", value: "rubi" },
  { tier: 15, label: "Título: Incansável", kind: "title", value: "Incansável" },
  { tier: 18, label: "Moldura de Ônix", kind: "frame", value: "onix" },
  { tier: 21, label: "Aura Jade", kind: "aura", value: "jade" },
  { tier: 24, label: "Título: da Temporada", kind: "title", value: "da Temporada" },
  { tier: 27, label: "Moldura Real", kind: "frame", value: "real" },
  { tier: 30, label: "Aura Eclipse", kind: "aura", value: "eclipse" },
];

export function seasonFor(today: string): { id: string; number: number; name: string; motif: string; start: string; end: string } {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const q = Math.floor((m - 1) / 3);
  const start = `${y}-${String(q * 3 + 1).padStart(2, "0")}-01`;
  const nextStart = q === 3 ? `${y + 1}-01-01` : `${y}-${String(q * 3 + 4).padStart(2, "0")}-01`;
  const [name, motif] = SEASON_NAMES[q]!;
  return { id: `${y}-T${q + 1}`, number: q + 1, name, motif, start, end: shiftDay(nextStart, -1) };
}

export function seasonTier(xp: number): number {
  return Math.min(SEASON_MAX_TIER, Math.floor(Math.max(0, xp) / SEASON_TIER_XP));
}

export async function getSeason(userId: string): Promise<Season> {
  const tz = await getUserTz(userId);
  const today = dayKey(new Date(), tz);
  const s = seasonFor(today);
  const since = new Date(Date.parse(`${s.start}T00:00:00Z`) - 86_400_000);
  const rows = await prisma.xPEvent.findMany({ where: { userId, createdAt: { gte: since } }, select: { amount: true, createdAt: true } });
  const xp = Math.max(0, rows.filter((r) => dayKey(r.createdAt, tz) >= s.start).reduce((a, r) => a + r.amount, 0));
  const tier = seasonTier(xp);
  const daysLeft = Math.round((Date.parse(`${s.end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) + 1;
  return {
    ...s, daysLeft, xp, tier, maxTier: SEASON_MAX_TIER, xpPerTier: SEASON_TIER_XP,
    rewards: SEASON_REWARDS.map((r) => ({ ...r, unlocked: tier >= r.tier })),
  };
}

// ── Pet ──────────────────────────────────────────────────────────

const STAGES: Array<{ at: number; label: string }> = [
  { at: 0, label: "Ovo de brasa" },
  { at: 3, label: "Filhote" },
  { at: 14, label: "Jovem" },
  { at: 40, label: "Adulto" },
  { at: 100, label: "Ancestral" },
];

/** Regra pura: estado do pet. */
export function petState(input: { activeDays: number; daysAway: number; doneToday: number; name?: string | null; hour: number }): LumiPet {
  let stage = 0;
  for (let i = 0; i < STAGES.length; i++) if (input.activeDays >= STAGES[i]!.at) stage = i;
  const next = STAGES[stage + 1];
  // saciedade: cada missão de hoje alimenta; cada dia longe esvazia
  const satiety = Math.max(0, Math.min(1, 0.35 + input.doneToday * 0.22 - input.daysAway * 0.3));
  const mood: LumiPet["mood"] = input.daysAway >= 2 ? "saudoso"
    : input.hour >= 22 || input.hour < 6 ? "sonolento"
    : satiety >= 0.75 ? "radiante" : "contente";
  const name = input.name?.trim() || "Brasa";
  const lines: Record<LumiPet["mood"], string> = {
    radiante: `${name} está dando voltas em volta da Lumi. Barriga cheia de missões.`,
    contente: `${name} cochila perto do orbe, esperando a próxima missão.`,
    sonolento: `${name} se enrolou na cauda. Amanhã tem mais.`,
    saudoso: `${name} ficou na porta esperando você. Uma missão já anima.`,
  };
  return {
    name,
    species: "salamandra de brasa",
    stage: stage as LumiPet["stage"],
    stageLabel: STAGES[stage]!.label,
    satiety,
    mood,
    activeDays: input.activeDays,
    nextStageAt: next?.at ?? null,
    line: stage === 0 && input.activeDays === 0 ? `Um ovo morno apareceu ao lado da Lumi. Conclua missões para chocá-lo.` : lines[mood],
  };
}

export async function getPet(userId: string): Promise<LumiPet> {
  const tz = await getUserTz(userId);
  const today = dayKey(new Date(), tz);
  const [done, pref] = await Promise.all([
    prisma.quest.findMany({ where: { userId, completed: true }, select: { day: true } }),
    prisma.userPreference.findFirst({ where: { userId, key: "pet_name" } }),
  ]);
  const days = [...new Set(done.map((q) => q.day).filter((d): d is string => !!d))].sort();
  const last = days[days.length - 1];
  const daysAway = last ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000) : 0;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return petState({ activeDays: days.length, daysAway, doneToday: done.filter((q) => q.day === today).length, name: pref?.value, hour });
}

export async function renamePet(userId: string, name: string): Promise<void> {
  const value = name.replace(/\s+/g, " ").trim().slice(0, 18) || "Brasa";
  await prisma.userPreference.upsert({
    where: { userId_key_layer: { userId, key: "pet_name", layer: "current" } },
    update: { value, updatedAt: new Date() },
    create: { userId, key: "pet_name", value, layer: "current", confidence: 1 },
  });
}

// ── Finanças gamificadas ─────────────────────────────────────────

export const NO_SPEND_XP = 15;
export const VAULT_MILESTONE_XP = 40;
const VAULT_MARKS = [25, 50, 75, 100];

/** Dias sem gasto seguidos, terminando ontem (hoje ainda está em aberto). */
export function noSpendStreak(spendDays: Set<string>, today: string, firstDay: string | null): number {
  let n = 0;
  let d = shiftDay(today, -1);
  while (!spendDays.has(d) && firstDay && d >= firstDay && n < 365) {
    n++;
    d = shiftDay(d, -1);
  }
  return n;
}

/**
 * Lê as finanças e dá XP de forma idempotente (detail único):
 *   dia sem gasto (dos últimos 7 dias, a partir do 1º lançamento) → +15 Vontade
 *   cofre cruzou 25/50/75/100% → +40 Vontade
 */
export async function getFinanceGame(userId: string): Promise<FinanceGame> {
  const tz = await getUserTz(userId);
  const today = dayKey(new Date(), tz);
  const month = today.slice(0, 7);
  const since = new Date(Date.now() - 62 * 86_400_000);
  const [tx, first, goals, budgets, paid] = await Promise.all([
    prisma.financeTransaction.findMany({ where: { userId, occurredAt: { gte: since } }, select: { type: true, amount: true, category: true, occurredAt: true } }),
    prisma.financeTransaction.findFirst({ where: { userId }, orderBy: { occurredAt: "asc" }, select: { occurredAt: true } }),
    prisma.financeGoal.findMany({ where: { userId, status: { in: ["active", "completed"] } } }),
    prisma.financeBudget.findMany({ where: { userId, month } }),
    prisma.xPEvent.findMany({ where: { userId, source: { startsWith: "finance:" } }, select: { detail: true, amount: true, createdAt: true } }),
  ]);

  const firstDay = first ? dayKey(first.occurredAt, tz) : null;
  const spend = new Set(tx.filter((t) => t.type === "expense").map((t) => dayKey(t.occurredAt, tz)));
  const paidKeys = new Set(paid.map((p) => p.detail));
  const events: GameEvent[] = [];

  // dias sem gasto da última semana (só depois que você começou a registrar)
  if (firstDay) {
    for (let i = 1; i <= 7; i++) {
      const d = shiftDay(today, -i);
      if (d < firstDay || spend.has(d)) continue;
      const key = `nospend:${d}`;
      if (paidKeys.has(key)) continue;
      await prisma.xPEvent.create({ data: { userId, amount: NO_SPEND_XP, source: "finance:nospend", detail: key, stat: "vontade" } });
      paidKeys.add(key);
      events.push({ kind: "xp", amount: NO_SPEND_XP, stat: "vontade", reason: `Dia sem gastos (${d.slice(8)}/${d.slice(5, 7)})` });
    }
  }

  const vaults = [];
  for (const g of goals) {
    const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
    const reached = VAULT_MARKS.filter((m) => pct >= m);
    for (const m of reached) {
      const key = `vault:${g.id}:${m}`;
      if (paidKeys.has(key)) continue;
      await prisma.xPEvent.create({ data: { userId, amount: VAULT_MILESTONE_XP, source: "finance:vault", detail: key, stat: "vontade" } });
      paidKeys.add(key);
      events.push({ kind: "xp", amount: VAULT_MILESTONE_XP, stat: "vontade", reason: `Cofre ${g.name}: ${m}%` });
    }
    vaults.push({ id: g.id, name: g.name, target: g.targetAmount, current: g.currentAmount, pct, milestones: reached });
  }

  const monthSpend = new Map<string, number>();
  for (const t of tx) {
    if (t.type !== "expense" || dayKey(t.occurredAt, tz).slice(0, 7) !== month) continue;
    monthSpend.set(t.category, (monthSpend.get(t.category) ?? 0) + t.amount);
  }
  const budgetsOk = budgets.filter((b) => (monthSpend.get(b.category) ?? 0) <= b.amount).length;

  let noSpendDaysMonth = 0;
  for (let d = `${month}-01`; d < today; d = shiftDay(d, 1)) if (firstDay && d >= firstDay && !spend.has(d)) noSpendDaysMonth++;

  const xpThisMonth = paid.filter((p) => dayKey(p.createdAt, tz).slice(0, 7) === month).reduce((s, p) => s + p.amount, 0)
    + events.reduce((s, e) => s + (e.kind === "xp" ? e.amount : 0), 0);

  return {
    noSpendStreak: noSpendStreak(spend, today, firstDay),
    noSpendDaysMonth,
    vaults,
    budgetsOk,
    budgetsTotal: budgets.length,
    xpThisMonth,
    events,
  };
}

// ── Foco ─────────────────────────────────────────────────────────

/** XP por sessão de foco: 10 min mínimo; 25 min ≈ 35 XP; teto de 90 min. */
export function focusXp(minutes: number): number {
  if (minutes < 10) return 0;
  return Math.round(Math.min(minutes, 90) * 1.4);
}

export async function rewardFocus(userId: string, sessionId: string, minutes: number): Promise<GameOutcome | null> {
  const amount = focusXp(minutes);
  if (!amount) return null;
  const exists = await prisma.xPEvent.findFirst({ where: { userId, source: "quest:focus", detail: sessionId } });
  if (exists) return null;
  const { computeProfile } = await import("./game.service.js");
  const before = await computeProfile(userId);
  await prisma.xPEvent.create({ data: { userId, amount, source: "quest:focus", detail: sessionId, stat: "foco" } });
  const after = await computeProfile(userId);
  const events: GameEvent[] = [{ kind: "xp", amount, stat: "foco", reason: `Modo foco · ${minutes} min` }];
  if (after.level > before.level) events.push({ kind: "level_up", from: before.level, to: after.level });
  if (after.rank !== before.rank) events.push({ kind: "rank_up", from: before.rank, to: after.rank });
  return { xpGained: amount, events, profile: after };
}

// ── Replay do mês ────────────────────────────────────────────────

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const STAT_TITLE: Record<StatKey, string[]> = {
  forca: ["O Corpo Responde", "Peso e Pedra"],
  foco: ["O Silêncio Afiado", "Horas Que Rendem"],
  vontade: ["O Juramento", "Ferro e Promessa"],
  intelecto: ["Páginas Acesas", "A Biblioteca Abre"],
  vitalidade: ["A Fonte", "Raízes Fundas"],
  carisma: ["Vozes na Praça", "Os Laços"],
};

/** Regra pura: título e chamada do capítulo. */
export function replayTitle(topStat: StatKey | null, activeDays: number, daysInMonth: number, xp: number, month: string): { title: string; logline: string } {
  if (!xp) return { title: "O Silêncio Antes", logline: "Um mês em pausa. Todo protagonista tem um." };
  const ratio = activeDays / daysInMonth;
  const pick = topStat ? STAT_TITLE[topStat][Number(month.slice(5)) % 2]! : "O Recomeço";
  const logline = ratio >= 0.8
    ? `${activeDays} dias em campo. Quase nenhum descanso, nenhuma desculpa.`
    : ratio >= 0.5
      ? `${activeDays} dias de luta. O ritmo apareceu e ficou.`
      : `${activeDays} dias de batalha. Poucos, mas contaram.`;
  return { title: pick, logline };
}

export async function getMonthReplay(userId: string, month?: string): Promise<MonthReplay> {
  const tz = await getUserTz(userId);
  const today = dayKey(new Date(), tz);
  const m = month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7);
  const [y, mm] = m.split("-").map(Number) as [number, number];
  const daysInMonth = new Date(Date.UTC(y, mm, 0)).getUTCDate();
  const start = `${m}-01`;
  const end = `${m}-${String(daysInMonth).padStart(2, "0")}`;
  const from = new Date(Date.parse(`${start}T00:00:00Z`) - 86_400_000);
  const to = new Date(Date.parse(`${end}T00:00:00Z`) + 2 * 86_400_000);

  const [events, before, quests, achievements, firstEver] = await Promise.all([
    prisma.xPEvent.findMany({ where: { userId, createdAt: { gte: from, lte: to } }, select: { amount: true, stat: true, source: true, createdAt: true } }),
    prisma.xPEvent.aggregate({ where: { userId, createdAt: { lte: from } }, _sum: { amount: true } }),
    prisma.quest.findMany({ where: { userId, completed: true, day: { gte: start, lte: end } }, select: { day: true, type: true } }),
    prisma.achievement.findMany({ where: { userId, unlockedAt: { gte: from, lte: to } }, select: { title: true, slug: true, unlockedAt: true } }),
    prisma.xPEvent.findFirst({ where: { userId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);

  const inMonth = events.filter((e) => {
    const d = dayKey(e.createdAt, tz);
    return d >= start && d <= end;
  });
  // XP de antes do mês: soma até `from` + o que caiu no dia de folga antes do início
  const pre = (before._sum.amount ?? 0) + events.filter((e) => dayKey(e.createdAt, tz) < start).reduce((s, e) => s + e.amount, 0);
  const xp = inMonth.reduce((s, e) => s + e.amount, 0);
  const daily = Array.from({ length: daysInMonth }, () => 0);
  const byStat = Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Record<StatKey, number>;
  for (const e of inMonth) {
    daily[Number(dayKey(e.createdAt, tz).slice(8)) - 1]! += e.amount;
    if (e.stat && e.stat in byStat && e.amount > 0) byStat[e.stat as StatKey] += e.amount;
  }
  const topStat = Object.values(byStat).some((v) => v > 0)
    ? [...STAT_KEYS].sort((a, b) => byStat[b] - byStat[a])[0]!
    : null;
  const best = daily.reduce((b, v, i) => (v > b.xp ? { day: `${m}-${String(i + 1).padStart(2, "0")}`, xp: v } : b), { day: "", xp: 0 });
  const realQuests = quests.filter((q) => q.type !== "system");
  const activeDays = new Set(realQuests.map((q) => q.day)).size;
  const levelFrom = levelFromXp(Math.max(0, pre)).level;
  const levelTo = levelFromXp(Math.max(0, pre + xp)).level;
  const { title, logline } = replayTitle(topStat, activeDays, daysInMonth, xp, m);

  // capítulo = meses desde o primeiro XP
  const origin = firstEver ? dayKey(firstEver.createdAt, tz).slice(0, 7) : m;
  const [oy, om] = origin.split("-").map(Number) as [number, number];
  const chapter = Math.max(1, (y - oy) * 12 + (mm - om) + 1);

  return {
    month: m,
    chapter,
    title: `${MONTHS[mm - 1]}: ${title}`,
    xp,
    quests: realQuests.length,
    activeDays,
    bestDay: best.xp > 0 ? best : null,
    topStat,
    levelFrom,
    levelTo,
    rank: rankForLevel(levelTo) as HunterRank,
    gates: inMonth.filter((e) => e.source === "gate").length,
    bosses: inMonth.filter((e) => e.source === "dungeon" || e.source === "lifeboss").length,
    achievements: achievements.filter((a) => !a.slug.startsWith("shadow:")).map((a) => a.title).slice(0, 6),
    daily,
    logline,
  };
}
