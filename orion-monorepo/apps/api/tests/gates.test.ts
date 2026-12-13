import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createFakePrisma } from "./helpers/fake-prisma.js";

/* Portões no loop real (Prisma falso + relógio fixo). */

const fake = vi.hoisted(() => ({ current: null as null | ReturnType<typeof createFakePrisma> }));
vi.mock("../src/db/prisma.js", () => ({ get prisma() { return fake.current!.prisma; } }));
vi.mock("../src/config/env.js", () => ({ env: { ANTHROPIC_API_KEY: "test" } }));

const { getBoard, setQuestCompleted } = await import("../src/game/game.service.js");
const { rollGate, claimFeatGate } = await import("../src/game/gates.js");
type Spec = NonNullable<ReturnType<typeof rollGate>>;

const DAY = "2026-12-14";
const TZ = "America/Sao_Paulo";
const HABIT_FOR: Record<string, string> = {
  forca: "Treino", foco: "Pomodoro", vontade: "Arrumar a cama", intelecto: "Ler livro", vitalidade: "Beber água", carisma: "Ligar para amigo",
};

/** Acha um usuário cujo portão de hoje tem o formato pedido. */
function findUser(pred: (g: Spec) => boolean): { user: string; spec: Spec } {
  for (let i = 0; i < 5000; i++) {
    const g = rollGate(`user_${i}`, DAY, "E", "forca"); // sem XP, o atributo mais fraco é força
    if (g && pred(g)) return { user: `user_${i}`, spec: g };
  }
  throw new Error("nenhum usuário encontrado");
}

/** Hora local (Brasília, UTC−3) → Date. */
function at(minutes: number): Date {
  return new Date(Date.parse(`${DAY}T00:00:00Z`) + (minutes + 180) * 60_000);
}

beforeEach(() => {
  fake.current = createFakePrisma();
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => vi.useRealTimers());

describe("portão de atributo", () => {
  it("só aparece depois de abrir, anuncia uma vez e fecha sozinho com a missão certa", async () => {
    const { user, spec } = findUser((g) => g.objective.kind === "stat" && g.objective.count === 1 && !g.red);
    const stat = spec.objective.stat;
    fake.current!.tables.habit!.push({ id: "h1", userId: user, name: HABIT_FOR[stat]!, archivedAt: null, streak: 0, bestStreak: 0, createdAt: new Date() });

    vi.setSystemTime(at(spec.opensAt - 30));
    const before = await getBoard(user);
    expect(before.gate).toBeNull();

    vi.setSystemTime(at(spec.opensAt + 5));
    const b1 = await getBoard(user);
    expect(b1.gate).toMatchObject({ status: "open", rank: spec.rank, name: spec.name });
    expect(b1.events.some((e) => e.kind === "gate_open")).toBe(true);
    expect(b1.quests.some((q) => q.title.startsWith("Portão"))).toBe(false);
    expect(b1.profile.today.total).toBe(2); // ritual + Sistema; o portão não conta

    const b2 = await getBoard(user);
    expect(b2.events.some((e) => e.kind === "gate_open")).toBe(false);

    vi.setSystemTime(at(spec.opensAt + 20));
    const q = b2.quests.find((x) => x.source?.type === "habit")!;
    const out = await setQuestCompleted(user, q.id, true);
    expect(out.events.some((e) => e.kind === "gate_cleared")).toBe(true);
    expect(out.events.some((e) => e.kind === "xp" && e.amount === spec.xp)).toBe(true);

    const b3 = await getBoard(user);
    expect(b3.gate!.status).toBe("cleared");
  });

  it("depois de fechar, fica como fechado e não paga", async () => {
    const { user, spec } = findUser((g) => g.objective.kind === "stat" && !g.red);
    vi.setSystemTime(at(spec.opensAt + 1));
    await getBoard(user);
    vi.setSystemTime(at(spec.closesAt + 1));
    const b = await getBoard(user);
    expect(b.gate!.status).toBe("closed");
  });
});

describe("portão de feito", () => {
  it("a pessoa confirma o feito dentro da janela; fora dela, não", async () => {
    const { user, spec } = findUser((g) => g.objective.kind === "feat");
    vi.setSystemTime(at(spec.opensAt + 2));
    const b = await getBoard(user);
    const ev = await claimFeatGate(user, b.gate!.id, TZ);
    expect(ev.some((e) => e.kind === "gate_cleared")).toBe(true);
    expect(await claimFeatGate(user, b.gate!.id, TZ)).toEqual([]); // idempotente

    const other = findUser((g) => g.objective.kind === "feat" && g.name !== spec.name);
    fake.current = createFakePrisma();
    vi.setSystemTime(at(other.spec.opensAt + 2));
    const b2 = await getBoard(other.user);
    vi.setSystemTime(at(other.spec.closesAt + 5));
    await expect(claimFeatGate(other.user, b2.gate!.id, TZ)).rejects.toThrow("fechou");
  });
});
