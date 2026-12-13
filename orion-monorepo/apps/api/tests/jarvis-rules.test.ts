import { describe, it, expect } from "vitest";
import { GATE_CHANCE, minuteOfDay, rollGate } from "../src/game/gates.js";
import { awaken, type Completion } from "../src/game/awakening.js";
import { abilitiesFor, armyPower, buildSoldier, gradeFor, shadowName } from "../src/game/shadows.js";
import { bossFlavor, bossPhase, bossReward, duelWinner } from "../src/game/rivals.js";
import { focusXp, noSpendStreak, petState, replayTitle, seasonFor, seasonTier } from "../src/game/seasons.js";
import { RANKS, rankIndex } from "../src/game/rules.js";

/* Regras puras da rodada "jarvis": portões, despertar, sombras, chefes,
   duelos, temporada, pet, finanças, foco e replay. */

const TZ = "America/Sao_Paulo";

describe("portões surpresa", () => {
  it("é determinístico por usuário+dia e aparece em ~55% dos dias", () => {
    expect(rollGate("u1", "2026-12-12", "C", "foco")).toEqual(rollGate("u1", "2026-12-12", "C", "foco"));
    let open = 0;
    for (let i = 0; i < 400; i++) {
      const d = new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
      if (rollGate("u1", d, "C", null)) open++;
    }
    expect(open / 400).toBeGreaterThan(GATE_CHANCE - 0.1);
    expect(open / 400).toBeLessThan(GATE_CHANCE + 0.1);
  });

  it("janela entre 9h e 23h, rank perto do seu, vermelho paga o dobro", () => {
    let red = 0;
    for (let i = 0; i < 600; i++) {
      const g = rollGate(`u${i}`, "2026-12-12", "C", "vitalidade");
      if (!g) continue;
      expect(g.opensAt).toBeGreaterThanOrEqual(9 * 60);
      expect(g.closesAt).toBeGreaterThan(g.opensAt);
      expect(g.closesAt).toBeLessThanOrEqual(23 * 60);
      expect(Math.abs(rankIndex(g.rank) - rankIndex("C"))).toBeLessThanOrEqual(2);
      if (g.red) {
        red++;
        expect(g.closesAt - g.opensAt).toBeLessThanOrEqual(120);
      }
      if (g.objective.kind === "stat") expect(g.objective.count).toBeGreaterThanOrEqual(1);
      else expect(g.objective.text.length).toBeGreaterThan(5);
    }
    expect(red).toBeGreaterThan(0);
  });

  it("nunca passa do rank máximo", () => {
    for (let i = 0; i < 200; i++) {
      const g = rollGate(`x${i}`, "2026-05-05", "SSS", null);
      if (g) expect(RANKS.map((r) => r.rank)).toContain(g.rank);
    }
  });

  it("minuteOfDay respeita o fuso", () => {
    expect(minuteOfDay(new Date("2026-12-12T15:30:00Z"), TZ)).toBe(12 * 60 + 30);
  });
});

describe("despertar", () => {
  const at = (iso: string): Date => new Date(iso);
  const mk = (n: number, hourUtc: number, stat: Completion["stat"], source = "habit", startDay = 1): Completion[] =>
    Array.from({ length: n }, (_, i) => ({
      at: at(`2026-12-${String(startDay + (i % 10)).padStart(2, "0")}T${String(hourUtc).padStart(2, "0")}:15:00Z`),
      stat, source,
    }));

  it("fica adormecido com pouca atividade", () => {
    const a = awaken(mk(4, 12, "foco"), TZ, "2026-12-12");
    expect(a.awakened).toBe(false);
    expect(a.progress).toBeLessThan(1);
  });

  it("aurora + intelecto vira Sentinela da Biblioteca, com evidência", () => {
    // 09:15Z = 06:15 em Brasília
    const a = awaken(mk(20, 9, "intelecto"), TZ, "2026-12-12");
    expect(a.awakened).toBe(true);
    expect(a.name).toBe("Sentinela da Biblioteca");
    expect(a.traits[0]!.evidence).toContain("antes das 9h");
  });

  it("noite + força vira Vigília da Forja; missões avulsas dão estilo artífice", () => {
    // 01:15Z = 22:15 em Brasília
    const a = awaken(mk(20, 1, "forca", "task"), TZ, "2026-12-12");
    expect(a.name).toBe("Vigília da Forja");
    expect(a.traits.some((t) => t.label === "Estilo: artífice")).toBe(true);
  });
});

