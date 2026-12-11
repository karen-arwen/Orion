import { useEffect, useState } from "react";
import { BellRing, BellOff } from "lucide-react";
import { api } from "../../lib/api.js";
import { Lumi } from "./Lumi.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · "Lumi não abandona"
   Liga as notificações do navegador/celular para a Lumi chamar:
   missões da manhã, streak em risco, fim do dia e "você sumiu".
═══════════════════════════════════════════════════════════════════ */

type State = "loading" | "unsupported" | "denied" | "off" | "on";

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export function CompanionCard(): JSX.Element | null {
  const [state, setState] = useState<State>("loading");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState("unsupported");
        return;
      }
      if (Notification.permission === "denied") { setState("denied"); return; }
      const [sub, pref] = await Promise.all([currentSubscription(), api.quest.nudges().catch(() => ({ on: true }))]);
      setState(sub && pref.on ? "on" : "off");
    })();
  }, []);

  async function enable(): Promise<void> {
    setBusy(true); setErr(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const { publicKey } = await api.push.vapidKey();
      if (!publicKey) throw new Error("Notificações ainda não configuradas no servidor.");
      const sub = (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await api.push.subscribe(json);
      await api.quest.setNudges(true);
      setState("on");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não deu pra ativar agora.");
    } finally { setBusy(false); }
  }

  async function disable(): Promise<void> {
    setBusy(true); setErr(null);
    try {
      await api.quest.setNudges(false);
      setState("off");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não deu pra desligar agora.");
    } finally { setBusy(false); }
  }

  if (state === "loading") return null;

  const text: Record<Exclude<State, "loading">, string> = {
    on: "Eu te chamo de manhã com as missões, aviso se o streak estiver em risco e venho te buscar se você sumir. Nunca entre 22h e 8h.",
    off: "Deixa eu te chamar? Lembro das missões, protejo seu streak e te puxo de volta quando você some. No máximo 2 vezes por dia.",
    denied: "As notificações estão bloqueadas para o NEXUS. Libere nas configurações do navegador e volte aqui.",
    unsupported: "Este navegador não recebe notificações. No iPhone, adicione o NEXUS à Tela de Início e abra por lá.",
  };

  return (
    <section style={{ marginTop: 28 }}>
      <div className="nx-card nx-frame" style={{ padding: 18, display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 14, alignItems: "center" }}>
        <Lumi rank="C" size={64} mood={state === "on" ? "happy" : "idle"} />
        <div>
          <div className="nx-eyebrow">{state === "on" ? "Lumi de olho em você" : "Não te abandono"}</div>
          <p className="nx-muted" style={{ fontSize: 13, lineHeight: 1.5, margin: "4px 0 10px" }}>{text[state]}</p>
          {state === "off" && (
            <button type="button" className="nx-btn nx-btn-gold" disabled={busy} onClick={() => void enable()}>
              <BellRing size={15} /> {busy ? "Ativando…" : "Ativar lembretes"}
            </button>
          )}
          {state === "on" && (
            <button type="button" className="nx-btn" style={{ minHeight: 36, fontSize: 12 }} disabled={busy} onClick={() => void disable()}>
              <BellOff size={14} /> Pausar lembretes
            </button>
          )}
          {err && <p style={{ fontSize: 12, color: "#C8685C", margin: "8px 0 0" }}>{err}</p>}
        </div>
      </div>
    </section>
  );
}
