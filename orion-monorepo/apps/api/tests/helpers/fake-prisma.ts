/* Prisma falso em memória — só o subconjunto usado pelo motor do jogo
   (where com igualdade, in, not, gte/lte, OR e relação habit.userId). */

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

let seq = 0;
const nextId = (): string => `id_${++seq}`;

function cmp(v: unknown): number | string {
  return v instanceof Date ? v.getTime() : (v as number | string);
}

function matchValue(value: unknown, cond: unknown): boolean {
  if (cond !== null && typeof cond === "object" && !(cond instanceof Date) && !Array.isArray(cond)) {
    const c = cond as Record<string, unknown>;
    if ("in" in c && !(c.in as unknown[]).includes(value)) return false;
    if ("not" in c && value === c.not) return false;
    if ("gte" in c && (value == null || cmp(value) < cmp(c.gte))) return false;
    if ("lte" in c && (value == null || cmp(value) > cmp(c.lte))) return false;
    if ("gt" in c && (value == null || cmp(value) <= cmp(c.gt))) return false;
    if ("startsWith" in c && !(typeof value === "string" && value.startsWith(c.startsWith as string))) return false;
    return true;
  }
  if (cond instanceof Date) return value instanceof Date && value.getTime() === cond.getTime();
  return value === cond;
}

export function createFakePrisma() {
  const tables: Record<string, Row[]> = {
    quest: [], xPEvent: [], achievement: [], habit: [], habitLog: [], task: [], userProfile: [], userPreference: [],
  };

  function matches(table: string, row: Row, where: Where = {}): boolean {
    for (const [k, cond] of Object.entries(where)) {
      if (k === "OR") {
        if (!(cond as Where[]).some((w) => matches(table, row, w))) return false;
        continue;
      }
      if (k === "habit" && table === "habitLog") {
        const habit = tables.habit!.find((h) => h.id === row.habitId);
        if (!habit || !matches("habit", habit, cond as Where)) return false;
        continue;
      }
      // chave composta de findUnique: { habitId_date: {...} }
      if (k.includes("_") && cond && typeof cond === "object" && !(cond instanceof Date)) {
        if (!matches(table, row, cond as Where)) return false;
        continue;
      }
      if (!matchValue(row[k], cond)) return false;
    }
    return true;
  }

  const uniqueKeys: Record<string, string[][]> = {
    quest: [["userId", "day", "sourceType", "sourceId"]],
    achievement: [["userId", "slug"]],
    habitLog: [["habitId", "date"]],
    userPreference: [["userId", "key", "layer"]],
  };

  function violatesUnique(table: string, data: Row): boolean {
    return (uniqueKeys[table] ?? []).some((keys) =>
      keys.every((k) => data[k] != null) &&
      tables[table]!.some((r) => keys.every((k) => r[k] === data[k])),
    );
  }

  const defaults: Record<string, () => Partial<Row>> = {
    quest: () => ({ completed: false, completedAt: null, createdAt: new Date(), steps: [] }),
    xPEvent: () => ({ createdAt: new Date(), stat: null, questId: null, detail: null }),
    achievement: () => ({ unlockedAt: new Date() }),
    habit: () => ({ archivedAt: null, streak: 0, bestStreak: 0, createdAt: new Date() }),
    habitLog: () => ({ createdAt: new Date() }),
    task: () => ({ status: "todo", parentId: null, priority: 2, energy: 2, isRecurring: false, scheduledFor: null, dueAt: null, createdAt: new Date() }),
  };

  function insert(table: string, data: Record<string, unknown>): Row {
    const row = { ...(defaults[table]?.() ?? {}), id: nextId(), ...data } as Row;
    if (violatesUnique(table, row)) {
      throw Object.assign(new Error(`Unique constraint failed on ${table}`), { code: "P2002" });
    }
    tables[table]!.push(row);
    return row;
  }

  function model(table: string) {
    const rows = () => tables[table]!;
    return {
      findMany: async (args: { where?: Where; take?: number } = {}) => {
        const out = rows().filter((r) => matches(table, r, args.where));
        return args.take ? out.slice(0, args.take) : out;
      },
      findFirst: async (args: { where?: Where } = {}) => rows().find((r) => matches(table, r, args.where)) ?? null,
      findUnique: async (args: { where: Where }) => rows().find((r) => matches(table, r, args.where)) ?? null,
      count: async (args: { where?: Where } = {}) => rows().filter((r) => matches(table, r, args.where)).length,
      create: async (args: { data: Record<string, unknown> }) => insert(table, args.data),
      createMany: async (args: { data: Record<string, unknown>[]; skipDuplicates?: boolean }) => {
        let count = 0;
        for (const d of args.data) {
          try { insert(table, d); count++; } catch (e) { if (!args.skipDuplicates) throw e; }
        }
        return { count };
      },
      update: async (args: { where: Where; data: Record<string, unknown> }) => {
        const r = rows().find((x) => matches(table, x, args.where));
        if (!r) throw new Error("not found");
        Object.assign(r, args.data);
        return r;
      },
      updateMany: async (args: { where: Where; data: Record<string, unknown> }) => {
        const hit = rows().filter((r) => matches(table, r, args.where));
        hit.forEach((r) => Object.assign(r, args.data));
        return { count: hit.length };
      },
      delete: async (args: { where: Where }) => {
        const i = rows().findIndex((r) => matches(table, r, args.where));
        const [r] = rows().splice(i, 1);
        return r;
      },
      upsert: async (args: { where: Where; update: Record<string, unknown>; create: Record<string, unknown> }) => {
        const row = rows().find((r) => matches(table, r, args.where));
        if (row) { Object.assign(row, args.update); return row; }
        return insert(table, args.create);
      },
      deleteMany: async (args: { where: Where }) => {
        const before = rows().length;
        tables[table] = rows().filter((r) => !matches(table, r, args.where));
        return { count: before - tables[table]!.length };
      },
      aggregate: async (args: { where?: Where }) => {
        const sum = rows().filter((r) => matches(table, r, args.where)).reduce((s, r) => s + (r.amount as number), 0);
        return { _sum: { amount: sum } };
      },
      groupBy: async (args: { by: string[]; where?: Where }) => {
        const key = args.by[0]!;
        const groups = new Map<unknown, number>();
        for (const r of rows().filter((x) => matches(table, x, args.where))) {
          groups.set(r[key], (groups.get(r[key]) ?? 0) + (r.amount as number));
        }
        return [...groups].map(([k, sum]) => ({ [key]: k, _sum: { amount: sum } }));
      },
    };
  }

  const prisma = Object.fromEntries(Object.keys(tables).map((t) => [t, model(t)])) as Record<string, ReturnType<typeof model>>;
  return { prisma, tables };
}
