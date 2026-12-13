import type { Quest } from "@prisma/client";
import type {
  GameAchievement,
  GameBoard,
  GameDungeon,
  GameEvent,
  GameOutcome,
  GameProfile,
  GameQuest,
  QuestSourceType,
  QuestType,
  StatKey,
} from "@orion/types";
import { prisma } from "../db/prisma.js";
import {
  ACHIEVEMENTS,
  HABIT_XP,
  STAT_CATEGORY,
  STAT_KEYS,
  SYSTEM_QUEST_TARGET,
  SYSTEM_QUEST_XP,
  applyMultiplier,
  computeStreak,
  dayKey,
  dungeonBoss,
  dungeonDamage,
  hunterClass,
  shiftDay,
  skillTree,
  weekStart,
  inferStat,
  levelFromXp,
  nextRank,
  rankForLevel,
  statValue,
  streakMultiplier,
  taskXp,
  titleFor,
} from "./rules.js";
import { getUserTz } from "./tz.js";
import { GATE_SOURCE, checkGateProgress, ensureGate } from "./gates.js";
import { awakeningEvents, computeAwakening } from "./awakening.js";
import { gradeFor, habitLogCounts, shadowPromotion } from "./shadows.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · motor do jogo

   Fonte única de verdade: tabelas Quest, XPEvent e Achievement.

   Loop:
     hábitos + tarefas do dia ──► missões diárias (ensureDailyQuests)
     concluir missão ──► marca o hábito / conclui a tarefa ──► XP (com streak)
     marcar hábito / concluir tarefa em outro lugar ──► conclui a missão
     desmarcar ──► estorna o XP daquela missão
     depois de cada ação: missão do Sistema, conquistas, level/rank up
═══════════════════════════════════════════════════════════════════ */

const SYSTEM_QUEST_ID = "daily_training";
const MAX_TASK_QUESTS = 10;

const isStat = (s: string | null | undefined): s is StatKey =>
  !!s && (STAT_KEYS as readonly string[]).includes(s);

// ── Mapeamento ───────────────────────────────────────────────────

function toGameQuest(q: Quest): GameQuest {
  return {
    id: q.id,
    title: q.title,
    description: q.description,
    category: q.category,
    stat: isStat(q.stat) ? q.stat : "vontade",
    type: (["daily", "weekly", "system", "epic"].includes(q.type) ? q.type : "daily") as QuestType,
    xpReward: q.xpReward,
    completed: q.completed,
    completedAt: q.completedAt?.toISOString() ?? null,
    day: q.day,
    source: q.sourceType && q.sourceId
      ? { type: q.sourceType as QuestSourceType, id: q.sourceId }
      : null,
  };
}

// ── Perfil ───────────────────────────────────────────────────────

export async function computeProfile(userId: string, tz?: string): Promise<GameProfile> {
  const zone = tz ?? (await getUserTz(userId));
  const today = dayKey(new Date(), zone);
  const since = new Date(Date.now() - 36 * 3600 * 1000);

  const [xpSum, byStat, completedQuests, todayQuests, recentXp, unlocked] = await Promise.all([
    prisma.xPEvent.aggregate({ where: { userId }, _sum: { amount: true } }),
    prisma.xPEvent.groupBy({ by: ["stat"], where: { userId, stat: { not: null } }, _sum: { amount: true } }),
    prisma.quest.findMany({ where: { userId, completed: true }, select: { day: true, completedAt: true } }),
    prisma.quest.findMany({ where: { userId, day: today, type: { not: "gate" } }, select: { completed: true } }),
    prisma.xPEvent.findMany({ where: { userId, createdAt: { gte: since } }, select: { amount: true, createdAt: true } }),
    prisma.achievement.findMany({ where: { userId }, select: { slug: true, unlockedAt: true } }),
  ]);

  const totalXp = Math.max(0, xpSum._sum.amount ?? 0);
  const lvl = levelFromXp(totalXp);
  const rank = rankForLevel(lvl.level);

  const stats = Object.fromEntries(STAT_KEYS.map((k) => [k, statValue(0)])) as Record<StatKey, number>;
  for (const row of byStat) {
    if (isStat(row.stat)) stats[row.stat] = statValue(row._sum.amount ?? 0);
  }

  const activeDays = completedQuests.map((q) => q.day ?? (q.completedAt ? dayKey(q.completedAt, zone) : null))
    .filter((d): d is string => !!d);
  const streak = computeStreak(activeDays, today);

  const unlockedMap = new Map(unlocked.map((a) => [a.slug, a.unlockedAt.toISOString()]));
  const achievements: GameAchievement[] = ACHIEVEMENTS.map(({ check: _c, xp: _x, ...a }) => ({
    ...a,
    unlockedAt: unlockedMap.get(a.slug) ?? null,
  }));

  return {
    totalXp,
    level: lvl.level,
    xpIntoLevel: lvl.xpIntoLevel,
    xpForNext: lvl.xpForNext,
    progress: lvl.progress,
    rank,
    title: titleFor(rank),
    nextRank: nextRank(lvl.level),
    stats,
    streak,
    // vale pelos dias anteriores: fica estável ao longo do dia
    multiplier: streakMultiplier(streak.activeToday ? streak.current - 1 : streak.current),
    today: {
      completed: todayQuests.filter((q) => q.completed).length,
      total: todayQuests.length,
      xp: recentXp.filter((e) => dayKey(e.createdAt, zone) === today).reduce((s, e) => s + e.amount, 0),
    },
    achievements,
    hunterClass: hunterClass(stats),
    skills: skillTree(stats),
  };
}

