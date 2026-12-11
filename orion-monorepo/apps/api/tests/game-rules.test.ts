import { describe, it, expect } from "vitest";
import {
  ACHIEVEMENTS,
  applyMultiplier,
  computeStreak,
  dayKey,
  inferStat,
  levelFromXp,
  nextRank,
  rankForLevel,
  shiftDay,
  statValue,
  streakMultiplier,
  taskXp,
  totalXpForLevel,
  xpToNext,
  type AchievementSnapshot,
} from "../src/game/rules.js";

describe("tempo", () => {
  it("dayKey respeita o fuso (23h em Brasília ainda é o mesmo dia)", () => {
    // 2026-03-10 02:00 UTC = 2026-03-09 23:00 em Brasília
    const d = new Date("2026-03-10T02:00:00Z");
    expect(dayKey(d, "America/Sao_Paulo")).toBe("2026-03-09");
    expect(dayKey(d, "UTC")).toBe("2026-03-10");
  });

  it("shiftDay atravessa mês e ano", () => {
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("níveis e ranks", () => {
  it("curva cresce e começa em 100", () => {
    expect(xpToNext(1)).toBe(100);
    expect(xpToNext(10)).toBeGreaterThan(xpToNext(9));
  });

  it("levelFromXp é inverso de totalXpForLevel", () => {
    for (const lvl of [1, 2, 5, 10, 35, 70, 100]) {
      const xp = totalXpForLevel(lvl);
      expect(levelFromXp(xp).level).toBe(lvl);
      expect(levelFromXp(xp).xpIntoLevel).toBe(0);
      if (lvl > 1) expect(levelFromXp(xp - 1).level).toBe(lvl - 1);
    }
  });

  it("XP negativo não quebra", () => {
    expect(levelFromXp(-50)).toMatchObject({ level: 1, xpIntoLevel: 0 });
  });

  it("ranks E→SSS nas fronteiras", () => {
    expect(rankForLevel(1)).toBe("E");
    expect(rankForLevel(9)).toBe("E");
    expect(rankForLevel(10)).toBe("D");
    expect(rankForLevel(34)).toBe("C");
    expect(rankForLevel(35)).toBe("B");
    expect(rankForLevel(50)).toBe("A");
    expect(rankForLevel(70)).toBe("S");
    expect(rankForLevel(85)).toBe("SS");
    expect(rankForLevel(100)).toBe("SSS");
    expect(rankForLevel(140)).toBe("SSS");
  });

  it("nextRank aponta o próximo degrau", () => {
    expect(nextRank(1)).toEqual({ rank: "D", level: 10 });
    expect(nextRank(99)).toEqual({ rank: "SSS", level: 100 });
    expect(nextRank(100)).toBeNull();
  });

  it("ritmo: rank D em ~1-3 semanas a 270 XP/dia", () => {
    const days = totalXpForLevel(10) / 270;
    expect(days).toBeGreaterThan(7);
    expect(days).toBeLessThan(21);
  });
});

describe("XP", () => {
  it("tarefa por prioridade e energia", () => {
    expect(taskXp(1, 2)).toBe(60);
    expect(taskXp(2, 2)).toBe(40);
    expect(taskXp(3, 1)).toBe(25);
    expect(taskXp(1, 3)).toBe(70);
  });

  it("multiplicador de streak limitado a 1.5x", () => {
    expect(streakMultiplier(0)).toBe(1);
    expect(streakMultiplier(4)).toBe(1.2);
    expect(streakMultiplier(10)).toBe(1.5);
    expect(streakMultiplier(365)).toBe(1.5);
    expect(applyMultiplier(20, 1.25)).toBe(25);
  });
});

describe("stats", () => {
  it("infere stat pelo texto", () => {
    expect(inferStat("Treino na academia")).toBe("forca");
    expect(inferStat("Ler 20 páginas")).toBe("intelecto");
    expect(inferStat("Beber 2L de água")).toBe("vitalidade");
    expect(inferStat("Ligar pra mãe")).toBe("carisma");
    expect(inferStat("Revisar relatório", "foco")).toBe("intelecto");
    expect(inferStat("xyz", "foco")).toBe("foco");
  });

  it("valor do stat começa em 10", () => {
    expect(statValue(0)).toBe(10);
    expect(statValue(149)).toBe(10);
    expect(statValue(150)).toBe(11);
  });
});

describe("streak", () => {
  const today = "2026-05-10";

  it("conta dias seguidos até hoje", () => {
    const s = computeStreak(["2026-05-08", "2026-05-09", "2026-05-10"], today);
    expect(s).toEqual({ current: 3, best: 3, activeToday: true });
  });

  it("ainda vale se o último dia foi ontem", () => {
    const s = computeStreak(["2026-05-08", "2026-05-09"], today);
    expect(s.current).toBe(2);
    expect(s.activeToday).toBe(false);
  });

  it("zera com um buraco e guarda o melhor", () => {
    const s = computeStreak(["2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04", "2026-05-07"], today);
    expect(s.current).toBe(0);
    expect(s.best).toBe(4);
  });
});

describe("conquistas", () => {
  const base: AchievementSnapshot = {
    level: 1, rank: "E", questsCompleted: 0, streak: 0, perfectDay: false,
    stats: { forca: 10, foco: 10, vontade: 10, intelecto: 10, vitalidade: 10, carisma: 10 },
  };
  const unlocked = (s: AchievementSnapshot) => ACHIEVEMENTS.filter((a) => a.check(s)).map((a) => a.slug);

  it("slugs únicos", () => {
    const slugs = ACHIEVEMENTS.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("nada no começo, primeira missão depois", () => {
    expect(unlocked(base)).toEqual([]);
    expect(unlocked({ ...base, questsCompleted: 1 })).toEqual(["primeira_missao"]);
  });

  it("rank C desbloqueia D e C", () => {
    const u = unlocked({ ...base, level: 20, rank: "C" });
    expect(u).toContain("rank_d");
    expect(u).toContain("rank_c");
    expect(u).not.toContain("rank_b");
  });
});

describe("NEXUS · camada de jogo 2", () => {
  const base = { forca: 10, foco: 10, vontade: 10, intelecto: 10, vitalidade: 10, carisma: 10 } as const;

  it("classe: novata(o) sem atributos e combinação dos dois maiores", async () => {
    const { hunterClass } = await import("../src/game/rules.js");
    expect(hunterClass({ ...base }).key).toBe("novice");
    const c = hunterClass({ ...base, foco: 30, intelecto: 22 });
    expect(c.name).toBe("Arcanista");
    expect(c.primary).toBe("foco");
    expect(c.tier).toBe(3);
  });

  it("skill tree desbloqueia por valor do atributo", async () => {
    const { skillTree } = await import("../src/game/rules.js");
    const forca = skillTree({ ...base, forca: 26 }).find((b) => b.stat === "forca")!;
    expect(forca.nodes.map((n) => n.unlocked)).toEqual([true, true, false, false]);
  });

  it("semana começa na segunda", async () => {
    const { weekStart } = await import("../src/game/rules.js");
    expect(weekStart("2026-12-10")).toBe("2026-12-07"); // quinta → segunda
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // domingo
  });

  it("chefe é estável na semana e dano dobra no ponto fraco", async () => {
    const { dungeonBoss, dungeonDamage } = await import("../src/game/rules.js");
    const a = dungeonBoss("2026-12-07", 10);
    expect(dungeonBoss("2026-12-07", 10).name).toBe(a.name);
    expect(a.hp).toBe(320 + 450);
    const dmg = dungeonDamage([
      { amount: 50, stat: a.weakness },
      { amount: 40, stat: a.weakness === "forca" ? "foco" : "forca" },
      { amount: -50, stat: a.weakness },
    ], a.weakness);
    expect(dmg).toBe(40);
  });

  it("código de amigo é legível e normaliza entrada", async () => {
    const { friendCodeFor, normalizeFriendCode } = await import("../src/game/rules.js");
    const c = friendCodeFor("user_123");
    expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(friendCodeFor("user_123")).toBe(c);
    expect(normalizeFriendCode(c.toLowerCase().replace("-", " "))).toBe(c);
  });
});
