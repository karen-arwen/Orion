import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakePrisma } from "./helpers/fake-prisma.js";

/* ═══════════════════════════════════════════════════════════════════
   TESTES — loop do NEXUS (missões ⇄ hábitos/tarefas ⇄ XP)
═══════════════════════════════════════════════════════════════════ */

const fake = vi.hoisted(() => ({ current: null as null | ReturnType<typeof createFakePrisma> }));

vi.mock("../src/db/prisma.js", () => ({
  get prisma() { return fake.current!.prisma; },
}));
vi.mock("../src/config/env.js", () => ({ env: { ANTHROPIC_API_KEY: "test" } }));
// portões dependem da hora do dia: testados à parte (gates.test.ts)
vi.mock("../src/game/gates.js", async (orig) => ({
  ...(await orig<typeof import("../src/game/gates.js")>()),
  ensureGate: async () => ({ gate: null, events: [] }),
  checkGateProgress: async () => [],
}));

const { getBoard, onHabitToggled, onTaskStatusChanged, setQuestCompleted, computeProfile } =
  await import("../src/game/game.service.js");
const { dayKey } = await import("../src/game/rules.js");

const U = "user_1";

beforeEach(() => {
  fake.current = createFakePrisma();
});

function seedHabits(...names: string[]): string[] {
  return names.map((name, i) => {
    const id = `habit_${i}`;
    fake.current!.tables.habit!.push({ id, userId: U, name, archivedAt: null, streak: 0, bestStreak: 0, createdAt: new Date() });
    return id;
  });
}

function seedTask(title: string, extra: Record<string, unknown> = {}): string {
  const id = `task_${fake.current!.tables.task!.length}`;
  fake.current!.tables.task!.push({
    id, userId: U, title, status: "todo", parentId: null, priority: 1, energy: 2,
    isRecurring: false, scheduledFor: new Date(), dueAt: null, createdAt: new Date(), ...extra,
  });
  return id;
}

describe("geração das missões do dia", () => {
  it("cria uma missão por hábito, tarefas do dia e a do Sistema — e não duplica", async () => {
    seedHabits("Treino", "Ler 10 páginas");
    seedTask("Enviar proposta");
    seedTask("Tarefa do mês que vem", { scheduledFor: new Date(Date.now() + 30 * 864e5) });

    const b1 = await getBoard(U);
    expect(b1.quests.map((q) => q.title).sort()).toEqual(["Enviar proposta", "Ler 10 páginas", "Treinamento Diário", "Treino"]);
    expect(b1.quests.find((q) => q.title === "Treino")!.stat).toBe("forca");
    expect(b1.quests.find((q) => q.title === "Enviar proposta")!.xpReward).toBe(60);

    const b2 = await getBoard(U);
    expect(b2.quests).toHaveLength(4);
    expect(b1.profile).toMatchObject({ level: 1, rank: "E", totalXp: 0 });
  });
});

describe("hábito ⇄ missão", () => {
  it("marcar o hábito conclui a missão e dá XP; desmarcar estorna", async () => {
    const [h] = seedHabits("Meditar");
    await getBoard(U);

    const on = await onHabitToggled(U, h!, true);
    expect(on.xpGained).toBe(20 + 25); // missão + conquista "O Chamado"
    expect(on.events.some((e) => e.kind === "achievement")).toBe(true);
    expect(on.profile.stats.vitalidade).toBe(10);
    expect(on.profile.streak.activeToday).toBe(true);

    // repetir não dá XP de novo
    const again = await onHabitToggled(U, h!, true);
    expect(again.xpGained).toBe(0);

    const off = await onHabitToggled(U, h!, false);
    expect(off.xpGained).toBe(-20);
    expect(off.profile.totalXp).toBe(25); // conquista fica
  });

  it("concluir a missão pela tela marca o hábito de hoje", async () => {
    const [h] = seedHabits("Beber água");
    const board = await getBoard(U);
    const quest = board.quests.find((q) => q.source?.id === h)!;

    await setQuestCompleted(U, quest.id, true);
    const logs = fake.current!.tables.habitLog!;
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ habitId: h, date: dayKey(new Date()) });
  });
});

