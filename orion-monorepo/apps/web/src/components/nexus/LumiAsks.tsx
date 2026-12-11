import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import type { DecisionItem } from "@orion/types";
import { api } from "../../lib/api.js";
import { NxSection } from "./GameExtras.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · "A Lumi precisa do seu ok"
   Ações importantes (enviar, apagar, gastar) que a Lumi preparou e
   esperam aprovação. O resto ela já fez sozinha.
═══════════════════════════════════════════════════════════════════ */

const PRIO: Record<DecisionItem["priority"], string> = { low: "Baixa", medium: "Média", high: "Alta", critical: "Urgente" };

export function LumiAsks(): JSX.Element | null {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["decisions", "pending"], queryFn: () => api.listDecisions("pending"), refetchInterval: 60_000 });
  const done = (): void => { void qc.invalidateQueries({ queryKey: ["decisions"] }); void qc.invalidateQueries({ queryKey: ["quest"] }); };
  const approve = useMutation({ mutationFn: (id: string) => api.approveDecision(id), onSuccess: done });
  const dismiss = useMutation({ mutationFn: (id: string) => api.dismissDecision(id), onSuccess: done });

  if (!data?.length) return null;
  const busy = approve.isPending || dismiss.isPending;

  return (
    <NxSection eyebrow={`${data.length} pedido${data.length > 1 ? "s" : ""}`} title="Lumi pede seu ok" id="pedidos">
      <div style={{ display: "grid", gap: 10 }}>
        <AnimatePresence initial={false}>
          {data.slice(0, 6).map((d) => (
            <motion.div key={d.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }}
              className="nx-card" style={{ padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                <strong style={{ fontSize: 15 }}>{d.title}</strong>
                <span className={d.priority === "high" || d.priority === "critical" ? "nx-chip nx-chip-gold" : "nx-chip"} style={{ flexShrink: 0 }}>{PRIO[d.priority]}</span>
              </div>
              <p className="nx-muted" style={{ fontSize: 13, lineHeight: 1.5, margin: "6px 0 4px" }}>{d.summary}</p>
              <p className="nx-serif" style={{ fontSize: 16, fontStyle: "italic", margin: "0 0 12px" }}>→ {d.proposedAction}</p>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="nx-btn nx-btn-gold" disabled={busy} onClick={() => approve.mutate(d.id)}><Check size={15} /> Pode fazer</button>
                <button type="button" className="nx-btn" disabled={busy} onClick={() => dismiss.mutate(d.id)}><X size={15} /> Agora não</button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </NxSection>
  );
}
