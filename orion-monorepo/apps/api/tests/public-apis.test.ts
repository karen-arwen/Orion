import { describe, it, expect } from "vitest";
import { cleanCep, formatForecast, formatHolidays, formatQuotes, normalizeQuotes, upcomingHolidays, weatherLabel, weatherTip } from "../src/integrations/public-apis.js";

describe("clima", () => {
  it("traduz códigos WMO", () => {
    expect(weatherLabel(0)).toBe("céu limpo");
    expect(weatherLabel(63)).toBe("chuva");
    expect(weatherLabel(95)).toBe("tempestade");
  });
  it("dá dicas práticas", () => {
    expect(weatherTip({ date: "2026-12-11", code: 61, max: 24, min: 18, rainChance: 80 })).toBe("leva guarda-chuva");
    expect(weatherTip({ date: "2026-12-11", code: 0, max: 33, min: 12, rainChance: 0 })).toBe("leva um casaco, água e protetor solar");
  });
  it("formata a previsão com hoje e amanhã", () => {
    const t = formatForecast({ place: "Florianópolis, Santa Catarina", now: { temp: 26.4, feels: 28.1, code: 2, wind: 12 },
      days: [{ date: "2026-12-11", code: 2, max: 29, min: 21, rainChance: 10 }, { date: "2026-12-12", code: 80, max: 25, min: 20, rainChance: 70 }] });
    expect(t).toContain("agora 26°C (sensação 28°C), poucas nuvens");
    expect(t).toContain("Hoje: 21–29°C");
    expect(t).toContain("Amanhã: 20–25°C, pancadas de chuva, chuva 70% — leva guarda-chuva");
  });
});

describe("cotações", () => {
  it("normaliza apelidos e ignora real/inválidos", () => {
    expect(normalizeQuotes(["dólar", "BTC", "euro", "usd", "brl", "xx1"])).toEqual(["USD", "BTC", "EUR"]);
  });
  it("formata em reais com variação", () => {
    expect(formatQuotes([{ code: "USD", codein: "BRL", name: "", bid: "5.4321", pctChange: "-0.35" }])).toMatch(/^USD: R\$\s?5,4321 \(▼ -0,35% hoje\)$/);
  });
});

describe("feriados", () => {
  const list = [
    { date: "2026-12-25", name: "Natal", type: "national" },
    { date: "2026-11-15", name: "Proclamação da República", type: "national" },
    { date: "2027-01-01", name: "Confraternização mundial", type: "national" },
  ];
  it("filtra os próximos em ordem e avisa ponte", () => {
    const up = upcomingHolidays(list, "2026-12-11");
    expect(up.map((h) => h.name)).toEqual(["Natal", "Confraternização mundial"]);
    const t = formatHolidays(up, "2026-12-11");
    expect(t).toContain("25/12 (sex) Natal — em 14 dias");
    expect(t).toContain("01/01 (sex) Confraternização mundial — em 21 dias");
  });
});

describe("cep", () => {
  it("limpa e valida", () => {
    expect(cleanCep("01310-100")).toBe("01310100");
    expect(cleanCep("123")).toBeNull();
  });
});