describe("tarefa ⇄ missão", () => {
  it("concluir pela tela marca a tarefa como done", async () => {
    const t = seedTask("Revisar contrato");
    const board = await getBoard(U);
    const quest = board.quests.find((q) => q.source?.id === t)!;

    const out = await setQuestCompleted(U, quest.id, true);
    expect(out.xpGained).toBeGreaterThanOrEqual(60);
    expect(fake.current!.tables.task!.find((x) => x.id === t)!.status).toBe("done");
  });

  it("tarefa fora do dia concluída vira missão avulsa", async () => {
    const t = seedTask("Algo sem data", { scheduledFor: null });
    await getBoard(U);
    const out = await onTaskStatusChanged(U, t, false, true);
    expect(out!.xpGained).toBe(60 + 25);
    const board = await getBoard(U);
    expect(board.quests.find((q) => q.source?.id === t)!.completed).toBe(true);
  });

  it("tarefa concluída por fora (ex.: chat) é sincronizada ao abrir o quadro", async () => {
    const t = seedTask("Responder e-mail");
    await getBoard(U);
    fake.current!.tables.task!.find((x) => x.id === t)!.status = "done";
    const board = await getBoard(U);
    expect(board.quests.find((q) => q.source?.id === t)!.completed).toBe(true);
    expect(board.events.some((e) => e.kind === "xp")).toBe(true);
  });
});

describe("missão do Sistema, multiplicador e level up", () => {
  it("3 missões no dia completam o Treinamento Diário", async () => {
    const ids = seedHabits("Treino", "Ler", "Ligar pra mãe");
    await getBoard(U);
    for (const id of ids) await onHabitToggled(U, id, true);

    const board = await getBoard(U);
    const sys = board.quests.find((q) => q.type === "system")!;
    expect(sys.completed).toBe(true);
    // 3×20 + 50 (sistema) + 25 (O Chamado) + 60 (Dia Impecável)
    expect(board.profile.totalXp).toBe(60 + 50 + 25 + 60);
    expect(board.profile.today).toMatchObject({ completed: 4, total: 4 });
  });

  it("streak de ontem aplica multiplicador", async () => {
    const [h] = seedHabits("Treino");
    // missão concluída ontem
    const yesterday = new Date(Date.now() - 864e5);
    fake.current!.tables.quest!.push({
      id: "q_old", userId: U, title: "x", description: "", category: "corpo", stat: "forca", xpReward: 20,
      steps: [], type: "daily", completed: true, completedAt: yesterday, createdAt: yesterday,
      day: dayKey(yesterday), sourceType: "habit", sourceId: "outro",
    });
    expect((await computeProfile(U)).multiplier).toBe(1.05);
    await getBoard(U);
    const out = await onHabitToggled(U, h!, true);
    expect(out.events.find((e) => e.kind === "xp")).toMatchObject({ amount: 21 });
    expect(out.events.some((e) => e.kind === "streak" && e.days === 2)).toBe(true);
  });

  it("emite level_up quando passa de nível", async () => {
    const t = seedTask("Grande entrega", { priority: 1, energy: 3 });
    fake.current!.tables.xPEvent!.push({ id: "seed", userId: U, amount: 90, source: "seed", createdAt: new Date(), stat: null, questId: null });
    await getBoard(U);
    const out = await onTaskStatusChanged(U, t, false, true);
    expect(out!.events).toContainEqual({ kind: "level_up", from: 1, to: 2 });
  });
});

describe("dungeon semanal", () => {
  it("dano da semana derrota o chefe uma única vez e dá recompensa", async () => {
    const ids = seedHabits("Treino", "Ler");
    const before = await getBoard(U);
    const boss = before.dungeon;
    expect(boss.defeated).toBe(false);
    expect(boss.hp).toBe(320 + 45); // nível 1
    // quase lá: dano prévio nesta semana
    fake.current!.tables.xPEvent!.push({
      id: "x_prev", userId: U, amount: boss.hp - 10, source: "quest:task", detail: "x", stat: null, questId: null, createdAt: new Date(),
    });
    const out = await onHabitToggled(U, ids[0]!, true);
    const ev = out.events.find((e) => e.kind === "boss_defeated");
    expect(ev).toMatchObject({ reward: boss.reward });

    const again = await onHabitToggled(U, ids[1]!, true);
    expect(again.events.some((e) => e.kind === "boss_defeated")).toBe(false);
    const after = await getBoard(U);
    expect(after.dungeon.defeated).toBe(true);
    expect(after.dungeon.hpLeft).toBe(0);
    expect(after.profile.achievements.find((a) => a.slug === "boss_1")?.unlockedAt).toBeTruthy();
  });
});