// ── Dungeon semanal ──────────────────────────────────────────────

const DUNGEON_SOURCE = "dungeon";

/**
 * Estado da dungeon da semana (chefe, vida, dano causado).
 * A vida do chefe é fixada pelo nível no início da semana — subir de nível
 * no meio da semana não faz o chefe crescer.
 */
export async function computeDungeon(userId: string, totalXp: number, tz: string): Promise<GameDungeon> {
  const today = dayKey(new Date(), tz);
  const week = weekStart(today);
  // margem de 8 dias e filtro pelo dia no fuso do usuário
  const since = new Date(Date.now() - 8 * 24 * 3600 * 1000);
  const [recent, defeats] = await Promise.all([
    prisma.xPEvent.findMany({
      where: { userId, createdAt: { gte: since } },
      select: { amount: true, stat: true, source: true, createdAt: true },
    }),
    prisma.xPEvent.findMany({ where: { userId, source: DUNGEON_SOURCE }, select: { detail: true } }),
  ]);
  const end = shiftDay(week, 6);
  const thisWeek = recent.filter((e) => {
    const d = dayKey(e.createdAt, tz);
    return d >= week && d <= end;
  });
  const startLevel = levelFromXp(totalXp - thisWeek.reduce((s, e) => s + e.amount, 0)).level;
  const boss = dungeonBoss(week, startLevel);
  const damage = dungeonDamage(thisWeek.filter((e) => e.source.startsWith("quest:")), boss.weakness);
  const defeated = defeats.some((d) => d.detail === week);
  return {
    week,
    name: boss.name,
    epithet: boss.epithet,
    icon: boss.icon,
    lore: boss.lore,
    weakness: boss.weakness,
    hp: boss.hp,
    damage: Math.min(damage, boss.hp),
    hpLeft: defeated ? 0 : Math.max(0, 1 - damage / boss.hp),
    reward: boss.reward,
    defeated,
    defeatedCount: defeats.length,
  };
}

/** Se o dano da semana venceu o chefe, dá a recompensa uma única vez. */
async function checkBoss(userId: string, totalXp: number, tz: string): Promise<GameEvent[]> {
  const d = await computeDungeon(userId, totalXp, tz);
  if (d.defeated || d.damage < d.hp) return [];
  const exists = await prisma.xPEvent.findFirst({ where: { userId, source: DUNGEON_SOURCE, detail: d.week } });
  if (exists) return [];
  await prisma.xPEvent.create({ data: { userId, amount: d.reward, source: DUNGEON_SOURCE, detail: d.week } });
  return [
    { kind: "boss_defeated", boss: `${d.name}, ${d.epithet}`, reward: d.reward },
    { kind: "xp", amount: d.reward, stat: null, reason: `Chefe derrotado: ${d.name}` },
  ];
}

// ── Geração das missões do dia ───────────────────────────────────

interface DesiredQuest {
  sourceType: QuestSourceType;
  sourceId: string;
  title: string;
  description: string;
  stat: StatKey;
  xpReward: number;
  type: QuestType;
  /** já está feito (hábito marcado antes da missão existir) */
  alreadyDone?: boolean;
}

