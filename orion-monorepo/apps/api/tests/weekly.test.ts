import { describe, it, expect } from "vitest";
import { summarizeWeek, baseRecapText, type WeekStats } from "../src/game/weekly.js";

const tz = "America/Sao_Paulo";
const days = ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
const at = (d: string, h = 15) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00-03:00`);

describe("summarizeWeek", () => {
  it("soma por dia no fuso do usuário e acha o atributo forte e o esquecido", () => {
    const s = summarizeWeek([
      { amount: 100, createdAt: at("2026-12-05"), stat: "foco" },
      { amount: 50, createdAt: at("2026-12-05", 23), stat: "forca" }, // 23h local = dia seguinte em UTC
      { amount: 30, createdAt: at("2026-12-11"), stat: "foco" },
      { amount: 999, createdAt: at("2026-11-20"), stat: "carisma" }, // fora da janela
    ], 120, days, tz);
    expect(s.daily).toEqual([150, 0, 0, 0, 0, 0, 30]);
    expect(s.xp).toBe(180);
    expect(s.activeDays).toBe(2);
    expect(s.topStat).toBe("foco");
    expect(s.weakStat).not.toBe("foco");
  });

  it("semana vazia não tem atributos", () => {
    const s = summarizeWeek([], 0, days, tz);
    expect(s).toMatchObject({ xp: 0, activeDays: 0, topStat: null, weakStat: null });
  });
});

describe("baseRecapText", () => {
  const base: WeekStats = { from: days[0]!, to: days[6]!, xp: 400, xpPrev: 300, quests: 5, activeDays: 3, daily: [], topStat: "foco", weakStat: "vitalidade", achievements: [], streak: 4, level: 7, rank: "D" };
  it("fala dos números e do que melhorar", () => {
    const t = baseRecapText(base, "Ana Souza");
    expect(t).toMatch(/^Ana, você fez 400 XP em 3 de 7 dias \(\+100/);
    expect(t).toContain("Foco");
    expect(t).toContain("Vitalidade");
    expect(t).toContain("streak de 4");
  });
  it("semana parada é acolhedora", () => {
    expect(baseRecapText({ ...base, xp: 0 })).toMatch(/parada/);
  });
});
