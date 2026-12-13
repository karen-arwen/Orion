import type { Awakening, AwakeningTrait, GameEvent, StatKey } from "@orion/types";
import { prisma } from "../db/prisma.js";
import { STAT_KEYS, STAT_LABELS, dayKey } from "./rules.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Despertar

   A classe não sai de um quiz nem só dos atributos: sai de como você
   realmente age nos últimos 30 dias.
     ritmo   — QUANDO você age (aurora, noite, constância, rajadas, tarde)
     domínio — ONDE você age (o atributo que mais recebeu missões)
     estilo  — COMO você age (rituais × missões avulsas)
   O nome junta ritmo + domínio, e cada traço vem com a evidência em números.
   Desperta com 5 dias ativos e 15 missões. Muda sozinha se você mudar.
═══════════════════════════════════════════════════════════════════ */

export interface Completion {
  at: Date;
  stat: StatKey | null;
  source: string | null; // habit | task | gate | system
}

export const AWAKEN_MIN_DAYS = 5;
export const AWAKEN_MIN_QUESTS = 15;
const WINDOW_DAYS = 30;

type Rhythm = "aurora" | "noite" | "metronomo" | "tempestade" | "crepusculo" | "maré";

const RHYTHMS: Record<Rhythm, { noun: string; sigil: string; motto: string; label: string }> = {
  aurora: { noun: "Sentinela", sigil: "☀", motto: "Você vence o dia antes de ele começar.", label: "Ritmo da aurora" },
  noite: { noun: "Vigília", sigil: "☾", motto: "Quando todos dormem, você constrói.", label: "Ritmo noturno" },
  metronomo: { noun: "Metrônomo", sigil: "◷", motto: "Não falha um compasso. A constância é a sua arma.", label: "Ritmo constante" },
  tempestade: { noun: "Tempestade", sigil: "ϟ", motto: "Some, volta e devasta. Seus dias fortes valem por três.", label: "Ritmo de rajadas" },
  crepusculo: { noun: "Andarilho do Crepúsculo", sigil: "◐", motto: "Seu melhor aparece quando o dia vira.", label: "Ritmo da tarde" },
  maré: { noun: "Maré", sigil: "≈", motto: "Vai e vem, mas sempre avança.", label: "Ritmo de maré" },
};

const DOMAINS: Record<StatKey, { place: string; trait: string }> = {
  forca: { place: "da Forja", trait: "corpo em movimento" },
  foco: { place: "da Torre Silenciosa", trait: "trabalho profundo" },
  vontade: { place: "do Juramento", trait: "disciplina e rituais" },
  intelecto: { place: "da Biblioteca", trait: "estudo e leitura" },
  vitalidade: { place: "da Fonte", trait: "cuidado com o corpo" },
  carisma: { place: "do Mercado", trait: "pessoas e conexões" },
};

const pct = (n: number): string => `${Math.round(n * 100)}%`;

function hourIn(date: Date, tz: string): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(date));
}