async function desiredQuests(userId: string, today: string, tz: string): Promise<DesiredQuest[]> {
  const horizon = new Date(Date.now() + 48 * 3600 * 1000);
  const [habits, todayLogs, tasks] = await Promise.all([
    prisma.habit.findMany({ where: { userId, archivedAt: null }, orderBy: { createdAt: "asc" } }),
    prisma.habitLog.findMany({ where: { date: today, habit: { userId } }, select: { habitId: true } }),
    prisma.task.findMany({
      where: {
        userId,
        parentId: null,
        status: { in: ["todo", "doing"] },
        OR: [{ scheduledFor: { lte: horizon } }, { dueAt: { lte: horizon } }],
      },
      orderBy: [{ priority: "asc" }, { dueAt: "asc" }],
      take: 40,
    }),
  ]);
  const checked = new Set(todayLogs.map((l) => l.habitId));
  // sombras com patente rendem mais XP no próprio ritual
  const logCounts = habits.length ? await habitLogCounts(userId, habits.map((h) => h.id)) : new Map<string, number>();

  const out: DesiredQuest[] = habits.map((h) => {
    const stat = inferStat(h.name);
    return {
      sourceType: "habit",
      sourceId: h.id,
      title: h.name,
      description: h.streak > 0 ? `Ritual diário · ${h.streak} dia(s) seguidos` : "Ritual diário",
      stat,
      xpReward: Math.round(HABIT_XP * (1 + gradeFor(logCounts.get(h.id) ?? 0).bonus)),
      type: "daily",
      alreadyDone: checked.has(h.id),
    };
  });

  const dueTasks = tasks
    .map((t) => {
      const when = t.scheduledFor ?? t.dueAt;
      return { t, key: when ? dayKey(when, tz) : null };
    })
    .filter(({ key }) => key !== null && key <= today)
    .slice(0, MAX_TASK_QUESTS);

  for (const { t, key } of dueTasks) {
    out.push({
      sourceType: "task",
      sourceId: t.id,
      title: t.title,
      description: key! < today ? `Missão atrasada desde ${key!.slice(8, 10)}/${key!.slice(5, 7)}` : "Missão do dia",
      stat: inferStat(t.title, "foco"),
      xpReward: taskXp(t.priority, t.energy),
      type: "daily",
    });
  }

  out.push({
    sourceType: "system",
    sourceId: SYSTEM_QUEST_ID,
    title: "Treinamento Diário",
    description: `Conclua ${SYSTEM_QUEST_TARGET} missões hoje.`,
    stat: "vontade",
    xpReward: SYSTEM_QUEST_XP,
    type: "system",
  });
  return out;
}

/** Cria o que falta das missões de hoje e sincroniza com o estado real. */
async function ensureDailyQuests(userId: string, tz: string): Promise<{ quests: Quest[]; events: GameEvent[] }> {
  const today = dayKey(new Date(), tz);
  const desired = await desiredQuests(userId, today, tz);

  await prisma.quest.createMany({
    data: desired.map((d) => ({
      userId,
      title: d.title,
      description: d.description,
      category: STAT_CATEGORY[d.stat],
      stat: d.stat,
      xpReward: d.xpReward,
      steps: [],
      type: d.type,
      day: today,
      sourceType: d.sourceType,
      sourceId: d.sourceId,
      // hábito já marcado antes de a missão existir: entra concluída, sem XP retroativo
      completed: d.alreadyDone ?? false,
      completedAt: d.alreadyDone ? new Date() : null,
    })),
    skipDuplicates: true,
  });

  let quests = await prisma.quest.findMany({ where: { userId, day: today }, orderBy: { createdAt: "asc" } });

  // Sincronia: ações feitas fora do NEXUS (chat/IA, outra tela, outro dispositivo)
  const events: GameEvent[] = [];
  const desiredKeys = new Set(desired.map((d) => `${d.sourceType}:${d.sourceId}`));
  const openTaskIds = quests.filter((q) => !q.completed && q.sourceType === "task").map((q) => q.sourceId!);
  const openHabitIds = quests.filter((q) => !q.completed && q.sourceType === "habit").map((q) => q.sourceId!);

  const [doneTasks, checkedHabits] = await Promise.all([
    openTaskIds.length
      ? prisma.task.findMany({ where: { id: { in: openTaskIds }, status: "done" }, select: { id: true } })
      : Promise.resolve([]),
    openHabitIds.length
      ? prisma.habitLog.findMany({ where: { habitId: { in: openHabitIds }, date: today }, select: { habitId: true } })
      : Promise.resolve([]),
  ]);
  const doneSet = new Set([...doneTasks.map((t) => `task:${t.id}`), ...checkedHabits.map((h) => `habit:${h.habitId}`)]);

  let changed = false;
  for (const q of quests) {
    if (q.completed || q.sourceType === "system" || q.sourceType === GATE_SOURCE) continue;
    const key = `${q.sourceType}:${q.sourceId}`;
    if (doneSet.has(key)) {
      const r = await completeQuestCore(userId, q, tz);
      events.push(...r.events);
      changed = true;
    } else if (!desiredKeys.has(key)) {
      // hábito arquivado, tarefa apagada/remarcada: some da lista de hoje
      await prisma.quest.deleteMany({ where: { id: q.id, completed: false } });
      changed = true;
    }
  }
  if (changed) {
    quests = await prisma.quest.findMany({ where: { userId, day: today }, orderBy: { createdAt: "asc" } });
  }
  return { quests, events };
}

