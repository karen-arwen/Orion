import type { Duel, GameEvent, LifeBoss, LifeBossStep, StatKey } from "@orion/types";
import { prisma } from "../db/prisma.js";
import { STAT_KEYS, dayKey, inferStat, shiftDay } from "./rules.js";
import { getUserTz } from "./tz.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Chefes da vida real e duelos

   Chefe: um problema grande de verdade ("Declarar o IR", "TCC",
   "Mudança"), quebrado em golpes (etapas). Cada golpe tira vida e dá XP
   a quem bateu. Dá para chamar um(a) amigo(a) para lutar junto: os dois
   batem no mesmo chefe. Com prazo, o chefe foge se o prazo passar.

   Duelo: desafio de 7 dias contra um(a) amigo(a): quem fizer mais XP
   de missões (ou só de um atributo) leva a aposta.
═══════════════════════════════════════════════════════════════════ */

export class RivalError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const HIT_XP = 30;
export const MAX_STEPS = 20;
export const DUEL_DAYS = 7;
export const DUEL_STAKE = 100;

// ── Regras puras ─────────────────────────────────────────────────

export function bossReward(steps: number): number {
  return Math.min(600, 80 + steps * 40);
}

export function bossPhase(damageRatio: number): 1 | 2 | 3 {
  return damageRatio >= 0.75 ? 3 : damageRatio >= 0.4 ? 2 : 1;
}

const EPITHETS = [
  "o Que Adia", "a Montanha de Papel", "o Prazo Rastejante", "a Sombra do Domingo",
  "o Guardião da Fila", "a Hidra de Abas", "o Eco do Amanhã", "a Muralha de Burocracia",
];
const ICONS = ["☠", "♜", "⚚", "☄", "✠", "♆", "⚔", "⛧"];

export function bossFlavor(name: string): { epithet: string; icon: string } {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { epithet: EPITHETS[h % EPITHETS.length]!, icon: ICONS[(h >>> 3) % ICONS.length]! };
}

/** Vencedor do duelo (null = empate). */
export function duelWinner(a: { id: string; score: number }, b: { id: string; score: number }): string | null {
  if (a.score === b.score) return null;
  return a.score > b.score ? a.id : b.id;
}

// ── Chefes ───────────────────────────────────────────────────────

type BossRow = {
  id: string; userId: string; allyId: string | null; name: string; epithet: string; icon: string; stat: string;
  steps: unknown; deadline: Date | null; defeatedAt: Date | null; createdAt: Date;
  user?: { id: string; name: string }; ally?: { id: string; name: string } | null;
};

function toBoss(row: BossRow, me: string): LifeBoss {
  const steps = (row.steps as LifeBossStep[]) ?? [];
  const done = steps.filter((s) => s.done).length;
  const ratio = steps.length ? done / steps.length : 0;
  const escaped = !row.defeatedAt && !!row.deadline && row.deadline.getTime() < Date.now();
  return {
    id: row.id,
    name: row.name,
    epithet: row.epithet,
    icon: row.icon,
    stat: (STAT_KEYS as readonly string[]).includes(row.stat) ? (row.stat as StatKey) : "vontade",
    hp: steps.length * 100,
    damage: done * 100,
    phase: bossPhase(ratio),
    steps,
    deadline: row.deadline?.toISOString() ?? null,
    status: row.defeatedAt ? "defeated" : escaped ? "escaped" : "alive",
    reward: bossReward(steps.length),
    owner: { id: row.userId, name: row.user?.name ?? "" },
    ally: row.allyId ? { id: row.allyId, name: row.ally?.name ?? "" } : null,
    isOwner: row.userId === me,
    createdAt: row.createdAt.toISOString(),
  };
}

const bossInclude = { user: { select: { id: true, name: true } }, ally: { select: { id: true, name: true } } } as const;

export async function listBosses(userId: string): Promise<LifeBoss[]> {
  const rows = await prisma.lifeBoss.findMany({
    where: { OR: [{ userId }, { allyId: userId }] },
    include: bossInclude,
    orderBy: { createdAt: "desc" },
    take: 40,
  });
  return rows.map((r) => toBoss(r as BossRow, userId));
}

async function areFriends(a: string, b: string): Promise<boolean> {
  return (await prisma.friendship.count({ where: { userId: a, friendId: b } })) > 0;
}

