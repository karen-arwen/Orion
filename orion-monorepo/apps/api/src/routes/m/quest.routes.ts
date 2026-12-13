import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { ApiError } from "../../middleware/error.js";
import { prisma } from "../../db/prisma.js";
import { getBoard, getProfile, setQuestCompleted } from "../../game/game.service.js";
import { SocialError, addFriend, getSocial, removeFriend } from "../../game/social.service.js";
import { getWeeklyRecap } from "../../game/weekly.js";
import type { GameEvent, GameOutcome } from "@orion/types";
import { getUserTz } from "../../game/tz.js";
import { GateError, claimFeatGate } from "../../game/gates.js";
import { computeAwakening } from "../../game/awakening.js";
import { getArmy, renameShadow } from "../../game/shadows.js";
import { RivalError, answerDuel, challenge, createBoss, deleteBoss, hitBoss, listBosses, listDuels } from "../../game/rivals.js";
import { getFinanceGame, getMonthReplay, getPet, getSeason, renamePet } from "../../game/seasons.js";

/* NEXUS · missões, XP, ranks. Toda resposta que mexe no jogo leva `game`
   (GameOutcome) no topo — o web usa isso para abrir a janela do Sistema. */

export const questRouter: Router = Router();

function requireUser(req: Request): string {
  if (!req.user) throw new ApiError(401, "UNAUTHENTICATED", "Sessão necessária.");
  return req.user.id;
}

/** GET /v1/m/quest/board — perfil + missões de hoje (gera/sincroniza) */
questRouter.get("/board", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    const { events, ...board } = await getBoard(userId);
    res.json({
      ok: true,
      data: board,
      ...(events.length && { game: { xpGained: 0, events, profile: board.profile } }),
    });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/profile — só o perfil (nível, rank, stats, streak) */
questRouter.get("/profile", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    res.json({ ok: true, data: await getProfile(userId) });
  } catch (err) { next(err); }
});

const idSchema = z.string().min(1).max(64);

async function setCompleted(req: Request, res: Response, next: NextFunction, completed: boolean): Promise<void> {
  try {
    const userId = requireUser(req);
    const id = idSchema.parse(req.params.id);
    let outcome;
    try {
      outcome = await setQuestCompleted(userId, id, completed);
    } catch (e) {
      throw new ApiError(400, "QUEST", e instanceof Error ? e.message : "Falha na missão.");
    }
    res.json({ ok: true, data: outcome, game: outcome });
  } catch (err) { next(err); }
}

/** POST /v1/m/quest/quests/:id/complete */
questRouter.post("/quests/:id/complete", (req, res, next) => void setCompleted(req, res, next, true));

/** POST /v1/m/quest/quests/:id/undo */
questRouter.post("/quests/:id/undo", (req, res, next) => void setCompleted(req, res, next, false));

// ── Social: amigos, ranking semanal, raid ────────────────────────

function socialError(e: unknown): never {
  if (e instanceof SocialError) throw new ApiError(e.status, "SOCIAL", e.message);
  throw e;
}

/** GET /v1/m/quest/social — meu código, amigos (ranking da semana) e raid */
questRouter.get("/social", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    const { social, outcome } = await getSocial(userId).catch(socialError);
    res.json({ ok: true, data: social, ...(outcome && { game: outcome }) });
  } catch (err) { next(err); }
});

const friendSchema = z.object({ code: z.string().min(4).max(20) });

/** POST /v1/m/quest/friends { code } — adiciona amigo pelo código */
questRouter.post("/friends", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    const { code } = friendSchema.parse(req.body);
    await addFriend(userId, code).catch(socialError);
    res.json({ ok: true, data: { added: true } });
  } catch (err) { next(err); }
});

/** DELETE /v1/m/quest/friends/:id — desfaz a amizade (nos dois sentidos) */
questRouter.delete("/friends/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    await removeFriend(userId, idSchema.parse(req.params.id));
    res.json({ ok: true, data: { removed: true } });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/weekly — resumo da semana da Lumi */
questRouter.get("/weekly", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    res.json({ ok: true, data: await getWeeklyRecap(userId) });
  } catch (err) { next(err); }
});

/** GET/POST /v1/m/quest/nudges — a Lumi pode me chamar? (padrão: sim) */
questRouter.get("/nudges", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    const pref = await prisma.userPreference.findFirst({ where: { userId, key: "lumi_nudges" } });
    res.json({ ok: true, data: { on: pref?.value !== "off" } });
  } catch (err) { next(err); }
});

questRouter.post("/nudges", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    const { on } = z.object({ on: z.boolean() }).parse(req.body);
    const value = on ? "on" : "off";
    await prisma.userPreference.upsert({
      where: { userId_key_layer: { userId, key: "lumi_nudges", layer: "current" } },
      update: { value, updatedAt: new Date() },
      create: { userId, key: "lumi_nudges", value, layer: "current", confidence: 1 },
    });
    res.json({ ok: true, data: { on } });
  } catch (err) { next(err); }
});

// ── Portões, despertar, sombras, chefes, duelos, temporada, pet, finanças, replay ──

function gameErr(e: unknown, code: string): never {
  if (e instanceof RivalError) throw new ApiError(e.status, code, e.message);
  if (e instanceof GateError) throw new ApiError(400, code, e.message);
  if (e instanceof z.ZodError) throw e;
  throw new ApiError(400, code, e instanceof Error ? e.message : "Falha.");
}

/** Monta um GameOutcome a partir de eventos soltos. */
async function outcomeOf(userId: string, events: GameEvent[]): Promise<GameOutcome | null> {
  if (!events.length) return null;
  const profile = await getProfile(userId);
  return { xpGained: events.reduce((s, e) => s + (e.kind === "xp" ? e.amount : 0), 0), events, profile };
}