/** Regra pura: comportamento → classe. */
export function awaken(completions: Completion[], tz: string, today: string): Awakening {
  const days = new Map<string, number>();
  let dawn = 0, night = 0, evening = 0, habits = 0, tasks = 0, gates = 0;
  const byStat = Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Record<StatKey, number>;

  for (const c of completions) {
    const d = dayKey(c.at, tz);
    days.set(d, (days.get(d) ?? 0) + 1);
    const h = hourIn(c.at, tz);
    if (h >= 4 && h < 9) dawn++;
    else if (h >= 21 || h < 4) night++;
    else if (h >= 16) evening++;
    if (c.source === "habit") habits++;
    else if (c.source === "task") tasks++;
    else if (c.source === "gate") gates++;
    if (c.stat) byStat[c.stat]++;
  }

  const n = completions.length;
  const activeDays = days.size;
  const progress = Math.min(1, Math.min(activeDays / AWAKEN_MIN_DAYS, n / AWAKEN_MIN_QUESTS));
  const awakened = activeDays >= AWAKEN_MIN_DAYS && n >= AWAKEN_MIN_QUESTS;

  const domain = [...STAT_KEYS].sort((a, b) => byStat[b] - byStat[a] || STAT_KEYS.indexOf(a) - STAT_KEYS.indexOf(b))[0]!;
  const counts = [...days.values()];
  const avg = n / Math.max(1, activeDays);
  const peak = Math.max(0, ...counts);
  const span = Math.min(WINDOW_DAYS, Math.max(1, daysBetween(firstDay(days) ?? today, today) + 1));
  const consistency = activeDays / span;

  let rhythm: Rhythm;
  if (n && dawn / n >= 0.4) rhythm = "aurora";
  else if (n && night / n >= 0.35) rhythm = "noite";
  else if (consistency >= 0.8 && activeDays >= 7) rhythm = "metronomo";
  else if (peak >= Math.max(5, avg * 2.2) && consistency < 0.55) rhythm = "tempestade";
  else if (n && evening / n >= 0.4) rhythm = "crepusculo";
  else rhythm = "maré";

  const r = RHYTHMS[rhythm];
  const dm = DOMAINS[domain];
  const traits: AwakeningTrait[] = [];
  if (rhythm === "aurora") traits.push({ label: r.label, evidence: `${pct(dawn / n)} das missões concluídas antes das 9h` });
  else if (rhythm === "noite") traits.push({ label: r.label, evidence: `${pct(night / n)} das missões depois das 21h` });
  else if (rhythm === "metronomo") traits.push({ label: r.label, evidence: `ativo em ${activeDays} de ${span} dias` });
  else if (rhythm === "tempestade") traits.push({ label: r.label, evidence: `pico de ${peak} missões num dia, média de ${avg.toFixed(1)}` });
  else if (rhythm === "crepusculo") traits.push({ label: r.label, evidence: `${pct(evening / n)} das missões entre 16h e 21h` });
  else traits.push({ label: r.label, evidence: `ativo em ${activeDays} de ${span} dias, sem horário fixo` });

  if (n) traits.push({ label: `Domínio: ${STAT_LABELS[domain]}`, evidence: `${pct(byStat[domain] / n)} das missões em ${dm.trait}` });
  if (habits + tasks > 0) {
    traits.push(habits >= tasks
      ? { label: "Estilo: ritualista", evidence: `${habits} rituais contra ${tasks} missões avulsas` }
      : { label: "Estilo: artífice", evidence: `${tasks} missões avulsas contra ${habits} rituais` });
  }
  if (gates > 0) traits.push({ label: "Caçador(a) de portões", evidence: `${gates} portão(ões) fechado(s) no mês` });

  const requirement = awakened
    ? "Desperto. A classe acompanha seu comportamento dos últimos 30 dias."
    : `Faltam ${Math.max(0, AWAKEN_MIN_DAYS - activeDays)} dia(s) ativo(s) e ${Math.max(0, AWAKEN_MIN_QUESTS - n)} missão(ões) para despertar.`;

  return {
    awakened,
    progress,
    requirement,
    key: `${rhythm}:${domain}`,
    name: awakened ? `${r.noun} ${dm.place}` : "Ainda adormecido(a)",
    sigil: awakened ? r.sigil : "✦",
    motto: awakened ? r.motto : "O Sistema está observando como você age.",
    rhythm: r.label,
    domain,
    traits: awakened ? traits : traits.slice(0, 1),
  };
}

function firstDay(days: Map<string, number>): string | null {
  return [...days.keys()].sort()[0] ?? null;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

// ── Serviço ──────────────────────────────────────────────────────

const PREF_KEY = "awakened_class";

export async function computeAwakening(userId: string, tz: string): Promise<Awakening> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
  const rows = await prisma.quest.findMany({
    where: { userId, completed: true, completedAt: { gte: since } },
    select: { completedAt: true, stat: true, sourceType: true, type: true },
  });
  const completions: Completion[] = rows
    .filter((q) => q.completedAt && q.type !== "system")
    .map((q) => ({
      at: q.completedAt!,
      stat: q.stat && (STAT_KEYS as readonly string[]).includes(q.stat) ? (q.stat as StatKey) : null,
      source: q.sourceType,
    }));
  return awaken(completions, tz, dayKey(new Date(), tz));
}

/** Evento na primeira vez que desperta e quando a classe muda. */
export async function awakeningEvents(userId: string, a: Awakening): Promise<GameEvent[]> {
  if (!a.awakened) return [];
  const pref = await prisma.userPreference.findFirst({ where: { userId, key: PREF_KEY } });
  if (pref?.value === a.key) return [];
  await prisma.userPreference.upsert({
    where: { userId_key_layer: { userId, key: PREF_KEY, layer: "current" } },
    update: { value: a.key, updatedAt: new Date() },
    create: { userId, key: PREF_KEY, value: a.key, layer: "current", confidence: 1 },
  });
  return [{ kind: "awakening", awakening: a, first: !pref }];
}