// ── Concluir / estornar ──────────────────────────────────────────

/** Snapshot mínimo para comparar antes/depois. */
type Snap = Pick<GameProfile, "level" | "rank" | "streak">;

function diffEvents(before: Snap, after: GameProfile): GameEvent[] {
  const ev: GameEvent[] = [];
  if (after.level > before.level) ev.push({ kind: "level_up", from: before.level, to: after.level });
  if (after.rank !== before.rank && after.level > before.level) ev.push({ kind: "rank_up", from: before.rank, to: after.rank });
  if (!before.streak.activeToday && after.streak.activeToday && after.streak.current >= 2) {
    ev.push({ kind: "streak", days: after.streak.current });
  }
  return ev;
}

async function unlockAchievements(userId: string, profile: GameProfile, tz: string): Promise<GameEvent[]> {
  const [questsCompleted, todayQuests, bosses] = await Promise.all([
    prisma.quest.count({ where: { userId, completed: true } }),
    prisma.quest.findMany({ where: { userId, day: dayKey(new Date(), tz), type: { not: "gate" } }, select: { completed: true } }),
    prisma.xPEvent.count({ where: { userId, source: DUNGEON_SOURCE } }),
  ]);
  const snapshot = {
    bosses,
    level: profile.level,
    rank: profile.rank,
    questsCompleted,
    streak: profile.streak.current,
    stats: profile.stats,
    perfectDay: todayQuests.length >= SYSTEM_QUEST_TARGET && todayQuests.every((q) => q.completed),
  };
  const already = new Set(profile.achievements.filter((a) => a.unlockedAt).map((a) => a.slug));
  const events: GameEvent[] = [];

  for (const def of ACHIEVEMENTS) {
    if (already.has(def.slug) || !def.check(snapshot)) continue;
    try {
      const row = await prisma.achievement.create({
        data: { userId, slug: def.slug, title: def.title, description: def.description, icon: def.icon, rarity: def.rarity },
      });
      if (def.xp > 0) {
        await prisma.xPEvent.create({ data: { userId, amount: def.xp, source: "achievement", detail: def.title } });
        events.push({ kind: "xp", amount: def.xp, stat: null, reason: `Conquista: ${def.title}` });
      }
      const { check: _c, xp: _x, ...pub } = def;
      events.push({ kind: "achievement", achievement: { ...pub, unlockedAt: row.unlockedAt.toISOString() } });
    } catch {
      /* corrida com outra requisição (unique userId+slug): ignora */
    }
  }
  return events;
}

