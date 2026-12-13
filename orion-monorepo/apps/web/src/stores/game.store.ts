import { create } from "zustand";
import type { GameEvent, GameOutcome, GameProfile, StatKey } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · estado do jogo no cliente.

   Qualquer resposta da API que traga `game` (GameOutcome) passa por
   `ingest` (ver lib/api.ts). Daqui saem:
     - a fila da janela "[ Sistema ]" (level up, rank up, conquistas, streak)
     - os toasts de XP
     - `version`, que o GameSync usa para recarregar o quadro de missões
═══════════════════════════════════════════════════════════════════ */

export type SystemEvent = Exclude<GameEvent, { kind: "xp" }>;

export interface XpToast {
  id: number;
  amount: number;
  stat: StatKey | null;
  reason: string;
}

interface GameStore {
  profile: GameProfile | null;
  queue: SystemEvent[];
  toasts: XpToast[];
  version: number;
  ingest: (outcome: GameOutcome) => void;
  setProfile: (p: GameProfile) => void;
  nextSystem: () => void;
  dismissToast: (id: number) => void;
}

let toastSeq = 0;

/** Ordem de exibição: rank > level > chefe > raid > conquista > streak. */
const PRIORITY: Record<SystemEvent["kind"], number> = {
  awakening: 0, rank_up: 1, level_up: 2, gate_cleared: 3, life_boss_defeated: 4, boss_defeated: 5, raid_cleared: 6,
  duel_result: 7, shadow_risen: 8, gate_open: 9, achievement: 10, streak: 11,
};

export const useGameStore = create<GameStore>((set) => ({
  profile: null,
  queue: [],
  toasts: [],
  version: 0,

  ingest: (outcome) =>
    set((s) => {
      const system = outcome.events
        .filter((e): e is SystemEvent => e.kind !== "xp")
        .sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
      const toasts = outcome.events
        .filter((e): e is Extract<GameEvent, { kind: "xp" }> => e.kind === "xp" && e.amount !== 0)
        .map((e) => ({ id: ++toastSeq, amount: e.amount, stat: e.stat, reason: e.reason }));
      return {
        profile: outcome.profile,
        queue: [...s.queue, ...system],
        toasts: [...s.toasts, ...toasts].slice(-4),
        version: s.version + 1,
      };
    }),

  setProfile: (p) => set({ profile: p }),
  nextSystem: () => set((s) => ({ queue: s.queue.slice(1) })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
