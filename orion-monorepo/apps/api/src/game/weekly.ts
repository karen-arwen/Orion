import Anthropic from "@anthropic-ai/sdk";
import type { StatKey, WeekStats, WeeklyRecap } from "@orion/types";

export type { WeekStats, WeeklyRecap };
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { redis } from "../db/redis.js";
import { sendPushNotification } from "../modules/push.service.js";
import { getTasteSummary } from "../taste/taste.service.js";
import { getProfile } from "./game.service.js";
import { dayKey, STAT_KEYS } from "./rules.js";
import { getUserTz } from "./tz.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Resumo semanal da Lumi
   Números da semana (XP, missões, dias ativos, atributo que mais
   cresceu e o esquecido) + um texto curto da Lumi com o que melhorar.
   Os números são sempre calculados na hora; o texto fica em cache por
   dia. Domingo à noite (19h–21h) a Lumi manda push uma vez por semana.
═══════════════════════════════════════════════════════════════════ */

export const STAT_LABEL: Record<StatKey, string> = {
  forca: "Força", foco: "Foco", vontade: "Vontade", intelecto: "Intelecto", vitalidade: "Vitalidade", carisma: "Carisma",
};

interface XpRow { amount: number; createdAt: Date; stat: string | null }

/** Puro: agrega os eventos de XP dos últimos 7 dias (dias no fuso do usuário). */
export function summarizeWeek(rows: XpRow[], prevXp: number, days: string[], tz: string): Pick<WeekStats, "xp" | "xpPrev" | "activeDays" | "daily" | "topStat" | "weakStat"> {
  const daily = days.map(() => 0);
  const byStat = Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Record<StatKey, number>;
  for (const r of rows) {
    const i = days.indexOf(dayKey(r.createdAt, tz));
    if (i < 0) continue;
    daily[i]! += r.amount;
    if (r.stat && r.stat in byStat) byStat[r.stat as StatKey] += r.amount;
  }
  const xp = daily.reduce((s, n) => s + n, 0);
  const ranked = [...STAT_KEYS].sort((a, b) => byStat[b] - byStat[a]);
  const top = ranked[0]!;
  const weak = ranked[ranked.length - 1]!;
  return {
    xp: Math.max(0, xp),
    xpPrev: Math.max(0, prevXp),
    activeDays: daily.filter((n) => n > 0).length,
    daily,
    topStat: byStat[top] > 0 ? top : null,
    weakStat: byStat[top] > 0 && byStat[weak] < byStat[top] ? weak : null,
  };
}

/** Puro: texto da Lumi quando o modelo não está disponível. */
export function baseRecapText(s: WeekStats, name?: string): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  const hi = first ? `${first[0]!.toUpperCase()}${first.slice(1)}, ` : "";
  if (s.xp === 0) {
    return `${hi}essa semana ficou parada — e tudo bem, acontece. Que tal recomeçar pequeno amanhã: uma missão só, a mais fácil. Eu te lembro.`;
  }
  const lines: string[] = [];
  const diff = s.xp - s.xpPrev;
  const trend = s.xpPrev === 0 ? "" : diff >= 0 ? ` (+${diff} que a semana passada)` : ` (${diff} que a semana passada)`;
  lines.push(`${hi}você fez ${s.xp} XP em ${s.activeDays} de 7 dias${trend}, com ${s.quests} ${s.quests === 1 ? "missão concluída" : "missões concluídas"}.`);
  if (s.topStat) lines.push(`Seu forte foi ${STAT_LABEL[s.topStat]}.`);
  if (s.achievements.length) lines.push(`Conquista nova: ${s.achievements.join(", ")}.`);
  const tips: string[] = [];
  if (s.activeDays < 4) tips.push("tente aparecer em mais dias, nem que seja com uma missão curta — constância vale mais que maratona");
  if (s.weakStat) tips.push(`dê uma atenção a ${STAT_LABEL[s.weakStat]}, que ficou pra trás`);
  if (s.streak >= 3) tips.push(`proteja o streak de ${s.streak} dias`);
  if (!tips.length) tips.push("mantenha o ritmo e escolha um desafio um pouco maior");
  lines.push(`Pra próxima semana: ${tips.join("; ")}.`);
  return lines.join(" ");
}

function lastDays(tz: string, n = 7, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(now.getTime() - i * 86_400_000), tz));
  return out;
}

