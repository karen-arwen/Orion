import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { TASTE_KINDS, TASTE_LIMITS, TASTE_SOURCES, type TasteSource } from "@orion/types";
import { ApiError } from "../../middleware/error.js";
import {
  TasteError,
  deleteAll,
  deleteSource,
  enableSource,
  getOverview,
  replaceItems,
  syncSource,
} from "../../taste/taste.service.js";

/* NEXUS · Perfil de gostos — opt-in por fonte, apagável a qualquer hora. */

export const tasteRouter: Router = Router();

function requireUser(req: Request): string {
  if (!req.user) throw new ApiError(401, "UNAUTHENTICATED", "Sessão necessária.");
  return req.user.id;
}

const sourceSchema = z.enum(TASTE_SOURCES as [TasteSource, ...TasteSource[]]);
const importSchema = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(TASTE_KINDS as [string, ...string[]]),
        label: z.string().min(1).max(TASTE_LIMITS.labelMax),
        weight: z.number().finite().positive(),
      }),
    )
    .max(TASTE_LIMITS.itemsPerSource),
});

function source(req: Request): TasteSource {
  const r = sourceSchema.safeParse(String(req.params.source));
  if (!r.success) throw new ApiError(400, "TASTE_SOURCE", "Fonte inválida.");
  return r.data;
}

function wrap(fn: (req: Request, userId: string) => Promise<unknown>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUser(req);
      await fn(req, userId);
      res.json({ ok: true, data: await getOverview(userId) });
    } catch (e) {
      next(e instanceof TasteError ? new ApiError(e.status, e.code, e.message) : e);
    }
  };
}

/** GET /v1/m/taste — fontes (consentimento, contagem) + perfil cruzado */
tasteRouter.get("/", wrap(async () => undefined));

/** POST /v1/m/taste/:source/enable — opt-in */
tasteRouter.post("/:source/enable", wrap((req, u) => enableSource(u, source(req))));

/** POST /v1/m/taste/:source/import { items } — resumo já agregado no aparelho */
tasteRouter.post("/:source/import", wrap(async (req, u) => {
  const body = importSchema.safeParse(req.body);
  if (!body.success) throw new ApiError(400, "TASTE_ITEMS", "Itens inválidos.");
  await replaceItems(u, source(req), body.data.items as never);
}));

/** POST /v1/m/taste/:source/sync — puxa via conta conectada (Spotify/YouTube) */
tasteRouter.post("/:source/sync", wrap((req, u) => syncSource(u, source(req))));

/** DELETE /v1/m/taste/:source — desliga e apaga os dados da fonte */
tasteRouter.delete("/:source", wrap((req, u) => deleteSource(u, source(req))));

/** DELETE /v1/m/taste — apaga tudo */
tasteRouter.delete("/", wrap((_req, u) => deleteAll(u)));
