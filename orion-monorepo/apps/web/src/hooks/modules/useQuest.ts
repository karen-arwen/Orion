import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GameBoard } from "@orion/types";
import { api } from "../../lib/api.js";
import { useGameStore } from "../../stores/game.store.js";

export const QUEST_BOARD_KEY = ["quest", "board"] as const;

/** Quadro do dia: perfil + missões (o backend gera/sincroniza ao carregar). */
export function useQuestBoard() {
  const setProfile = useGameStore((s) => s.setProfile);
  const query = useQuery({
    queryKey: QUEST_BOARD_KEY,
    queryFn: () => api.quest.board(),
    staleTime: 15_000,
  });
  useEffect(() => {
    if (query.data) setProfile(query.data.profile);
  }, [query.data, setProfile]);
  return query;
}

/** Concluir/desfazer com atualização otimista — o toque responde na hora. */
export function useToggleQuest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      completed ? api.quest.complete(id) : api.quest.undo(id),
    onMutate: async ({ id, completed }) => {
      await qc.cancelQueries({ queryKey: QUEST_BOARD_KEY });
      const prev = qc.getQueryData<GameBoard>(QUEST_BOARD_KEY);
      if (prev) {
        qc.setQueryData<GameBoard>(QUEST_BOARD_KEY, {
          ...prev,
          quests: prev.quests.map((q) => (q.id === id ? { ...q, completed } : q)),
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(QUEST_BOARD_KEY, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: QUEST_BOARD_KEY });
      // o hábito/tarefa de origem também mudou
      void qc.invalidateQueries({ queryKey: ["habits"] });
      void qc.invalidateQueries({ queryKey: ["life"] });
    },
  });
}