/** Marca a missão como concluída e dá o XP. Não mexe no hábito/tarefa de origem. */
async function completeQuestCore(userId: string, quest: Quest, tz: string): Promise<GameOutcome> {
  const before = await computeProfile(userId, tz);

  // idempotente: só quem virar o flag ganha o XP
  const flipped = await prisma.quest.updateMany({
    where: { id: quest.id, userId, completed: false },
    data: { completed: true, completedAt: new Date() },
  });
  if (flipped.count === 0) return { xpGained: 0, events: [], profile: before };

  const events: GameEvent[] = [];
  const stat = isStat(quest.stat) ? quest.stat : null;
  const amount = applyMultiplier(quest.xpReward, before.multiplier);
  await prisma.xPEvent.create({
    data: { userId, amount, source: `quest:${quest.sourceType ?? "free"}`, detail: quest.title, stat, questId: quest.id },
  });
  events.push({ kind: "xp", amount, stat, reason: quest.title });
  let xpGained = amount;

  // Missão do Sistema: N missões no dia
  if (quest.type !== "system" && quest.day) {
    const doneToday = await prisma.quest.count({
      where: { userId, day: quest.day, completed: true, type: { not: "system" } },
    });
    if (doneToday >= SYSTEM_QUEST_TARGET) {
      const sys = await prisma.quest.findFirst({
        where: { userId, day: quest.day, sourceType: "system", sourceId: SYSTEM_QUEST_ID, completed: false },
      });
      if (sys) {
        const ok = await prisma.quest.updateMany({
          where: { id: sys.id, completed: false },
          data: { completed: true, completedAt: new Date() },
        });
        if (ok.count > 0) {
          const bonus = applyMultiplier(sys.xpReward, before.multiplier);
          await prisma.xPEvent.create({
            data: { userId, amount: bonus, source: "quest:system", detail: sys.title, stat: sys.stat, questId: sys.id },
          });
          events.push({ kind: "xp", amount: bonus, stat: isStat(sys.stat) ? sys.stat : null, reason: sys.title });
          xpGained += bonus;
        }
      }
    }
  }

  // Portão aberto de atributo: esta missão pode ter fechado o objetivo
  if (quest.type !== "gate") {
    const gateEvents = await checkGateProgress(userId, tz).catch(() => [] as GameEvent[]);
    events.push(...gateEvents);
    xpGained += gateEvents.reduce((s, e) => s + (e.kind === "xp" ? e.amount : 0), 0);
  }

  let after = await computeProfile(userId, tz);
  const bossEvents = await checkBoss(userId, after.totalXp, tz);
  if (bossEvents.length) {
    events.push(...bossEvents);
    xpGained += bossEvents.reduce((s, e) => s + (e.kind === "xp" ? e.amount : 0), 0);
    after = await computeProfile(userId, tz);
  }
  const achEvents = await unlockAchievements(userId, after, tz);
  if (achEvents.length) {
    events.push(...achEvents);
    xpGained += achEvents.reduce((s, e) => s + (e.kind === "xp" ? e.amount : 0), 0);
    after = await computeProfile(userId, tz);
  }
  events.push(...diffEvents(before, after));
  return { xpGained, events, profile: after };
}

/** Desfaz a conclusão e estorna o XP que aquela missão gerou. */
async function revokeQuestCore(userId: string, quest: Quest, tz: string): Promise<GameOutcome> {
  const flipped = await prisma.quest.updateMany({
    where: { id: quest.id, userId, completed: true },
    data: { completed: false, completedAt: null },
  });
  if (flipped.count === 0) return { xpGained: 0, events: [], profile: await computeProfile(userId, tz) };

  const earned = await prisma.xPEvent.aggregate({ where: { userId, questId: quest.id }, _sum: { amount: true } });
  const net = earned._sum.amount ?? 0;
  const events: GameEvent[] = [];
  if (net > 0) {
    await prisma.xPEvent.create({
      data: { userId, amount: -net, source: "quest:revoke", detail: quest.title, stat: quest.stat, questId: quest.id },
    });
    events.push({ kind: "xp", amount: -net, stat: isStat(quest.stat) ? quest.stat : null, reason: `Desfeito: ${quest.title}` });
  }
  return { xpGained: -net, events, profile: await computeProfile(userId, tz) };
}

// ── API pública ──────────────────────────────────────────────────

export async function getBoard(userId: string): Promise<GameBoard & { events: GameEvent[] }> {
  const tz = await getUserTz(userId);
  const { quests, events } = await ensureDailyQuests(userId, tz);
  const profile = await computeProfile(userId, tz);
  const [dungeon, gateRes, awakening] = await Promise.all([
    computeDungeon(userId, profile.totalXp, tz),
    ensureGate(userId, tz, profile.rank).catch((e) => {
      console.warn("[gate]", e instanceof Error ? e.message : e);
      return { gate: null, events: [] as GameEvent[] };
    }),
    computeAwakening(userId, tz),
  ]);
  const awaken = await awakeningEvents(userId, awakening).catch(() => [] as GameEvent[]);
  return {
    profile,
    quests: quests.filter((q) => q.sourceType !== GATE_SOURCE).map(toGameQuest),
    dungeon,
    gate: gateRes.gate,
    awakening,
    events: [...events, ...gateRes.events, ...awaken],
  };
}

