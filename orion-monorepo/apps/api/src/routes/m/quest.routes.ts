import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { ApiError } from "../../middleware/error.js";
import { prisma } from "../../db/prisma.js";
import { getBoard, getProfile, setQuestCompleted } from "../../game/game.service.js";
import { SocialError, addFriend, getSocial, removeFriend } from "../../game/social.service.js";
import { getWeeklyRecap } from "../../game/weekly.js";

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
