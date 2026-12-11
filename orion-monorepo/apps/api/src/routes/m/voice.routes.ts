import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { redis } from "../../db/redis.js";
import { ApiError } from "../../middleware/error.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Voz da Lumi
   - POST /tts  texto → áudio (mp3 em base64) com voz natural
   - POST /stt  áudio (base64) → texto, funciona até no iPhone
   Sem OPENAI_API_KEY o /status diz que não tem, e o app usa a voz do
   navegador. Limite diário por usuário pra não estourar custo.
═══════════════════════════════════════════════════════════════════ */

export const voiceRouter = Router();

const DAILY_LIMIT = 300;
const VOICE = "shimmer";
const TTS_STYLE = "Fale em português do Brasil, com voz calorosa, próxima e animada, como uma amiga que torce por você. Ritmo natural, sem soar robótica.";

function requireUser(req: Request): string {
  if (!req.user) throw new ApiError(401, "UNAUTHENTICATED", "Sessão necessária.");
  return req.user.id;
}

async function underLimit(userId: string): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const k = `lumi:voice:${userId}:${day}`;
  const n = await redis.incr(k).catch(() => 0);
  if (n === 1) await redis.expire(k, 86_400).catch(() => {});
  return n <= DAILY_LIMIT;
}

const QUOTA_KEY = "lumi:voice:quota-off";

/** Sem crédito na OpenAI: desliga a voz natural por 1h (o app usa a do navegador). */
async function failed(kind: string, r: globalThis.Response): Promise<never> {
  const body = (await r.text()).slice(0, 300);
  console.warn(`[voice] ${kind} falhou:`, r.status, body);
  if (r.status === 429 || r.status === 401) {
    await redis.set(QUOTA_KEY, String(r.status), "EX", 3600).catch(() => {});
    throw new ApiError(503, "VOICE_OFF", "Voz natural indisponível agora.");
  }
  throw new ApiError(502, "VOICE_FAIL", kind === "tts" ? "A voz falhou agora." : "Não consegui entender o áudio agora.");
}

async function voiceOn(): Promise<boolean> {
  if (!env.OPENAI_API_KEY) return false;
  return !(await redis.exists(QUOTA_KEY).catch(() => 0));
}

/** Tira markdown, links e emojis repetidos pra leitura em voz alta. */
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " (código) ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#>`~|]/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1500);
}

voiceRouter.get("/status", async (_req: Request, res: Response) => {
  const on = await voiceOn();
  res.json({ ok: true, data: { tts: on, stt: on } });
});

voiceRouter.post("/tts", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    if (!(await voiceOn())) throw new ApiError(503, "VOICE_OFF", "Voz natural indisponível agora.");
    const { text } = z.object({ text: z.string().min(1).max(8000) }).parse(req.body);
    const input = speakable(text);
    if (!input) throw new ApiError(400, "EMPTY", "Nada pra falar.");
    if (!(await underLimit(userId))) throw new ApiError(429, "VOICE_LIMIT", "Limite de voz de hoje atingido.");

    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: VOICE, input, instructions: TTS_STYLE, response_format: "mp3" }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) await failed("tts", r);
    const audio = Buffer.from(await r.arrayBuffer()).toString("base64");
    res.json({ ok: true, data: { audio, mime: "audio/mpeg" } });
  } catch (err) { next(err); }
});

const EXT: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-m4a": "m4a", "audio/aac": "aac" };

voiceRouter.post("/stt", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = requireUser(req);
    if (!(await voiceOn())) throw new ApiError(503, "VOICE_OFF", "Transcrição indisponível agora.");
    const { audio, mime } = z.object({ audio: z.string().min(10).max(9_000_000), mime: z.string().max(80) }).parse(req.body);
    if (!(await underLimit(userId))) throw new ApiError(429, "VOICE_LIMIT", "Limite de voz de hoje atingido.");

    const base = mime.split(";")[0]!.trim().toLowerCase();
    const ext = EXT[base] ?? "webm";
    const form = new FormData();
    form.append("file", new Blob([Buffer.from(audio, "base64")], { type: base || "audio/webm" }), `voz.${ext}`);
    form.append("model", "gpt-4o-mini-transcribe");
    form.append("language", "pt");

    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(45_000),
    });
    if (!r.ok) await failed("stt", r);
    const data = (await r.json()) as { text?: string };
    res.json({ ok: true, data: { text: (data.text ?? "").trim() } });
  } catch (err) { next(err); }
});