describe("exército de sombras", () => {
  it("patentes e bônus", () => {
    expect(gradeFor(6).grade).toBe("dormente");
    expect(gradeFor(7).grade).toBe("soldado");
    expect(gradeFor(21).bonus).toBeCloseTo(0.1);
    expect(gradeFor(250).grade).toBe("marechal");
  });

  it("nome estável e renomeável; habilidades liberam com a prática", () => {
    expect(shadowName("h1")).toBe(shadowName("h1"));
    const s = buildSoldier({ id: "h1", name: "Treino de força", streak: 4, shadowName: null }, 22);
    expect(s.stat).toBe("forca");
    expect(s.grade).toBe("cavaleiro");
    expect(s.nextAt).toBe(50);
    expect(s.abilities.filter((a) => a.unlocked)).toHaveLength(2);
    expect(buildSoldier({ id: "h1", name: "x", streak: 0, shadowName: "Brutus" }, 0).name).toBe("Brutus");
    expect(abilitiesFor("foco", 0).every((a) => !a.unlocked)).toBe(true);
    expect(armyPower([s])).toBe(34);
  });
});

describe("chefes e duelos", () => {
  it("recompensa, fases e sabor estáveis", () => {
    expect(bossReward(5)).toBe(280);
    expect(bossReward(30)).toBe(600);
    expect(bossPhase(0.1)).toBe(1);
    expect(bossPhase(0.5)).toBe(2);
    expect(bossPhase(0.8)).toBe(3);
    expect(bossFlavor("TCC")).toEqual(bossFlavor("TCC"));
  });

  it("duelo: maior placar vence, empate não tem vencedor", () => {
    expect(duelWinner({ id: "a", score: 300 }, { id: "b", score: 200 })).toBe("a");
    expect(duelWinner({ id: "a", score: 10 }, { id: "b", score: 10 })).toBeNull();
  });
});

describe("temporada, pet, finanças, foco, replay", () => {
  it("temporada é o trimestre", () => {
    expect(seasonFor("2026-12-12")).toMatchObject({ id: "2026-T4", name: "Coroa de Inverno", start: "2026-10-01", end: "2026-12-31" });
    expect(seasonFor("2026-02-01")).toMatchObject({ number: 1, start: "2026-01-01", end: "2026-03-31" });
    expect(seasonTier(0)).toBe(0);
    expect(seasonTier(999_999)).toBe(30);
  });

  it("pet cresce com dias ativos e sente falta", () => {
    expect(petState({ activeDays: 0, daysAway: 0, doneToday: 0, hour: 12 }).stage).toBe(0);
    expect(petState({ activeDays: 15, daysAway: 0, doneToday: 3, hour: 12 })).toMatchObject({ stage: 2, mood: "radiante" });
    expect(petState({ activeDays: 15, daysAway: 3, doneToday: 0, hour: 12 }).mood).toBe("saudoso");
    expect(petState({ activeDays: 15, daysAway: 0, doneToday: 0, hour: 23, name: "Tiço" }).line).toContain("Tiço");
  });

  it("dias sem gasto contam até ontem, só depois do 1º lançamento", () => {
    const spend = new Set(["2026-12-08"]);
    expect(noSpendStreak(spend, "2026-12-12", "2026-12-01")).toBe(3);
    expect(noSpendStreak(spend, "2026-12-12", "2026-12-10")).toBe(2);
    expect(noSpendStreak(spend, "2026-12-12", null)).toBe(0);
  });

  it("foco: mínimo de 10 min, teto de 90", () => {
    expect(focusXp(9)).toBe(0);
    expect(focusXp(25)).toBe(35);
    expect(focusXp(300)).toBe(126);
  });

  it("replay tem título de capítulo", () => {
    expect(replayTitle(null, 0, 31, 0, "2026-12").title).toBe("O Silêncio Antes");
    expect(replayTitle("intelecto", 26, 31, 4000, "2026-12").logline).toContain("26 dias");
  });
});