export async function createBoss(userId: string, input: { name: string; steps: string[]; deadline?: string | null; allyId?: string | null; stat?: StatKey }): Promise<LifeBoss> {
  const name = input.name.trim().slice(0, 60);
  const texts = input.steps.map((s) => s.trim()).filter(Boolean).slice(0, MAX_STEPS);
  if (!name) throw new RivalError("Dê um nome ao chefe.");
  if (texts.length < 2) throw new RivalError("Quebre o chefe em pelo menos 2 golpes.");
  if (input.allyId && !(await areFriends(userId, input.allyId))) throw new RivalError("Só dá para chamar amigos(as) do NEXUS.");
  const active = await prisma.lifeBoss.count({ where: { userId, defeatedAt: null } });
  if (active >= 8) throw new RivalError("Você já enfrenta 8 chefes. Derrote um antes de chamar outro.");
  const { epithet, icon } = bossFlavor(name);
  const steps: LifeBossStep[] = texts.map((text, i) => ({ id: `s${i + 1}`, text, done: false, doneAt: null, doneBy: null }));
  const row = await prisma.lifeBoss.create({
    data: {
      userId, name, epithet, icon, steps: steps as never,
      stat: input.stat ?? inferStat(`${name} ${texts.join(" ")}`, "vontade"),
      deadline: input.deadline ? new Date(input.deadline) : null,
      allyId: input.allyId ?? null,
    },
    include: bossInclude,
  });
  return toBoss(row as BossRow, userId);
}

/** Um golpe: marca a etapa (ou desfaz). Derrotar dá a recompensa aos dois. */
export async function hitBoss(userId: string, bossId: string, stepId: string, done: boolean): Promise<{ boss: LifeBoss; events: GameEvent[] }> {
  const row = await prisma.lifeBoss.findFirst({ where: { id: bossId, OR: [{ userId }, { allyId: userId }] }, include: bossInclude });
  if (!row) throw new RivalError("Chefe não encontrado.", 404);
  if (row.defeatedAt) throw new RivalError("Esse chefe já caiu.");
  const steps = (row.steps as unknown as LifeBossStep[]).map((s) => ({ ...s }));
  const step = steps.find((s) => s.id === stepId);
  if (!step) throw new RivalError("Golpe não encontrado.", 404);
  if (step.done === done) return { boss: toBoss(row as BossRow, userId), events: [] };

  const events: GameEvent[] = [];
  const stat = (STAT_KEYS as readonly string[]).includes(row.stat) ? (row.stat as StatKey) : null;
  const tag = `${row.id}:${step.id}`;
  if (done) {
    step.done = true; step.doneAt = new Date().toISOString(); step.doneBy = userId;
    await prisma.xPEvent.create({ data: { userId, amount: HIT_XP, source: "lifeboss:hit", detail: tag, stat } });
    events.push({ kind: "xp", amount: HIT_XP, stat, reason: `Golpe em ${row.name}` });
  } else {
    const by = step.doneBy ?? userId;
    step.done = false; step.doneAt = null; step.doneBy = null;
    await prisma.xPEvent.create({ data: { userId: by, amount: -HIT_XP, source: "lifeboss:hit", detail: tag, stat } });
    if (by === userId) events.push({ kind: "xp", amount: -HIT_XP, stat, reason: `Golpe desfeito: ${row.name}` });
  }

  const defeated = steps.every((s) => s.done);
  await prisma.lifeBoss.update({ where: { id: row.id }, data: { steps: steps as never, ...(defeated && { defeatedAt: new Date() }) } });

  if (defeated) {
    const reward = bossReward(steps.length);
    const fighters = [row.userId, ...(row.allyId ? [row.allyId] : [])];
    for (const f of fighters) {
      await prisma.xPEvent.create({ data: { userId: f, amount: reward, source: "lifeboss", detail: row.id, stat } });
    }
    events.push({ kind: "xp", amount: reward, stat, reason: `Chefe derrotado: ${row.name}` });
    events.push({ kind: "life_boss_defeated", boss: `${row.name}, ${row.epithet}`, reward });
  }
  const fresh = await prisma.lifeBoss.findFirst({ where: { id: row.id }, include: bossInclude });
  return { boss: toBoss(fresh as BossRow, userId), events };
}

export async function deleteBoss(userId: string, bossId: string): Promise<void> {
  const r = await prisma.lifeBoss.deleteMany({ where: { id: bossId, userId, defeatedAt: null } });
  if (r.count === 0) throw new RivalError("Só dá para desistir de chefes seus que ainda estão de pé.");
}

// ── Duelos ───────────────────────────────────────────────────────

async function duelScore(userId: string, d: { startDay: string; endDay: string; stat: string | null }, tz: string): Promise<number> {
  const from = new Date(Date.parse(`${d.startDay}T00:00:00Z`) - 86_400_000);
  const to = new Date(Date.parse(`${d.endDay}T00:00:00Z`) + 2 * 86_400_000);
  const rows = await prisma.xPEvent.findMany({
    where: { userId, createdAt: { gte: from, lte: to }, source: { startsWith: "quest:" }, ...(d.stat && { stat: d.stat }) },
    select: { amount: true, createdAt: true },
  });
  return Math.max(0, rows.filter((r) => {
    const k = dayKey(r.createdAt, tz);
    return k >= d.startDay && k <= d.endDay;
  }).reduce((s, r) => s + r.amount, 0));
}

