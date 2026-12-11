import { prisma } from "../db/prisma.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Listas compartilhadas (mercado, casa, viagem)
   Dono + amigos convidados. Só quem é amigo do dono pode entrar.
═══════════════════════════════════════════════════════════════════ */

export const LIST_KINDS = ["mercado", "casa", "viagem", "outro"] as const;
export type ListKind = (typeof LIST_KINDS)[number];

export class ListError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const MAX_LISTS = 30;
const MAX_ITEMS = 300;
const MAX_MEMBERS = 12;

export interface ListPerson { id: string; name: string; isOwner: boolean }
export interface ListItemView { id: string; text: string; done: boolean; addedBy: string; doneBy: string | null; createdAt: string }
export interface ListSummary { id: string; title: string; kind: ListKind; isOwner: boolean; open: number; done: number; people: ListPerson[]; updatedAt: string }
export interface ListDetail extends ListSummary { items: ListItemView[] }

const firstName = (n: string | null | undefined): string => n?.split(" ")[0] || "Amigo(a)";

async function access(userId: string, listId: string): Promise<{ isOwner: boolean; ownerId: string }> {
  const list = await prisma.sharedList.findUnique({
    where: { id: listId },
    select: { ownerId: true, members: { where: { userId }, select: { userId: true } } },
  });
  if (!list || (list.ownerId !== userId && list.members.length === 0)) throw new ListError(404, "Lista não encontrada.");
  return { isOwner: list.ownerId === userId, ownerId: list.ownerId };
}

async function people(ownerId: string, memberIds: string[], userId: string): Promise<{ list: ListPerson[]; names: Map<string, string> }> {
  const users = await prisma.user.findMany({ where: { id: { in: [ownerId, ...memberIds] } }, select: { id: true, name: true } });
  const names = new Map(users.map((u) => [u.id, u.id === userId ? "Você" : firstName(u.name)]));
  const list = [ownerId, ...memberIds].map((id) => ({ id, name: names.get(id) ?? "Amigo(a)", isOwner: id === ownerId }));
  return { list, names };
}

export async function listLists(userId: string): Promise<ListSummary[]> {
  const lists = await prisma.sharedList.findMany({
    where: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
    orderBy: { updatedAt: "desc" },
    include: { members: { select: { userId: true } }, items: { select: { done: true } } },
    take: MAX_LISTS,
  });
  const ids = [...new Set(lists.flatMap((l) => [l.ownerId, ...l.members.map((m) => m.userId)]))];
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const name = (id: string): string => (id === userId ? "Você" : firstName(users.find((u) => u.id === id)?.name));
  return lists.map((l) => ({
    id: l.id,
    title: l.title,
    kind: l.kind as ListKind,
    isOwner: l.ownerId === userId,
    open: l.items.filter((i) => !i.done).length,
    done: l.items.filter((i) => i.done).length,
    people: [l.ownerId, ...l.members.map((m) => m.userId)].map((id) => ({ id, name: name(id), isOwner: id === l.ownerId })),
    updatedAt: l.updatedAt.toISOString(),
  }));
}

export async function getList(userId: string, listId: string): Promise<ListDetail> {
  await access(userId, listId);
  const l = await prisma.sharedList.findUniqueOrThrow({
    where: { id: listId },
    include: { members: { select: { userId: true } }, items: { orderBy: [{ done: "asc" }, { createdAt: "asc" }] } },
  });
  const { list, names } = await people(l.ownerId, l.members.map((m) => m.userId), userId);
  const items = l.items.map((i) => ({
    id: i.id, text: i.text, done: i.done,
    addedBy: names.get(i.addedById) ?? "Amigo(a)",
    doneBy: i.doneById ? (names.get(i.doneById) ?? "Amigo(a)") : null,
    createdAt: i.createdAt.toISOString(),
  }));
  return {
    id: l.id, title: l.title, kind: l.kind as ListKind, isOwner: l.ownerId === userId,
    open: items.filter((i) => !i.done).length, done: items.filter((i) => i.done).length,
    people: list, updatedAt: l.updatedAt.toISOString(), items,
  };
}