/** POST /v1/m/quest/gates/:id/claim — feito do portão confirmado */
questRouter.post("/gates/:id/claim", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const tz = await getUserTz(userId);
    const events = await claimFeatGate(userId, idSchema.parse(req.params.id), tz).catch((e) => gameErr(e, "GATE"));
    const game = await outcomeOf(userId, events);
    res.json({ ok: true, data: { cleared: events.length > 0 }, ...(game && { game }) });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/awakening */
questRouter.get("/awakening", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    res.json({ ok: true, data: await computeAwakening(userId, await getUserTz(userId)) });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/army — exército de sombras */
questRouter.get("/army", async (req, res, next) => {
  try {
    res.json({ ok: true, data: await getArmy(requireUser(req)) });
  } catch (err) { next(err); }
});

/** PATCH /v1/m/quest/army/:habitId { name } — renomear sombra */
questRouter.patch("/army/:habitId", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const { name } = z.object({ name: z.string().max(40) }).parse(req.body);
    await renameShadow(userId, idSchema.parse(req.params.habitId), name).catch((e) => gameErr(e, "SHADOW"));
    res.json({ ok: true, data: { renamed: true } });
  } catch (err) { next(err); }
});

const statEnum = z.enum(["forca", "foco", "vontade", "intelecto", "vitalidade", "carisma"]);

/** GET /v1/m/quest/bosses — chefes da vida real (meus e em dupla) */
questRouter.get("/bosses", async (req, res, next) => {
  try {
    res.json({ ok: true, data: await listBosses(requireUser(req)) });
  } catch (err) { next(err); }
});

/** POST /v1/m/quest/bosses { name, steps[], deadline?, allyId?, stat? } */
questRouter.post("/bosses", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const input = z.object({
      name: z.string().min(1).max(80),
      steps: z.array(z.string().max(140)).min(1).max(30),
      deadline: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullable().optional(),
      allyId: z.string().max(64).nullable().optional(),
      stat: statEnum.optional(),
    }).parse(req.body);
    const deadline = input.deadline && /^\d{4}-\d{2}-\d{2}$/.test(input.deadline) ? `${input.deadline}T23:59:00-03:00` : input.deadline;
    res.json({ ok: true, data: await createBoss(userId, { ...input, deadline }).catch((e) => gameErr(e, "BOSS")) });
  } catch (err) { next(err); }
});

/** POST /v1/m/quest/bosses/:id/hit { stepId, done } */
questRouter.post("/bosses/:id/hit", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const { stepId, done } = z.object({ stepId: z.string().max(20), done: z.boolean() }).parse(req.body);
    const r = await hitBoss(userId, idSchema.parse(req.params.id), stepId, done).catch((e) => gameErr(e, "BOSS"));
    const game = await outcomeOf(userId, r.events);
    res.json({ ok: true, data: r.boss, ...(game && { game }) });
  } catch (err) { next(err); }
});

/** DELETE /v1/m/quest/bosses/:id — desistir */
questRouter.delete("/bosses/:id", async (req, res, next) => {
  try {
    await deleteBoss(requireUser(req), idSchema.parse(req.params.id)).catch((e) => gameErr(e, "BOSS"));
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/duels */
questRouter.get("/duels", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const { duels, events } = await listDuels(userId);
    const game = await outcomeOf(userId, events);
    res.json({ ok: true, data: duels, ...(game && { game }) });
  } catch (err) { next(err); }
});

/** POST /v1/m/quest/duels { opponentId, stat? } */
questRouter.post("/duels", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const { opponentId, stat } = z.object({ opponentId: z.string().max(64), stat: statEnum.nullable().optional() }).parse(req.body);
    await challenge(userId, opponentId, stat ?? null).catch((e) => gameErr(e, "DUEL"));
    res.json({ ok: true, data: { sent: true } });
  } catch (err) { next(err); }
});

/** POST /v1/m/quest/duels/:id/answer { accept } */
questRouter.post("/duels/:id/answer", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    await answerDuel(userId, idSchema.parse(req.params.id), accept).catch((e) => gameErr(e, "DUEL"));
    res.json({ ok: true, data: { accepted: accept } });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/season */
questRouter.get("/season", async (req, res, next) => {
  try {
    res.json({ ok: true, data: await getSeason(requireUser(req)) });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/pet · POST /v1/m/quest/pet { name } */
questRouter.get("/pet", async (req, res, next) => {
  try {
    res.json({ ok: true, data: await getPet(requireUser(req)) });
  } catch (err) { next(err); }
});
questRouter.post("/pet", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const { name } = z.object({ name: z.string().max(30) }).parse(req.body);
    await renamePet(userId, name);
    res.json({ ok: true, data: await getPet(userId) });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/finance — cofres, dias sem gasto (dá o XP pendente) */
questRouter.get("/finance", async (req, res, next) => {
  try {
    const userId = requireUser(req);
    const fin = await getFinanceGame(userId);
    const game = await outcomeOf(userId, fin.events);
    res.json({ ok: true, data: { ...fin, events: [] }, ...(game && { game }) });
  } catch (err) { next(err); }
});

/** GET /v1/m/quest/replay?month=YYYY-MM */
questRouter.get("/replay", async (req, res, next) => {
  try {
    const month = typeof req.query.month === "string" ? req.query.month : undefined;
    res.json({ ok: true, data: await getMonthReplay(requireUser(req), month) });
  } catch (err) { next(err); }
});
