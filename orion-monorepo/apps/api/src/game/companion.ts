import { prisma } from "../db/prisma.js";
import { redis } from "../db/redis.js";
import { sendPushNotification } from "../modules/push.service.js";
import { getProfile } from "./game.service.js";
import { runWeeklyForUser } from "./weekly.js";
import { ensureGate, fmtMinutes } from "./gates.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Lumi não abandona
   A cada 15 min (job trigger_engine) a Lumi olha cada usuário e decide
   se vale chamar: missões da manhã, streak em risco, fim do dia e
   "você sumiu". No máximo 1 chamada de cada tipo por dia, nunca entre
   22h e 8h, e o "sumiu" no máximo a cada 2 dias.
═══════════════════════════════════════════════════════════════════ */

export type NudgeKind = "morning" | "streak_risk" | "evening" | "comeback";

export interface NudgeState {
  hour: number;
  completedToday: number;
  totalToday: number;
  streak: number;
  /** Dias desde a última atividade (missão, chat). */
  daysAway: number;
  /** Tipos já enviados hoje (e "comeback" nos últimos 2 dias). */
  sent: ReadonlySet<NudgeKind>;
}

export interface Nudge {
  kind: NudgeKind;
  title: string;
  body: string;
  url: string;
}

function pick<T>(list: T[], seed: number): T {
  return list[Math.abs(seed) % list.length]!;
}

/** Regra pura: qual chamada (se alguma) faz sentido agora. */
export function planNudge(s: NudgeState, seed = 0): Nudge | null {
  if (s.hour < 8 || s.hour >= 22) return null; // horário de silêncio

  if (s.daysAway >= 2 && !s.sent.has("comeback") && s.hour >= 10 && s.hour < 21) {
    return {
      kind: "comeback",
      title: "Lumi sentiu sua falta ✦",
      body: pick([
        `Faz ${s.daysAway} dias que você não aparece. Uma missão pequena hoje já reacende tudo.`,
        "O Sistema ficou quieto sem você. Volta? Separei missões leves pra recomeçar.",
        "Sem cobrança: só uma missão de 5 minutos e a gente retoma daí.",
      ], seed),
      url: "/m/quest",
    };
  }

  const pending = s.totalToday - s.completedToday;

  if (s.hour >= 9 && s.hour < 12 && s.completedToday === 0 && s.totalToday > 0 && !s.sent.has("morning")) {
    return {
      kind: "morning",
      title: "Missões do dia liberadas",
      body: pick([
        `${s.totalToday} missões esperando. Começa pela mais fácil?`,
        `Bom dia! Hoje são ${s.totalToday} missões. A primeira dá o embalo.`,
      ], seed),
      url: "/m/quest",
    };
  }

  if (s.hour >= 19 && s.streak >= 2 && s.completedToday === 0 && !s.sent.has("streak_risk")) {
    return {
      kind: "streak_risk",
      title: `Seu streak de ${s.streak} dias está em risco 🔥`,
      body: "Uma missão antes de dormir mantém a sequência viva.",
      url: "/m/quest",
    };
  }

  if (s.hour >= 19 && s.hour < 22 && pending > 0 && s.completedToday > 0 && !s.sent.has("evening")) {
    return {
      kind: "evening",
      title: "Quase lá ✦",
      body: pending === 1 ? "Falta só 1 missão pra fechar o dia." : `Faltam ${pending} missões. Fecha mais uma?`,
      url: "/m/quest",
    };
  }

  return null;
}

// ─── Runner ──────────────────────────────────────────────────────

function localParts(tz: string, now = new Date()): { hour: number; date: string } {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { hour: Number(p.hour), date: `${p.year}-${p.month}-${p.day}` };
}

const KINDS: NudgeKind[] = ["morning", "streak_risk", "evening", "comeback"];
const key = (u: string, k: NudgeKind, d: string): string => (k === "comeback" ? `lumi:nudge:${u}:comeback` : `lumi:nudge:${u}:${k}:${d}`);

