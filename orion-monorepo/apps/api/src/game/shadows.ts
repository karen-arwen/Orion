import type { GameEvent, ShadowAbility, ShadowArmy, ShadowGrade, ShadowSoldier, StatKey } from "@orion/types";
import { prisma } from "../db/prisma.js";
import { inferStat } from "./rules.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Exército de sombras

   Cada hábito é uma sombra. Ela dorme até o 7º check-in, então se ergue
   com um nome próprio (que você pode trocar) e sobe de patente com a
   prática. As habilidades têm efeito de verdade: a partir de Cavaleiro
   o ritual daquela sombra rende mais XP.

     dormente  0–6      soldado   7     cavaleiro  21
     elite     50       comandante 100  marechal   200
═══════════════════════════════════════════════════════════════════ */

export const GRADES: ReadonlyArray<{ grade: ShadowGrade; at: number; label: string; bonus: number }> = [
  { grade: "dormente", at: 0, label: "Dormente", bonus: 0 },
  { grade: "soldado", at: 7, label: "Soldado", bonus: 0 },
  { grade: "cavaleiro", at: 21, label: "Cavaleiro(a)", bonus: 0.1 },
  { grade: "elite", at: 50, label: "Elite", bonus: 0.2 },
  { grade: "comandante", at: 100, label: "Comandante", bonus: 0.3 },
  { grade: "marechal", at: 200, label: "Marechal", bonus: 0.4 },
];

export const RISE_AT = 7;

