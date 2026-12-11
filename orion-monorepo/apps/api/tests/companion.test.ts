import { describe, expect, it } from "vitest";
import { planNudge, type NudgeKind } from "../src/game/companion.js";

const base = { hour: 10, completedToday: 0, totalToday: 4, streak: 0, daysAway: 0, sent: new Set<NudgeKind>() };

describe("planNudge", () => {
  it("silêncio entre 22h e 8h", () => {
    expect(planNudge({ ...base, hour: 23, daysAway: 5 })).toBeNull();
    expect(planNudge({ ...base, hour: 7 })).toBeNull();
  });
  it("manhã: missões liberadas se nada foi feito", () => {
    expect(planNudge(base)?.kind).toBe("morning");
    expect(planNudge({ ...base, completedToday: 1 })).toBeNull();
    expect(planNudge({ ...base, sent: new Set<NudgeKind>(["morning"]) })).toBeNull();
  });
  it("noite: streak em risco tem prioridade sobre 'quase lá'", () => {
    expect(planNudge({ ...base, hour: 20, streak: 5 })?.kind).toBe("streak_risk");
    expect(planNudge({ ...base, hour: 20, completedToday: 2 })?.kind).toBe("evening");
    expect(planNudge({ ...base, hour: 20, completedToday: 4 })).toBeNull();
  });
  it("sumiu há 2+ dias: chama de volta, uma vez", () => {
    const n = planNudge({ ...base, hour: 15, daysAway: 3 });
    expect(n?.kind).toBe("comeback");
    expect(planNudge({ ...base, hour: 15, daysAway: 3, sent: new Set<NudgeKind>(["comeback"]) })?.kind).not.toBe("comeback");
  });
});