async function lastActivity(userId: string): Promise<Date | null> {
  const [xp, msg] = await Promise.all([
    prisma.xPEvent.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.message.findFirst({ where: { conversation: { userId }, role: "user" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  const t = Math.max(xp?.createdAt.getTime() ?? 0, msg?.createdAt.getTime() ?? 0);
  return t ? new Date(t) : null;
}

export async function runCompanionForUser(userId: string, tz: string): Promise<NudgeKind | null> {
  const enabled = await prisma.userPreference.findFirst({ where: { userId, key: "lumi_nudges" } });
  if (enabled?.value === "off") return null;

  const { hour, date } = localParts(tz);
  if (hour < 8 || hour >= 22) return null;

  const sentFlags = await Promise.all(KINDS.map((k) => redis.exists(key(userId, k, date))));
  const sent = new Set(KINDS.filter((_, i) => sentFlags[i] === 1));
  if (sent.size >= 2 && !sent.has("comeback")) return null; // no máximo 2 por dia

  const [profile, last] = await Promise.all([getProfile(userId), lastActivity(userId)]);
  if (!last) return null; // nunca usou: não incomodar
  const daysAway = Math.floor((Date.now() - last.getTime()) / 86_400_000);

  const nudge = planNudge(
    { hour, completedToday: profile.today.completed, totalToday: profile.today.total, streak: profile.streak.current, daysAway, sent },
    Number(date.replace(/-/g, "")),
  );
  if (!nudge) return null;

  await redis.set(key(userId, nudge.kind, date), "1", "EX", nudge.kind === "comeback" ? 2 * 86_400 : 86_400);
  await sendPushNotification(userId, { title: nudge.title, body: nudge.body, url: nudge.url, tag: `lumi-${nudge.kind}`, module: "quest" });
  return nudge.kind;
}

/** Portão abriu: avisa uma vez (respeita o "não me chame" e o silêncio da noite). */
export async function runGateAlertForUser(userId: string, tz: string): Promise<boolean> {
  const enabled = await prisma.userPreference.findFirst({ where: { userId, key: "lumi_nudges" } });
  if (enabled?.value === "off") return false;
  const { hour } = localParts(tz);
  if (hour < 8 || hour >= 22) return false;
  const profile = await getProfile(userId);
  const { gate } = await ensureGate(userId, tz, profile.rank, new Date(), false);
  if (!gate || gate.status !== "open") return false;
  const k = `gate:push:${gate.id}`;
  if (await redis.exists(k)) return false;
  await redis.set(k, "1", "EX", 86_400);
  await sendPushNotification(userId, {
    title: `[ Sistema ] Portão ${gate.rank}${gate.red ? " vermelho" : ""} aberto`,
    body: `${gate.name}. Fecha às ${fmtMinutes(gate.closesAt)}. ${gate.objective.text}.`,
    url: "/m/quest#portao",
    tag: `gate-${gate.day}`,
    module: "quest",
  });
  return true;
}

export async function runCompanionForAll(): Promise<{ scanned: number; sent: number }> {
  const users = await prisma.user.findMany({ select: { id: true, profile: { select: { timezone: true } } } });
  let sent = 0;
  for (const u of users) {
    const tz = u.profile?.timezone || "America/Sao_Paulo";
    await runWeeklyForUser(u.id, tz).catch((e) => console.warn(`[weekly] ${u.id}:`, (e as Error).message));
    const r = await runCompanionForUser(u.id, tz).catch((e) => {
      console.warn(`[companion] ${u.id}:`, (e as Error).message);
      return null;
    });
    if (r) sent++;
    const g = await runGateAlertForUser(u.id, tz).catch((e) => {
      console.warn(`[gate] ${u.id}:`, (e as Error).message);
      return false;
    });
    if (g) sent++;
  }
  return { scanned: users.length, sent };
}
