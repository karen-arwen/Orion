import { prisma } from "../db/prisma.js";

export interface SearchResult {
  type: "task" | "note" | "journal" | "transaction" | "contact" | "goal" | "subscription" | "media" | "recipe" | "travel";
  id: string;
  title: string;
  subtitle?: string;
  module: string;
  icon: string;
  score: number;
}

function score(text: string, q: string): number {
  const t = text.toLowerCase();
  const query = q.toLowerCase();
  if (t === query) return 100;
  if (t.startsWith(query)) return 80;
  if (t.includes(query)) return 60;
  // word match
  const words = query.split(/\s+/);
  const matched = words.filter(w => t.includes(w)).length;
  return Math.round((matched / words.length) * 40);
}

function rankBy(arr: SearchResult[]): SearchResult[] {
  return arr.sort((a, b) => b.score - a.score).slice(0, 30);
}

export async function globalSearch(userId: string, q: string): Promise<SearchResult[]> {
  if (!q || q.trim().length < 2) return [];
  const query = q.trim();
  const results: SearchResult[] = [];

  await Promise.allSettled([
    // Tasks
    prisma.task.findMany({
      where: { userId, OR: [{ title: { contains: query, mode: "insensitive" } }, { notes: { contains: query, mode: "insensitive" } }] },
      take: 10,
    }).then(rows => {
      rows.forEach(r => {
        const s = Math.max(score(r.title, query), r.notes ? score(r.notes, query) : 0);
        if (s > 0) results.push({ type: "task", id: r.id, title: r.title, subtitle: r.notes?.slice(0, 60) ?? r.status, module: "life", icon: "◈", score: s });
      });
    }),

    // Knowledge graph (notas/conceitos/pessoas que a IA aprendeu)
    prisma.kGEntity.findMany({
      where: { userId, name: { contains: query, mode: "insensitive" } },
      take: 10,
    }).then(rows => {
      rows.forEach(r => {
        const s = score(r.name, query);
        if (s > 0) results.push({ type: "note", id: r.id, title: r.name, subtitle: r.type, module: "knowledge", icon: "◎", score: s });
      });
    }),

    // Finance transactions
    prisma.financeTransaction.findMany({
      where: { userId, OR: [{ merchant: { contains: query, mode: "insensitive" } }, { category: { contains: query, mode: "insensitive" } }, { note: { contains: query, mode: "insensitive" } }] },
      take: 8,
    }).then(rows => {
      rows.forEach(r => {
        const s = Math.max(
          r.merchant ? score(r.merchant, query) : 0,
          score(r.category, query),
          r.note ? score(r.note, query) : 0,
        );
        if (s > 0) results.push({ type: "transaction", id: r.id, title: r.merchant ?? r.category, subtitle: `R$ ${r.amount.toFixed(2)} · ${r.category}`, module: "finance", icon: "◈", score: s });
      });
    }),

    // Contacts
    prisma.socialContact.findMany({
      where: { userId, OR: [{ name: { contains: query, mode: "insensitive" } }, { context: { contains: query, mode: "insensitive" } }] },
      take: 8,
    }).then(rows => {
      rows.forEach(r => {
        const s = Math.max(score(r.name, query), r.context ? score(r.context, query) : 0);
        if (s > 0) results.push({ type: "contact", id: r.id, title: r.name, subtitle: r.context.slice(0, 60) || undefined, module: "social", icon: "◎", score: s });
      });
    }),

    // Finance goals
    prisma.financeGoal.findMany({
      where: { userId, name: { contains: query, mode: "insensitive" } },
      take: 5,
    }).then(rows => {
      rows.forEach(r => {
        const s = score(r.name, query);
        if (s > 0) results.push({ type: "goal", id: r.id, title: r.name, subtitle: `Alvo: R$ ${r.targetAmount.toFixed(0)}`, module: "finance", icon: "▲", score: s });
      });
    }),

    // Media (books/movies)
    prisma.mediaItem.findMany({
      where: { userId, OR: [{ title: { contains: query, mode: "insensitive" } }, { notes: { contains: query, mode: "insensitive" } }] },
      take: 8,
    }).then(rows => {
      rows.forEach(r => {
        const s = Math.max(score(r.title, query), r.notes ? score(r.notes, query) : 0);
        if (s > 0) results.push({ type: "media", id: r.id, title: r.title, subtitle: `${r.kind} · ${r.status}`, module: "media", icon: "▸", score: s });
      });
    }),


    // Diário
    prisma.journalEntry.findMany({
      where: {
        userId,
        OR: ["q1", "q2", "q3", "freeText"].map((f) => ({ [f]: { contains: query, mode: "insensitive" as const } })),
      },
      orderBy: { date: "desc" },
      take: 5,
    }).then(rows => {
      rows.forEach(r => {
        const text = [r.freeText, r.q1, r.q2, r.q3].filter(Boolean).join(" · ");
        const s = score(text, query);
        if (s > 0) results.push({ type: "journal", id: r.id, title: `Diário · ${r.date}`, subtitle: text.slice(0, 60), module: "diary", icon: "✦", score: s });
      });
    }),
  ]);

  return rankBy(results);
}