export async function computeWeekStats(userId: string, tz?: string): Promise<WeekStats> {
  const zone = tz ?? (await getUserTz(userId));
  const days = lastDays(zone);
  const since = new Date(Date.now() - 8 * 86_400_000); // folga pro fuso; o filtro por dia corrige
  const prevFrom = new Date(Date.now() - 14 * 86_400_000);
  const prevTo = new Date(Date.now() - 7 * 86_400_000);
  const [rows, prev, quests, ach, profile] = await Promise.all([
    prisma.xPEvent.findMany({ where: { userId, createdAt: { gte: since } }, select: { amount: true, createdAt: true, stat: true } }),
    prisma.xPEvent.aggregate({ where: { userId, createdAt: { gte: prevFrom, lt: prevTo } }, _sum: { amount: true } }),
    prisma.quest.count({ where: { userId, completed: true, completedAt: { gte: prevTo } } }),
    prisma.achievement.findMany({ where: { userId, unlockedAt: { gte: prevTo } }, select: { slug: true } }),
    getProfile(userId),
  ]);
  const titles = new Map(profile.achievements.map((a) => [a.slug, a.title]));
  return {
    from: days[0]!,
    to: days[days.length - 1]!,
    ...summarizeWeek(rows, prev._sum.amount ?? 0, days, zone),
    quests,
    achievements: ach.map((a) => titles.get(a.slug) ?? a.slug),
    streak: profile.streak.current,
    level: profile.level,
    rank: profile.rank,
  };
}

const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

const SYSTEM = `Você é a Lumi, a companheira do NEXUS (um app que transforma a rotina em jogo, com XP, missões e ranks E→SSS).
Escreva o RESUMO DA SEMANA do usuário em português do Brasil.
- Tom: amiga próxima, calorosa e direta. Nada de relatório corporativo.
- No máximo 90 palavras, 1 ou 2 parágrafos curtos, texto puro (sem markdown, sem listas, sem emoji em excesso).
- Comece pelo que foi bom, com números reais. Depois diga com carinho o que melhorar.
- Termine com UMA sugestão concreta pra próxima semana. Se fizer sentido, conecte com os gostos dele.
- Nunca invente dados que não estão no contexto.`;

async function lumiText(stats: WeekStats, name: string, taste: string): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  const ctx = [
    `Nome: ${name}`,
    `Semana: ${stats.from} a ${stats.to}`,
    `XP: ${stats.xp} (semana anterior: ${stats.xpPrev})`,
    `Dias ativos: ${stats.activeDays}/7 · XP por dia: ${stats.daily.join(", ")}`,
    `Missões concluídas: ${stats.quests}`,
    `Atributo que mais cresceu: ${stats.topStat ? STAT_LABEL[stats.topStat] : "—"} · mais esquecido: ${stats.weakStat ? STAT_LABEL[stats.weakStat] : "—"}`,
    `Conquistas novas: ${stats.achievements.join(", ") || "nenhuma"}`,
    `Streak atual: ${stats.streak} dias · Nível ${stats.level} · Rank ${stats.rank}`,
    taste ? `Gostos: ${taste}` : "",
  ].filter(Boolean).join("\n");
  try {
    const msg = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 400,
      system: SYSTEM,
      messages: [{ role: "user", content: ctx }],
    });
    const t = msg.content[0]?.type === "text" ? msg.content[0].text.trim() : "";
    return t || null;
  } catch (err) {
    console.warn("[weekly] Lumi sem texto:", (err as Error).message);
    return null;
  }
}

export async function getWeeklyRecap(userId: string): Promise<WeeklyRecap> {
  const tz = await getUserTz(userId);
  const stats = await computeWeekStats(userId, tz);
  const cacheKey = `lumi:weekly:${userId}:${stats.to}`;
  const cached = await redis.get(cacheKey).catch(() => null);
  if (cached) return { stats, ...(JSON.parse(cached) as Pick<WeeklyRecap, "text" | "source">) };

  const [user, taste] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    getTasteSummary(userId).catch(() => ""),
  ]);
  const name = user?.name ?? "";
  const ai = stats.xp > 0 ? await lumiText(stats, name, taste) : null;
  const out = ai ? { text: ai, source: "lumi" as const } : { text: baseRecapText(stats, name), source: "base" as const };
  // texto do modelo: guarda o dia todo; o pronto é barato, guarda pouco
  await redis.set(cacheKey, JSON.stringify(out), "EX", ai ? 86_400 : 900).catch(() => {});
  return { stats, ...out };
}

/** Domingo 19h–21h no fuso do usuário, uma vez por semana. */
export async function runWeeklyForUser(userId: string, tz: string, now = new Date()): Promise<boolean> {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  if (p.weekday !== "Sun" || Number(p.hour) < 19 || Number(p.hour) >= 21) return false;

  const pref = await prisma.userPreference.findFirst({ where: { userId, key: "lumi_nudges" } });
  if (pref?.value === "off") return false;

  const flag = `lumi:weekly-push:${userId}:${dayKey(now, tz)}`;
  const first = await redis.set(flag, "1", "EX", 3 * 86_400, "NX");
  if (first !== "OK") return false;

  const recap = await getWeeklyRecap(userId);
  if (recap.stats.xp === 0 && recap.stats.xpPrev === 0) return false; // nunca jogou: não incomodar
  const body = recap.stats.xp > 0
    ? `${recap.stats.xp} XP em ${recap.stats.activeDays} dias. Vem ver o que eu achei da sua semana.`
    : "Semana parada? Te conto como recomeçar leve.";
  await sendPushNotification(userId, { title: "Seu resumo da semana chegou ✦", body, url: "/m/quest#semana", tag: "lumi-weekly", module: "quest" });
  return true;
}
