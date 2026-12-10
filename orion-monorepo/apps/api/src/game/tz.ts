import { prisma } from "../db/prisma.js";
import { DEFAULT_TZ, dayKey } from "./rules.js";

/* Fuso do usuário (UserProfile.timezone), com cache curto em memória.
   Hábitos e jogo usam a mesma fonte para "hoje" não divergir. */

const cache = new Map<string, { tz: string; at: number }>();
const TTL_MS = 10 * 60 * 1000;

function isValidTz(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function getUserTz(userId: string): Promise<string> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.tz;
  let tz = DEFAULT_TZ;
  try {
    const p = await prisma.userProfile.findUnique({ where: { userId }, select: { timezone: true } });
    if (p?.timezone && isValidTz(p.timezone)) tz = p.timezone;
  } catch {
    /* sem perfil: usa padrão */
  }
  cache.set(userId, { tz, at: Date.now() });
  return tz;
}

export async function userToday(userId: string): Promise<string> {
  return dayKey(new Date(), await getUserTz(userId));
}
