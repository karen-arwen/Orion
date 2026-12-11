import type { GameEvent, GameFriend, GameOutcome, GameSocial } from "@orion/types";
import { prisma } from "../db/prisma.js";
import { computeProfile } from "./game.service.js";
import { RAID_REWARD, dayKey, friendCodeFor, normalizeFriendCode, raidTarget, shiftDay, weekStart } from "./rules.js";
import { getUserTz } from "./tz.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · social
   - código de amigo (estável, criado na primeira visita)
   - amizade nos dois sentidos
   - ranking semanal (XP de missões) e raid em grupo
═══════════════════════════════════════════════════════════════════ */

const MAX_FRIENDS = 30;
const RAID_SOURCE = "raid";

export class SocialError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function getOrCreateCode(userId: string): Promise<string> {
  const existing = await prisma.gameFriendCode.findUnique({ where: { userId } });
  if (existing) return existing.code;
  for (let salt = 0; salt < 6; salt++) {
    try {
      const row = await prisma.gameFriendCode.create({ data: { userId, code: friendCodeFor(userId, salt) } });
      return row.code;
    } catch {
      // colisão de código (ou corrida com outra requisição): tenta de novo
      const again = await prisma.gameFriendCode.findUnique({ where: { userId } });
      if (again) return again.code;
    }
  }
  throw new SocialError("Não consegui gerar seu código agora. Tente de novo.", 500);
}

export async function addFriend(userId: string, rawCode: string): Promise<void> {
  const code = normalizeFriendCode(rawCode);
  const target = await prisma.gameFriendCode.findUnique({ where: { code } });
  if (!target) throw new SocialError("Código não encontrado. Confira com quem te passou.", 404);
  if (target.userId === userId) throw new SocialError("Esse é o seu próprio código.");
  const count = await prisma.friendship.count({ where: { userId } });
  if (count >= MAX_FRIENDS) throw new SocialError(`Limite de ${MAX_FRIENDS} amigos por enquanto.`);
  await prisma.friendship.createMany({
    data: [
      { userId, friendId: target.userId },
      { userId: target.userId, friendId: userId },
    ],
    skipDuplicates: true,
  });
}

export async function removeFriend(userId: string, friendId: string): Promise<void> {
  await prisma.friendship.deleteMany({
    where: { OR: [{ userId, friendId }, { userId: friendId, friendId: userId }] },
  });
}

/** XP de missões de cada membro dentro da semana (fuso de quem está vendo). */
async function weeklyXp(memberIds: string[], week: string, tz: string): Promise<Map<string, number>> {
  const since = new Date(Date.now() - 8 * 24 * 3600 * 1000);
  const rows = await prisma.xPEvent.findMany({
    where: { userId: { in: memberIds }, createdAt: { gte: since }, source: { startsWith: "quest:" } },
    select: { userId: true, amount: true, createdAt: true },
  });
  const end = shiftDay(week, 6);
  const out = new Map<string, number>(memberIds.map((id) => [id, 0]));
  for (const r of rows) {
    const d = dayKey(r.createdAt, tz);
    if (d >= week && d <= end) out.set(r.userId, (out.get(r.userId) ?? 0) + r.amount);
  }
  for (const [k, v] of out) out.set(k, Math.max(0, v));
  return out;
}

export async function getSocial(userId: string): Promise<{ social: GameSocial; outcome: GameOutcome | null }> {
  const tz = await getUserTz(userId);
  const week = weekStart(dayKey(new Date(), tz));
  const [myCode, links] = await Promise.all([
    getOrCreateCode(userId),
    prisma.friendship.findMany({ where: { userId }, select: { friendId: true }, take: MAX_FRIENDS }),
  ]);
  const memberIds = [userId, ...links.map((l) => l.friendId)];
  const [users, xpMap, profiles] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: memberIds } }, select: { id: true, name: true, avatar: true } }),
    weeklyXp(memberIds, week, tz),
    Promise.all(memberIds.map((id) => computeProfile(id, tz))),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));

  const friends: GameFriend[] = memberIds.map((id, i) => {
    const p = profiles[i]!;
    const u = userMap.get(id);
    return {
      userId: id,
      name: u?.name?.split(" ")[0] || "Caçador(a)",
      avatar: u?.avatar ?? null,
      level: p.level,
      rank: p.rank,
      className: p.hunterClass.name,
      classSigil: p.hunterClass.sigil,
      streak: p.streak.current,
      weekXp: xpMap.get(id) ?? 0,
      isMe: id === userId,
    };
  }).sort((a, b) => b.weekXp - a.weekXp || b.level - a.level);

  const target = raidTarget(profiles.map((p) => p.level));
  const progress = friends.reduce((s, f) => s + f.weekXp, 0);
  const groupRaid = memberIds.length >= 2;
  const cleared = groupRaid && progress >= target;

  // recompensa da raid: uma vez por semana por pessoa
  let outcome: GameOutcome | null = null;
  if (cleared) {
    const claimed = await prisma.xPEvent.findFirst({ where: { userId, source: RAID_SOURCE, detail: week } });
    if (!claimed) {
      await prisma.xPEvent.create({ data: { userId, amount: RAID_REWARD, source: RAID_SOURCE, detail: week } });
      const events: GameEvent[] = [
        { kind: "raid_cleared", reward: RAID_REWARD },
        { kind: "xp", amount: RAID_REWARD, stat: null, reason: "Raid em grupo concluída" },
      ];
      outcome = { xpGained: RAID_REWARD, events, profile: await computeProfile(userId, tz) };
    }
  }

  return {
    social: {
      myCode,
      friends,
      raid: { target, progress: Math.min(progress, target), cleared, reward: RAID_REWARD, members: memberIds.length },
    },
    outcome,
  };
}