export async function getProfile(userId: string): Promise<GameProfile> {
  return computeProfile(userId);
}

/**
 * Concluir/desfazer uma missão pela tela de Missões.
 * Propaga para a origem: marca o hábito de hoje ou conclui a tarefa.
 */
export async function setQuestCompleted(userId: string, questId: string, completed: boolean): Promise<GameOutcome> {
  const tz = await getUserTz(userId);
  const quest = await prisma.quest.findFirst({ where: { id: questId, userId } });
  if (!quest) throw new Error("Missão não encontrada");
  if (quest.sourceType === "system") throw new Error("A missão do Sistema se completa sozinha.");
  if (quest.sourceType === GATE_SOURCE) throw new Error("Portões se fecham pelo próprio objetivo.");

  if (quest.sourceType === "habit" && quest.sourceId) {
    const { toggleToday } = await import("../modules/habits.service.js");
    const today = dayKey(new Date(), tz);
    const log = await prisma.habitLog.findUnique({ where: { habitId_date: { habitId: quest.sourceId, date: today } } });
    if (!!log !== completed) await toggleToday(userId, quest.sourceId);
  }

  if (quest.sourceType === "task" && quest.sourceId) {
    const task = await prisma.task.findFirst({ where: { id: quest.sourceId, userId } });
    if (task) {
      const life = await import("../modules/life.service.js");
      if (completed && task.status !== "done") {
        if (task.isRecurring) await life.completeRecurring(userId, task.id);
        else await life.updateTask(userId, { id: task.id, status: "done" });
      } else if (!completed && task.status === "done") {
        await life.updateTask(userId, { id: task.id, status: "todo" });
      }
    }
  }

  return completed ? completeQuestCore(userId, quest, tz) : revokeQuestCore(userId, quest, tz);
}

/** Gancho: hábito marcado/desmarcado em qualquer tela. */
export async function onHabitToggled(userId: string, habitId: string, checked: boolean): Promise<GameOutcome> {
  const tz = await getUserTz(userId);
  const today = dayKey(new Date(), tz);
  if (checked) {
    // garante a missão (hábito criado depois da geração do dia)
    await ensureDailyQuests(userId, tz);
  }
  const quest = await prisma.quest.findFirst({ where: { userId, day: today, sourceType: "habit", sourceId: habitId } });
  const promo = checked ? await shadowPromotion(userId, habitId).catch(() => [] as GameEvent[]) : [];
  if (!quest) return { xpGained: 0, events: promo, profile: await computeProfile(userId, tz) };
  const out = checked ? await completeQuestCore(userId, quest, tz) : await revokeQuestCore(userId, quest, tz);
  return { ...out, events: [...out.events, ...promo] };
}

/** Gancho: status de tarefa mudou (concluída ou reaberta). */
export async function onTaskStatusChanged(userId: string, taskId: string, wasDone: boolean, isDone: boolean): Promise<GameOutcome | null> {
  if (wasDone === isDone) return null;
  const tz = await getUserTz(userId);
  const today = dayKey(new Date(), tz);

  let quest = await prisma.quest.findFirst({ where: { userId, day: today, sourceType: "task", sourceId: taskId } });

  if (isDone) {
    if (!quest) {
      // tarefa que não era do dia: vira missão avulsa de hoje
      const task = await prisma.task.findFirst({ where: { id: taskId, userId } });
      if (!task) return null;
      const stat = inferStat(task.title, "foco");
      await prisma.quest.createMany({
        data: [{
          userId, title: task.title, description: "Missão avulsa", category: STAT_CATEGORY[stat], stat,
          xpReward: taskXp(task.priority, task.energy), steps: [], type: "daily", day: today,
          sourceType: "task", sourceId: task.id,
        }],
        skipDuplicates: true,
      });
      quest = await prisma.quest.findFirst({ where: { userId, day: today, sourceType: "task", sourceId: taskId } });
      if (!quest) return null;
    }
    return completeQuestCore(userId, quest, tz);
  }
  return quest ? revokeQuestCore(userId, quest, tz) : null;
}

/** Versão "não pode quebrar a ação principal" dos ganchos. */
export async function safeGame<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    console.warn("[game] falha ao atualizar o jogo:", err instanceof Error ? err.message : err);
    return null;
  }
}