export function gradeFor(logs: number): (typeof GRADES)[number] {
  let g = GRADES[0]!;
  for (const x of GRADES) if (logs >= x.at) g = x;
  return g;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const ONSET = ["Ka", "Vel", "Or", "Thar", "Ys", "Mor", "Ze", "Bra", "Il", "Quo", "Sev", "Ae", "Dru", "Nyx", "Cal", "Rha"];
const CODA = ["ren", "dris", "vok", "mira", "thas", "nel", "goth", "lune", "rak", "sel", "vane", "dor", "kai", "ith"];

/** Nome próprio da sombra (estável por hábito). */
export function shadowName(habitId: string): string {
  const h = hash(habitId);
  return ONSET[h % ONSET.length]! + CODA[Math.floor(h / ONSET.length) % CODA.length]!;
}

const EPITHETS: Record<StatKey, string[]> = {
  forca: ["Punho de Pedra", "a Muralha", "Passo de Ferro"],
  foco: ["Lâmina Silenciosa", "o Olho Fixo", "a Agulha"],
  vontade: ["o Juramento", "Chama Teimosa", "a Corrente"],
  intelecto: ["Pena de Cobre", "o Arquivista", "a Lanterna"],
  vitalidade: ["Raiz Funda", "a Maré Calma", "Sopro Verde"],
  carisma: ["Voz da Praça", "o Laço", "a Ponte"],
};

const SIGILS: Record<StatKey, string> = { forca: "⛰", foco: "✕", vontade: "🜂", intelecto: "✎", vitalidade: "❦", carisma: "✧" };

const ABILITY_NAMES: Record<StatKey, [string, string, string, string]> = {
  forca: ["Postura", "Golpe Pesado", "Pele de Ferro", "Terremoto"],
  foco: ["Silêncio", "Corte Preciso", "Mira Longa", "Mundo Parado"],
  vontade: ["Promessa", "Não Recuar", "Ferro Frio", "Juramento Eterno"],
  intelecto: ["Anotação", "Leitura Rápida", "Memória Viva", "Grimório"],
  vitalidade: ["Fôlego", "Regenerar", "Raízes", "Fonte Perene"],
  carisma: ["Saudação", "Elo", "Estandarte", "Coro"],
};

export function abilitiesFor(stat: StatKey, logs: number): ShadowAbility[] {
  const names = ABILITY_NAMES[stat];
  const tiers: Array<{ at: number; desc: string }> = [
    { at: RISE_AT, desc: "A sombra se ergue e passa a marchar com você." },
    { at: 21, desc: "+10% de XP neste ritual." },
    { at: 50, desc: "+20% de XP neste ritual." },
    { at: 100, desc: "+30% de XP neste ritual. Aos 200 check-ins, +40%." },
  ];
  return tiers.map((t, i) => ({ name: names[i]!, description: t.desc, requires: t.at, unlocked: logs >= t.at }));
}

export function buildSoldier(h: { id: string; name: string; shadowName?: string | null; streak: number }, logs: number): ShadowSoldier {
  const stat = inferStat(h.name);
  const g = gradeFor(logs);
  const next = GRADES.find((x) => x.at > logs);
  const hh = hash(h.id);
  return {
    habitId: h.id,
    habitName: h.name,
    name: h.shadowName?.trim() || shadowName(h.id),
    epithet: EPITHETS[stat][hh % EPITHETS[stat].length]!,
    stat,
    grade: g.grade,
    gradeLabel: g.label,
    logs,
    nextAt: next?.at ?? null,
    streak: h.streak,
    bonus: g.bonus,
    abilities: abilitiesFor(stat, logs),
    sigil: SIGILS[stat],
  };
}

/** Poder do exército: soma ponderada pelas patentes. */
export function armyPower(soldiers: ShadowSoldier[]): number {
  const w: Record<ShadowGrade, number> = { dormente: 0, soldado: 10, cavaleiro: 30, elite: 80, comandante: 200, marechal: 500 };
  return soldiers.reduce((s, x) => s + w[x.grade] + Math.min(x.streak, 60), 0);
}

// ── Serviço ──────────────────────────────────────────────────────

/** Check-ins por hábito (todos os tempos). */
export async function habitLogCounts(userId: string, habitIds?: string[]): Promise<Map<string, number>> {
  const logs = await prisma.habitLog.findMany({
    where: { habit: { userId }, ...(habitIds && { habitId: { in: habitIds } }) },
    select: { habitId: true },
  });
  const m = new Map<string, number>();
  for (const l of logs) m.set(l.habitId, (m.get(l.habitId) ?? 0) + 1);
  return m;
}

export async function getArmy(userId: string): Promise<ShadowArmy> {
  const habits = await prisma.habit.findMany({ where: { userId, archivedAt: null }, orderBy: { createdAt: "asc" } });
  const counts = await habitLogCounts(userId);
  const soldiers = habits
    .map((h) => buildSoldier(h as never, counts.get(h.id) ?? 0))
    .sort((a, b) => b.logs - a.logs);
  return { soldiers, power: armyPower(soldiers), risen: soldiers.filter((s) => s.grade !== "dormente").length };
}

export async function renameShadow(userId: string, habitId: string, name: string): Promise<void> {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 24);
  const r = await prisma.habit.updateMany({ where: { id: habitId, userId }, data: { shadowName: clean || null } as never });
  if (r.count === 0) throw new Error("Sombra não encontrada.");
}

/**
 * Depois de um check-in: se o hábito acabou de cruzar uma patente,
 * anuncia (uma vez por patente, guardado como Achievement).
 */
export async function shadowPromotion(userId: string, habitId: string): Promise<GameEvent[]> {
  const habit = await prisma.habit.findFirst({ where: { id: habitId, userId } });
  if (!habit) return [];
  const logs = (await habitLogCounts(userId, [habitId])).get(habitId) ?? 0;
  const g = gradeFor(logs);
  if (g.grade === "dormente" || logs !== g.at) return [];
  const slug = `shadow:${habitId}:${g.grade}`;
  try {
    await prisma.achievement.create({
      data: { userId, slug, title: `Sombra ${g.label}`, description: habit.name, icon: "☗", rarity: "rare" },
    });
  } catch {
    return []; // já anunciada
  }
  return [{ kind: "shadow_risen", shadow: buildSoldier(habit as never, logs) }];
}
