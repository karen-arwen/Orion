import { describe, it, expect } from "vitest";
import { speakable } from "../src/routes/m/voice.routes.js";

describe("speakable", () => {
  it("limpa markdown, links e código pra leitura em voz alta", () => {
    const t = speakable("**Feito!** Veja [a lista](/m/listas/1) em https://x.com\n- leite\n- pão\n```js\nx()\n```");
    expect(t).toBe("Feito! Veja a lista em leite pão (código)");
  });
  it("corta textos longos", () => {
    expect(speakable("a ".repeat(2000)).length).toBeLessThanOrEqual(1500);
  });
});
