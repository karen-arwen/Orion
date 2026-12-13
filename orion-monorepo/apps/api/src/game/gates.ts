import type { GameEvent, GameGate, HunterRank, StatKey } from "@orion/types";
import { prisma } from "../db/prisma.js";
import { RANKS, STAT_KEYS, STAT_CATEGORY, STAT_LABELS, dayKey, rankIndex } from "./rules.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Portões surpresa

   Em alguns dias (nunca previsível), um portão se abre numa hora qualquer
   entre 9h e 18h e fica aberto por poucas horas. Ele só aparece quando
   abre: antes disso não existe nem no banco. Rank do portão orbita o
   seu rank. Portão vermelho é raro, fecha mais rápido e paga o dobro.

   Dois tipos de objetivo:
     stat — concluir N missões de um atributo dentro da janela (automático)
     feat — um feito real e curto que você confirma (sistema de honra)

   Fica guardado como Quest (type "gate", sourceType "gate"), com os
   detalhes no campo `steps`.
═══════════════════════════════════════════════════════════════════ */

export const GATE_SOURCE = "gate";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Gerador pseudoaleatório determinístico (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GATE_XP: Record<HunterRank, number> = { E: 40, D: 60, C: 90, B: 130, A: 180, S: 250, SS: 330, SSS: 420 };

/** Lugares do mundo NEXUS, um conjunto por atributo. */
const PLACES: Record<StatKey, Array<[string, string]>> = {
  forca: [
    ["Pedreira de Basalto", "O chão treme. Algo pesado acordou lá embaixo."],
    ["Forja Submersa", "O calor sobe pela fenda. Só passa quem aguenta o peso."],
    ["Escadaria dos Mil Degraus", "Cada degrau cobra fôlego. O topo paga bem."],
  ],
  foco: [
    ["Biblioteca Sem Ruído", "Lá dentro o tempo anda devagar. Distração não entra."],
    ["Torre do Relógio Parado", "Os ponteiros só voltam a girar com trabalho profundo."],
    ["Corredor dos Espelhos Quietos", "Quem olha para o lado se perde. Siga em frente."],
  ],
  vontade: [
    ["Mosteiro da Chuva Fina", "Ninguém te obriga a entrar. Por isso conta."],
    ["Ponte de Corda Velha", "Só atravessa quem decide e não volta atrás."],
    ["Pátio das Velas", "Cada vela acesa é uma promessa cumprida."],
  ],
  intelecto: [
    ["Arquivo das Cartas Lacradas", "O selo cede para quem lê com atenção."],
    ["Observatório de Cobre", "As estrelas daqui só aparecem para quem estuda."],
    ["Jardim de Enigmas", "As portas trocam de lugar. Pense antes de andar."],
  ],
  vitalidade: [
    ["Fonte Termal Escondida", "A água cura, mas cobra que você cuide de si."],
    ["Bosque de Musgo Dourado", "Respire fundo. O bosque responde ao seu ritmo."],
    ["Estufa da Meia-Luz", "Tudo aqui cresce com descanso e água."],
  ],
  carisma: [
    ["Praça do Mercado Antigo", "Vozes por todo lado. Uma delas espera a sua."],
    ["Taverna do Fogo Baixo", "Histórias só valem quando são contadas a alguém."],
    ["Salão das Cartas Perdidas", "Mensagens que ninguém mandou ainda. Mande uma."],
  ],
};

/** Feitos curtos e reais, por atributo. Confirmados pela própria pessoa. */
const FEATS: Record<StatKey, string[]> = {
  forca: ["Faça 20 agachamentos agora", "Suba e desça escadas por 5 minutos", "Faça 3 séries de 10 flexões (pode ser no joelho)", "Caminhe 15 minutos sem parar"],
  foco: ["25 minutos de trabalho com o celular em outro cômodo", "Feche todas as abas que não usa e termine uma tarefa", "Escreva por 15 minutos sem trocar de janela", "Zere 10 itens da caixa de entrada"],
  vontade: ["Arrume a cama e a mesa agora", "Faça a tarefa que você está evitando há dias, por 10 minutos", "Fique 1 hora sem redes sociais", "Tome um banho frio de 1 minuto"],
  intelecto: ["Leia 15 páginas de um livro", "Assista a uma aula ou palestra de 20 minutos e anote 3 ideias", "Aprenda 10 palavras novas de outro idioma", "Explique por escrito algo que você aprendeu esta semana"],
  vitalidade: ["Beba 2 copos de água agora", "Coma uma fruta ou algo verde", "Alongue o corpo por 8 minutos", "Respire 4-7-8 por 5 ciclos, longe da tela"],
  carisma: ["Mande mensagem para alguém com quem não fala há mais de um mês", "Elogie alguém de verdade hoje", "Ligue (voz, não texto) para alguém da família", "Marque um encontro com um amigo"],
};

export interface GateSpec {
  day: string;
  rank: HunterRank;
  red: boolean;
  name: string;
  flavor: string;
  objective: { kind: "stat"; stat: StatKey; count: number } | { kind: "feat"; stat: StatKey; text: string };
  opensAt: number;
  closesAt: number;
  xp: number;
}

/** Chance diária de portão: ~55%. */
export const GATE_CHANCE = 0.55;

/**
 * Regra pura: o portão do dia (ou nenhum). Determinístico por usuário+dia,
 * então todo dispositivo vê o mesmo portão, e ninguém consegue adivinhar.
 * `weakStat` puxa o portão para o atributo mais fraco em metade das vezes.
 */
export function rollGate(userId: string, day: string, playerRank: HunterRank, weakStat: StatKey | null): GateSpec | null {
  const rnd = seeded(hash(`${userId}|${day}|portao`));
  if (rnd() >= GATE_CHANCE) return null;

  const red = rnd() < 0.1;
  const offset = [-1, 0, 0, 0, 1][Math.floor(rnd() * 5)]!;
  const idx = Math.min(RANKS.length - 1, Math.max(0, rankIndex(playerRank) + offset + (red ? 1 : 0)));
  const rank = RANKS[idx]!.rank;

  const stat: StatKey = weakStat && rnd() < 0.5 ? weakStat : STAT_KEYS[Math.floor(rnd() * STAT_KEYS.length)]!;
  const places = PLACES[stat];
  const [name, flavor] = places[Math.floor(rnd() * places.length)]!;

  // abre entre 9h00 e 17h30, em múltiplos de 15 min; janela de 3–5h (vermelho: 90–120 min)
  const opensAt = 9 * 60 + Math.floor(rnd() * 35) * 15;
  const span = red ? 90 + Math.floor(rnd() * 3) * 15 : 180 + Math.floor(rnd() * 9) * 15;
  const closesAt = Math.min(opensAt + span, 23 * 60);

  const useFeat = rnd() < 0.45;
  const objective: GateSpec["objective"] = useFeat
    ? { kind: "feat", stat, text: FEATS[stat][Math.floor(rnd() * FEATS[stat].length)]! }
    : { kind: "stat", stat, count: (idx >= 4 ? 3 : idx >= 2 ? 2 : 1) + (red ? 1 : 0) };

  return { day, rank, red, name, flavor, objective, opensAt, closesAt, xp: GATE_XP[rank] * (red ? 2 : 1) };
}

export function objectiveText(o: GateSpec["objective"]): string {
  if (o.kind === "feat") return o.text;
  return `Conclua ${o.count} ${o.count === 1 ? "missão" : "missões"} de ${STAT_LABELS[o.stat]} antes de fechar`;
}

export function fmtMinutes(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Minutos desde a meia-noite no fuso. */
export function minuteOfDay(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

// ── Serviço ──────────────────────────────────────────────────────

interface GateRow {
  id: string;
  completed: boolean;
  completedAt: Date | null;
  createdAt: Date;
  steps: unknown;
  day: string | null;
}

interface StoredGate extends GateSpec { announced?: boolean }

function toGameGate(row: GateRow, spec: StoredGate, now: Date, tz: string, progress = 0): GameGate {
  const nowMin = minuteOfDay(now, tz);
  const today = dayKey(now, tz);
  const expired = row.day !== today || nowMin >= spec.closesAt;
  const status = row.completed ? "cleared" : expired ? "closed" : "open";
  const closesAtIso = new Date(now.getTime() + (spec.closesAt - nowMin) * 60_000).toISOString();
  const o = spec.objective;
  return {
    id: row.id,
    day: spec.day,
    rank: spec.rank,
    red: spec.red,
    name: spec.name,
    flavor: spec.flavor,
    objective: o.kind === "feat"
      ? { kind: "feat", stat: o.stat, text: o.text }
      : { kind: "stat", stat: o.stat, count: o.count, progress: Math.min(progress, o.count), text: objectiveText(o) },
    opensAt: spec.opensAt,
    closesAt: spec.closesAt,
    closesAtIso,
    xp: spec.xp,
    status,
  };
}

function weakestStat(byStat: Array<{ stat: string | null; _sum: { amount: number | null } }>): StatKey {
  const totals = Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Record<StatKey, number>;
  for (const r of byStat) if (r.stat && r.stat in totals) totals[r.stat as StatKey] = r._sum.amount ?? 0;
  return [...STAT_KEYS].sort((a, b) => totals[a] - totals[b])[0]!;
}

async function statProgress(userId: string, row: GateRow, spec: GateSpec, tz: string): Promise<number> {
  if (spec.objective.kind !== "stat") return 0;
  const done = await prisma.quest.findMany({
    where: { userId, day: spec.day, completed: true, stat: spec.objective.stat, type: { in: ["daily", "weekly", "epic"] } },
    select: { completedAt: true },
  });
  // só conta o que foi feito com o portão aberto
  return done.filter((q) => q.completedAt && q.completedAt >= row.createdAt && minuteOfDay(q.completedAt, tz) < spec.closesAt).length;
}

/**
 * Portão de hoje: cria quando a hora de abrir chega (e não antes).
 * Devolve o portão (ou null) e o evento de abertura na primeira vez.
 */
export async function ensureGate(userId: string, tz: string, rank: HunterRank, now = new Date(), announce = true): Promise<{ gate: GameGate | null; events: GameEvent[] }> {
  const today = dayKey(now, tz);
  let row = (await prisma.quest.findFirst({ where: { userId, day: today, sourceType: GATE_SOURCE } })) as GateRow | null;

  if (!row) {
    const byStat = await prisma.xPEvent.groupBy({ by: ["stat"], where: { userId, stat: { not: null } }, _sum: { amount: true } });
    const spec = rollGate(userId, today, rank, weakestStat(byStat as never));
    if (!spec) return { gate: null, events: [] };
    const nowMin = minuteOfDay(now, tz);
    if (nowMin < spec.opensAt || nowMin >= spec.closesAt) return { gate: null, events: [] };
    await prisma.quest.createMany({
      data: [{
        userId,
        title: `Portão ${spec.rank}${spec.red ? " vermelho" : ""}: ${spec.name}`,
        description: objectiveText(spec.objective),
        category: STAT_CATEGORY[spec.objective.stat],
        stat: spec.objective.stat,
        xpReward: spec.xp,
        steps: spec as never,
        type: "gate",
        day: today,
        sourceType: GATE_SOURCE,
        sourceId: today,
      }],
      skipDuplicates: true,
    });
    row = (await prisma.quest.findFirst({ where: { userId, day: today, sourceType: GATE_SOURCE } })) as GateRow | null;
    if (!row) return { gate: null, events: [] };
  }

  const spec = row.steps as StoredGate;
  const progress = await statProgress(userId, row, spec, tz);
  const gate = toGameGate(row, spec, now, tz, progress);
  const events: GameEvent[] = [];
  if (announce && !spec.announced && gate.status === "open") {
    await prisma.quest.update({ where: { id: row.id }, data: { steps: { ...spec, announced: true } as never } });
    events.push({ kind: "gate_open", gate });
  }
  return { gate, events };
}

/** Dá a recompensa do portão (uma vez só). */
async function clearGate(userId: string, row: GateRow, spec: GateSpec, tz: string, now: Date): Promise<GameEvent[]> {
  const flipped = await prisma.quest.updateMany({ where: { id: row.id, userId, completed: false }, data: { completed: true, completedAt: now } });
  if (flipped.count === 0) return [];
  await prisma.xPEvent.create({
    data: { userId, amount: spec.xp, source: GATE_SOURCE, detail: spec.name, stat: spec.objective.stat, questId: row.id },
  });
  const gate = toGameGate({ ...row, completed: true, completedAt: now }, spec, now, tz, spec.objective.kind === "stat" ? spec.objective.count : 0);
  return [
    { kind: "xp", amount: spec.xp, stat: spec.objective.stat, reason: `Portão ${spec.rank}: ${spec.name}` },
    { kind: "gate_cleared", gate },
  ];
}

/** Depois de cada missão concluída: o portão de atributo foi vencido? */
export async function checkGateProgress(userId: string, tz: string, now = new Date()): Promise<GameEvent[]> {
  const today = dayKey(now, tz);
  const row = (await prisma.quest.findFirst({ where: { userId, day: today, sourceType: GATE_SOURCE, completed: false } })) as GateRow | null;
  if (!row) return [];
  const spec = row.steps as GateSpec;
  if (spec.objective.kind !== "stat" || minuteOfDay(now, tz) >= spec.closesAt) return [];
  const progress = await statProgress(userId, row, spec, tz);
  if (progress < spec.objective.count) return [];
  return clearGate(userId, row, spec, tz, now);
}

export class GateError extends Error {}

/** Feito confirmado pela pessoa. */
export async function claimFeatGate(userId: string, gateId: string, tz: string, now = new Date()): Promise<GameEvent[]> {
  const row = (await prisma.quest.findFirst({ where: { id: gateId, userId, sourceType: GATE_SOURCE } })) as GateRow | null;
  if (!row) throw new GateError("Portão não encontrado.");
  const spec = row.steps as GateSpec;
  if (row.completed) return [];
  if (spec.objective.kind !== "feat") throw new GateError("Esse portão se fecha sozinho quando as missões forem concluídas.");
  if (row.day !== dayKey(now, tz) || minuteOfDay(now, tz) >= spec.closesAt) throw new GateError("O portão já se fechou.");
  return clearGate(userId, row, spec, tz, now);
}

/** Portões vencidos no total (para mapa, replay e temporada). */
export async function gatesCleared(userId: string, since?: Date): Promise<number> {
  return prisma.xPEvent.count({ where: { userId, source: GATE_SOURCE, ...(since && { createdAt: { gte: since } }) } });
}
