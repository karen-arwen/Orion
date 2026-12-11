import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { ApiError } from "../../middleware/error.js";
import {
  LIST_KINDS, ListError, addItems, addMember, clearDone, createList, deleteList, getList,
  listLists, removeItem, removeMember, setItemDone,
} from "../../lists/lists.service.js";

/* NEXUS · Listas compartilhadas com amigos. */

export const listsRouter: Router = Router();

function requireUser(req: Request): string {
  if (!req.user) throw new ApiError(401, "UNAUTHENTICATED", "Sessão necessária.");
  return req.user.id;
}

const id = z.string().min(1).max(64);
const text = z.string().trim().min(1).max(160);

function h(fn: (req: Request, userId: string) => Promise<unknown>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await fn(req, requireUser(req));
      res.json({ ok: true, data });
    } catch (e) {
      if (e instanceof ListError) return next(new ApiError(e.status, "LISTS", e.message));
      if (e instanceof z.ZodError) return next(new ApiError(400, "LISTS_INPUT", "Dados inválidos."));
      next(e);
    }
  };
}

listsRouter.get("/", h((_req, u) => listLists(u)));
listsRouter.post("/", h((req, u) => {
  const b = z.object({ title: z.string().trim().min(1).max(80), kind: z.enum(LIST_KINDS).default("outro"), items: z.array(text).max(100).optional() }).parse(req.body);
  return createList(u, b.title, b.kind, b.items);
}));
listsRouter.get("/:id", h((req, u) => getList(u, id.parse(req.params.id))));
listsRouter.delete("/:id", h(async (req, u) => { await deleteList(u, id.parse(req.params.id)); return { deleted: true }; }));
listsRouter.post("/:id/items", h((req, u) => {
  const b = z.object({ items: z.array(text).min(1).max(100) }).parse(req.body);
  return addItems(u, id.parse(req.params.id), b.items);
}));
listsRouter.post("/:id/clear-done", h((req, u) => clearDone(u, id.parse(req.params.id))));
listsRouter.patch("/items/:itemId", h((req, u) => setItemDone(u, id.parse(req.params.itemId), z.object({ done: z.boolean() }).parse(req.body).done)));
listsRouter.delete("/items/:itemId", h((req, u) => removeItem(u, id.parse(req.params.itemId))));
listsRouter.post("/:id/members", h((req, u) => addMember(u, id.parse(req.params.id), z.object({ friendId: id }).parse(req.body).friendId)));
listsRouter.delete("/:id/members/:userId", h((req, u) => removeMember(u, id.parse(req.params.id), id.parse(req.params.userId))));