type DuelRow = {
  id: string; challengerId: string; opponentId: string; stat: string | null; startDay: string; endDay: string;
  status: string; winnerId: string | null; stake: number;
  challenger: { id: string; name: string }; opponent: { id: string; name: string };
};

const duelInclude = { challenger: { select: { id: true, name: true } }, opponent: { select: { id: true, name: true } } } as const;

/** Fecha duelos vencidos e paga a aposta (uma vez). */
async function settle(d: DuelRow, tz: string): Promise<DuelRow> {
  const today = dayKey(new Date(), tz);
  if (d.status !== "active" || today <= d.endDay) return d;
  const [a, b] = await Promise.all([duelScore(d.challengerId, d, tz), duelScore(d.opponentId, d, tz)]);
  const winnerId = duelWinner({ id: d.challengerId, score: a }, { id: d.opponentId, score: b });
  const r = await prisma.duel.updateMany({ where: { id: d.id, status: "active" }, data: { status: "done", winnerId } });
  if (r.count > 0) {
    const paid = winnerId ? [winnerId] : [d.challengerId, d.opponentId];
    const amount = winnerId ? d.stake : Math.round(d.stake / 2);
    for (const u of paid) await prisma.xPEvent.create({ data: { userId: u, amount, source: "duel", detail: d.id } });
  }
  return { ...d, status: "done", winnerId };
}

export async function listDuels(userId: string): Promise<{ duels: Duel[]; events: GameEvent[] }> {
  const tz = await getUserTz(userId);
  const rows = (await prisma.duel.findMany({
    where: { OR: [{ challengerId: userId }, { opponentId: userId }] },
    include: duelInclude,
    orderBy: { createdAt: "desc" },
    take: 20,
  })) as DuelRow[];
  const events: GameEvent[] = [];
  const out: Duel[] = [];
  for (const raw of rows) {
    const wasActive = raw.status === "active";
    const d = await settle(raw, tz);
    const iChallenged = d.challengerId === userId;
    const rival = iChallenged ? d.opponent : d.challenger;
    const live = d.status === "active" || d.status === "done";
    const [mine, theirs] = live
      ? await Promise.all([duelScore(userId, d, tz), duelScore(rival.id, d, tz)])
      : [0, 0];
    if (wasActive && d.status === "done") {
      const won = d.winnerId === null ? null : d.winnerId === userId;
      const reward = won === null ? Math.round(d.stake / 2) : won ? d.stake : 0;
      if (reward) events.push({ kind: "xp", amount: reward, stat: null, reason: `Duelo contra ${rival.name}` });
      events.push({ kind: "duel_result", won, opponent: rival.name, reward });
    }
    out.push({
      id: d.id,
      stat: (d.stat as StatKey | null) ?? null,
      startDay: d.startDay,
      endDay: d.endDay,
      status: d.status as Duel["status"],
      me: { score: mine },
      rival: { id: rival.id, name: rival.name, score: theirs },
      iChallenged,
      winnerId: d.winnerId,
      stake: d.stake,
    });
  }
  return { duels: out, events };
}

export async function challenge(userId: string, opponentId: string, stat: StatKey | null): Promise<void> {
  if (opponentId === userId) throw new RivalError("Duelo contra si mesmo(a) não vale.");
  if (!(await areFriends(userId, opponentId))) throw new RivalError("Só dá para desafiar amigos(as) do NEXUS.");
  const open = await prisma.duel.count({
    where: {
      status: { in: ["pending", "active"] },
      OR: [{ challengerId: userId, opponentId }, { challengerId: opponentId, opponentId: userId }],
    },
  });
  if (open > 0) throw new RivalError("Vocês já têm um duelo em andamento.");
  const tz = await getUserTz(userId);
  const start = shiftDay(dayKey(new Date(), tz), 1);
  await prisma.duel.create({
    data: { challengerId: userId, opponentId, stat, startDay: start, endDay: shiftDay(start, DUEL_DAYS - 1), stake: DUEL_STAKE },
  });
}

export async function answerDuel(userId: string, duelId: string, accept: boolean): Promise<void> {
  const d = await prisma.duel.findFirst({ where: { id: duelId, opponentId: userId, status: "pending" } });
  if (!d) throw new RivalError("Convite não encontrado.", 404);
  if (!accept) {
    await prisma.duel.update({ where: { id: d.id }, data: { status: "declined" } });
    return;
  }
  // o duelo começa no dia seguinte ao aceite
  const tz = await getUserTz(userId);
  const start = shiftDay(dayKey(new Date(), tz), 1);
  await prisma.duel.update({ where: { id: d.id }, data: { status: "active", startDay: start, endDay: shiftDay(start, DUEL_DAYS - 1) } });
}
