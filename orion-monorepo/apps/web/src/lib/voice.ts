import { api } from "./api.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Voz da Lumi (cliente)
   Fala: voz natural do servidor; se não houver, voz do navegador.
   Escuta: grava com MediaRecorder e transcreve no servidor (funciona no
   iPhone); se não houver, usa o reconhecimento do navegador.
═══════════════════════════════════════════════════════════════════ */

let statusP: Promise<{ tts: boolean; stt: boolean }> | null = null;

export function voiceStatus(): Promise<{ tts: boolean; stt: boolean }> {
  statusP ??= api.voice.status().catch(() => ({ tts: false, stt: false }));
  return statusP;
}

/** O servidor recusou (sem crédito, fora do ar): usa o navegador até recarregar. */
export function markVoiceOff(part: "tts" | "stt"): void {
  const prev = statusP ?? Promise.resolve({ tts: false, stt: false });
  statusP = prev.then((s) => ({ ...s, [part]: false }));
}

let current: HTMLAudioElement | null = null;
let seq = 0;

export function stopSpeaking(): void {
  seq++;
  current?.pause();
  current = null;
  window.speechSynthesis?.cancel();
}

function browserSpeak(text: string, lang: string): void {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const utt = new SpeechSynthesisUtterance(text.replace(/[`*_#>-]/g, " "));
  utt.lang = lang;
  utt.rate = 1.02; utt.pitch = 0.92;
  synth.speak(utt);
}

/** Fala o texto. Resolve quando o áudio termina (ou falha). */
export async function speak(text: string, lang = "pt-BR"): Promise<void> {
  stopSpeaking();
  const my = seq;
  const { tts } = await voiceStatus();
  if (tts) {
    try {
      const { audio, mime } = await api.voice.tts(text);
      if (my !== seq) return; // outra fala começou ou pediram pra parar
      const el = new Audio(`data:${mime};base64,${audio}`);
      current = el;
      await new Promise<void>((resolve) => {
        el.onended = () => resolve();
        el.onerror = () => resolve();
        el.play().catch(() => { browserSpeak(text, lang); resolve(); });
      });
      return;
    } catch {
      markVoiceOff("tts");
      if (my !== seq) return;
    }
  }
  browserSpeak(text, lang);
}

// ── Gravação ─────────────────────────────────────────────────────

export function canRecord(): boolean {
  return typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;
}

function pickMime(): string {
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return "";
}

export interface Recording { stop: () => Promise<Blob> }

/** Começa a gravar. Para sozinho depois de `maxMs`. */
export async function startRecording(maxMs = 60_000, onAutoStop?: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((resolve) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" }));
    };
  });
  rec.start();
  const timer = setTimeout(() => { if (rec.state === "recording") { rec.stop(); onAutoStop?.(); } }, maxMs);
  return {
    stop: () => {
      clearTimeout(timer);
      if (rec.state === "recording") rec.stop();
      return done;
    },
  };
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

export async function transcribe(b: Blob): Promise<string> {
  if (b.size < 1200) return ""; // toque acidental
  const { text } = await api.voice.stt(await blobToBase64(b), b.type);
  return text;
}