export async function createList(userId: string, title: string, kind: ListKind, items: string[] = []): Promise<ListDetail> {
  const count = await prisma.sharedList.count({ where: { ownerId: userId } });
  if (count >= MAX_LISTS) throw new ListError(400, `Limite de ${MAX_LISTS} listas.`);
  const l = await prisma.sharedList.create({
    data: {
      ownerId: userId,
      title: title.trim().slice(0, 80) || "Nova lista",
      kind,
      items: { create: items.map((t) => t.trim()).filter(Boolean).slice(0, MAX_ITEMS).map((text) => ({ text: text.slice(0, 160), addedById: userId })) },
    },
  });
  return getList(userId, l.id);
}

async function touch(listId: string): Promise<void> {
  await prisma.sharedList.update({ where: { id: listId }, data: { updatedAt: new Date() } });
}

export async function addItems(userId: string, listId: string, texts: string[]): Promise<ListDetail> {
  await access(userId, listId);
  const clean = texts.map((t) => t.trim().slice(0, 160)).filter(Boolean);
  const count = await prisma.sharedListItem.count({ where: { listId } });
  if (count + clean.length > MAX_ITEMS) throw new ListError(400, `Limite de ${MAX_ITEMS} itens.`);
  await prisma.sharedListItem.createMany({ data: clean.map((text) => ({ listId, text, addedById: userId })) });
  await touch(listId);
  return getList(userId, listId);
}

export async function setItemDone(userId: string, itemId: string, done: boolean): Promise<ListDetail> {
  const item = await prisma.sharedListItem.findUnique({ where: { id: itemId }, select: { listId: true } });
  if (!item) throw new ListError(404, "Item não encontrado.");
  await access(userId, item.listId);
  await prisma.sharedListItem.update({ where: { id: itemId }, data: { done, doneById: done ? userId : null } });
  await touch(item.listId);
  return getList(userId, item.listId);
}

export async function removeItem(userId: string, itemId: string): Promise<ListDetail> {
  const item = await prisma.sharedListItem.findUnique({ where: { id: itemId }, select: { listId: true } });
  if (!item) throw new ListError(404, "Item não encontrado.");
  await access(userId, item.listId);
  await prisma.sharedListItem.delete({ where: { id: itemId } });
  await touch(item.listId);
  return getList(userId, item.listId);
}

export async function clearDone(userId: string, listId: string): Promise<ListDetail> {
  await access(userId, listId);
  await prisma.sharedListItem.deleteMany({ where: { listId, done: true } });
  await touch(listId);
  return getList(userId, listId);
}

export async function addMember(userId: string, listId: string, friendId: string): Promise<ListDetail> {
  const { isOwner } = await access(userId, listId);
  if (!isOwner) throw new ListError(403, "Só quem criou a lista pode convidar.");
  const friend = await prisma.friendship.findFirst({ where: { userId, friendId } });
  if (!friend) throw new ListError(400, "Só dá pra convidar amigos.");
  const count = await prisma.sharedListMember.count({ where: { listId } });
  if (count >= MAX_MEMBERS) throw new ListError(400, `Limite de ${MAX_MEMBERS} pessoas.`);
  await prisma.sharedListMember.upsert({
    where: { listId_userId: { listId, userId: friendId } },
    create: { listId, userId: friendId },
    update: {},
  });
  return getList(userId, listId);
}

/** Dono remove alguém; membro remove a si mesmo (sair da lista). */
export async function removeMember(userId: string, listId: string, memberId: string): Promise<{ left: boolean }> {
  const { isOwner } = await access(userId, listId);
  if (!isOwner && memberId !== userId) throw new ListError(403, "Você só pode sair da lista.");
  await prisma.sharedListMember.deleteMany({ where: { listId, userId: memberId } });
  return { left: memberId === userId };
}

export async function deleteList(userId: string, listId: string): Promise<void> {
  const { isOwner } = await access(userId, listId);
  if (!isOwner) throw new ListError(403, "Só quem criou pode apagar. Você pode sair da lista.");
  await prisma.sharedList.delete({ where: { id: listId } });
}

/** Usado pela Lumi: acha a lista pelo título (ou cria) e adiciona itens. */
export async function lumiAddToList(userId: string, title: string, kind: ListKind, items: string[]): Promise<ListDetail> {
  const existing = await prisma.sharedList.findFirst({
    where: { title: { equals: title.trim(), mode: "insensitive" }, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
    select: { id: true },
  });
  return existing ? addItems(userId, existing.id, items) : createList(userId, title, kind, items);
}
