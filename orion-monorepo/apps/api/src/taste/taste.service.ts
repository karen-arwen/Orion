import type { Integration } from "@prisma/client";
import {
  TASTE_LIMITS,
  TASTE_SOURCES,
  buildTasteThemes,
  tasteSummary,
  type TasteItemInput,
  type TasteKind,
  type TasteOverview,
  type TasteSource,
  type TasteSourceStatus,
} from "@orion/types";
import { prisma } from "../db/prisma.js";
import { getOAuthConfig } from "../integrations/oauth-registry.js";
import { ensureFreshAccessToken } from "../integrations/token-manager.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Perfil de gostos — serviço.

   Regras:
   - Nada é guardado sem opt-in da fonte (TasteConsent).
   - Importar/sincronizar SUBSTITUI os itens da fonte (sem acumular).
   - Desligar a fonte apaga consentimento + itens na hora.
═══════════════════════════════════════════════════════════════════ */

export class TasteError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const GOOGLE_PROVIDERS = ["gmail", "gcal", "gdrive"] as const;
const YT_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";

async function findSpotify(userId: string): Promise<Integration | null> {
  return prisma.integration.findFirst({ where: { userId, provider: "spotify", status: "connected" } });
}

async function findGoogleWithYouTube(userId: string): Promise<Integration | null> {
  const rows = await prisma.integration.findMany({
    where: { userId, provider: { in: [...GOOGLE_PROVIDERS] }, status: "connected" },
  });
  return rows.find((r) => r.scopes.includes(YT_SCOPE)) ?? null;
}

export async function getOverview(userId: string): Promise<TasteOverview> {
  const [consents, items, spotify, youtube] = await Promise.all([
    prisma.tasteConsent.findMany({ where: { userId } }),
    prisma.tasteItem.findMany({ where: { userId }, orderBy: { weight: "desc" } }),
    findSpotify(userId),
    findGoogleWithYouTube(userId),
  ]);

  const bySource: Partial<Record<TasteSource, TasteItemInput[]>> = {};
  for (const it of items) {
    const s = it.source as TasteSource;
    (bySource[s] ??= []).push({ kind: it.kind as TasteKind, label: it.label, weight: it.weight });
  }

  const sources: TasteSourceStatus[] = TASTE_SOURCES.map((source) => {
    const c = consents.find((x) => x.source === source);
    return {
      source,
      enabled: !!c,
      enabledAt: c?.enabledAt.toISOString() ?? null,
      lastSyncAt: c?.lastSyncAt?.toISOString() ?? null,
      itemCount: bySource[source]?.length ?? 0,
      canSync: source === "spotify" ? !!spotify : source === "youtube" ? !!youtube : false,
    };
  });

  const themes = buildTasteThemes(bySource);
  const top: Partial<Record<TasteSource, TasteItemInput[]>> = {};
  for (const [s, list] of Object.entries(bySource)) top[s as TasteSource] = list.slice(0, 24);
  const last = consents.map((c) => c.lastSyncAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);

  return {
    sources,
    profile: {
      themes,
      top,
      summary: tasteSummary(themes, top),
      updatedAt: last ? new Date(last).toISOString() : null,
    },
  };
}

/** Resumo curto para o contexto da Lumi ("" se não houver nada). */
export async function getTasteSummary(userId: string): Promise<string> {
  const count = await prisma.tasteItem.count({ where: { userId } });
  if (!count) return "";
  return (await getOverview(userId)).profile.summary;
}

export async function enableSource(userId: string, source: TasteSource): Promise<void> {
  await prisma.tasteConsent.upsert({
    where: { userId_source: { userId, source } },
    create: { userId, source },
    update: {},
  });
}

/** Desliga a fonte e apaga tudo dela. */
export async function deleteSource(userId: string, source: TasteSource): Promise<void> {
  await prisma.$transaction([
    prisma.tasteItem.deleteMany({ where: { userId, source } }),
    prisma.tasteConsent.deleteMany({ where: { userId, source } }),
  ]);
}

export async function deleteAll(userId: string): Promise<void> {
  await prisma.$transaction([
    prisma.tasteItem.deleteMany({ where: { userId } }),
    prisma.tasteConsent.deleteMany({ where: { userId } }),
  ]);
}

async function requireConsent(userId: string, source: TasteSource): Promise<void> {
  const c = await prisma.tasteConsent.findUnique({ where: { userId_source: { userId, source } } });
  if (!c) throw new TasteError(403, "TASTE_NOT_ENABLED", "Ative esta fonte antes de importar.");
}

/** Substitui os itens da fonte pelos novos (já agregados no aparelho). */
export async function replaceItems(userId: string, source: TasteSource, items: TasteItemInput[]): Promise<number> {
  await requireConsent(userId, source);
  const clean = items
    .filter((i) => i.label.trim() && Number.isFinite(i.weight) && i.weight > 0)
    .slice(0, TASTE_LIMITS.itemsPerSource)
    .map((i) => ({ userId, source, kind: i.kind, label: i.label.trim().slice(0, TASTE_LIMITS.labelMax), weight: i.weight }));
  await prisma.$transaction([
    prisma.tasteItem.deleteMany({ where: { userId, source } }),
    prisma.tasteItem.createMany({ data: clean }),
    prisma.tasteConsent.update({ where: { userId_source: { userId, source } }, data: { lastSyncAt: new Date() } }),
  ]);
  return clean.length;
}

// ─── Sincronização via OAuth ──────────────────────────────────────

async function getJson<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new TasteError(502, "TASTE_PROVIDER", `Provedor respondeu ${res.status}: ${body.slice(0, 160)}`);
  }
  return (await res.json()) as T;
}

async function spotifyToken(integ: Integration): Promise<string> {
  if (integ.expiresAt && integ.expiresAt.getTime() - Date.now() > 60_000) return integ.accessToken;
  const cfg = getOAuthConfig("spotify");
  if (!cfg?.refreshAccessToken || !integ.refreshToken) {
    throw new TasteError(409, "TASTE_RECONNECT", "Reconecte o Spotify em Integrações.");
  }
  const fresh = await cfg.refreshAccessToken(integ.refreshToken);
  await prisma.integration.update({
    where: { id: integ.id },
    data: {
      accessToken: fresh.accessToken,
      refreshToken: fresh.refreshToken ?? integ.refreshToken,
      expiresAt: fresh.expiresAt,
      lastUsedAt: new Date(),
    },
  });
  return fresh.accessToken;
}

interface SpotifyArtist { name: string; genres?: string[] }
interface SpotifyTrack { name: string; artists: { name: string }[] }

async function syncSpotify(userId: string): Promise<TasteItemInput[]> {
  const integ = await findSpotify(userId);
  if (!integ) throw new TasteError(409, "TASTE_NO_ACCOUNT", "Conecte o Spotify em Integrações ou importe o arquivo.");
  const token = await spotifyToken(integ);
  const base = "https://api.spotify.com/v1/me/top";
  const [artists, tracks] = await Promise.all([
    getJson<{ items: SpotifyArtist[] }>(`${base}/artists?limit=50&time_range=medium_term`, token),
    getJson<{ items: SpotifyTrack[] }>(`${base}/tracks?limit=40&time_range=medium_term`, token),
  ]);
  const genres = new Map<string, number>();
  const out: TasteItemInput[] = artists.items.map((a, i) => {
    for (const g of a.genres ?? []) genres.set(g, (genres.get(g) ?? 0) + (50 - i));
    return { kind: "artist", label: a.name, weight: 50 - i };
  });
  tracks.items.forEach((t, i) => out.push({ kind: "track", label: `${t.name} — ${t.artists[0]?.name ?? ""}`, weight: 40 - i }));
  [...genres.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)
    .forEach(([g, w]) => out.push({ kind: "genre", label: g, weight: w }));
  return out;
}

interface YtSub { snippet: { title: string } }
interface YtVideo { snippet: { channelTitle: string }; topicDetails?: { topicCategories?: string[] } }

async function syncYouTube(userId: string): Promise<TasteItemInput[]> {
  const integ = await findGoogleWithYouTube(userId);
  if (!integ) {
    throw new TasteError(409, "TASTE_NO_ACCOUNT", "Reconecte o Google em Integrações (permissão do YouTube) ou importe o Takeout.");
  }
  const token = await ensureFreshAccessToken(integ);
  const api = "https://www.googleapis.com/youtube/v3";
  const [subs, liked] = await Promise.all([
    getJson<{ items: YtSub[] }>(`${api}/subscriptions?mine=true&part=snippet&maxResults=50&order=relevance`, token),
    getJson<{ items: YtVideo[] }>(`${api}/videos?myRating=like&part=snippet,topicDetails&maxResults=50`, token),
  ]);
  const channels = new Map<string, number>();
  const topics = new Map<string, number>();
  for (const s of subs.items) channels.set(s.snippet.title, (channels.get(s.snippet.title) ?? 0) + 8);
  for (const v of liked.items) {
    channels.set(v.snippet.channelTitle, (channels.get(v.snippet.channelTitle) ?? 0) + 2);
    for (const url of v.topicDetails?.topicCategories ?? []) {
      // https://en.wikipedia.org/wiki/Video_game_culture → "Video game culture"
      const t = decodeURIComponent(url.split("/").pop() ?? "").replace(/_/g, " ");
      if (t) topics.set(t, (topics.get(t) ?? 0) + 3);
    }
  }
  const toItems = (m: Map<string, number>, kind: TasteKind): TasteItemInput[] =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, weight]) => ({ kind, label, weight }));
  return [...toItems(channels, "channel").slice(0, 80), ...toItems(topics, "topic").slice(0, 40)];
}

export async function syncSource(userId: string, source: TasteSource): Promise<number> {
  await requireConsent(userId, source);
  if (source === "spotify") return replaceItems(userId, source, await syncSpotify(userId));
  if (source === "youtube") return replaceItems(userId, source, await syncYouTube(userId));
  throw new TasteError(400, "TASTE_FILE_ONLY", "Esta fonte só aceita o arquivo de exportação.");
}
