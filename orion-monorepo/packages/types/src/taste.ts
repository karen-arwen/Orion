/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Perfil de gostos (YouTube, Spotify, Google, Instagram)

   Privacidade primeiro: os arquivos de exportação ("Baixar seus dados")
   são lidos NO APARELHO por `parseTasteFiles`. Só o resumo agregado
   (top artistas, canais, perfis e temas) vai para o servidor, e cada
   fonte é opt-in e apagável a qualquer momento.

   Tudo aqui é puro (sem I/O) para rodar no navegador e nos testes.
═══════════════════════════════════════════════════════════════════ */

export type TasteSource = "youtube" | "spotify" | "google" | "instagram";
export const TASTE_SOURCES: TasteSource[] = ["youtube", "spotify", "google", "instagram"];

export type TasteKind = "artist" | "track" | "genre" | "channel" | "account" | "topic";
export const TASTE_KINDS: TasteKind[] = ["artist", "track", "genre", "channel", "account", "topic"];

export interface TasteItemInput {
  kind: TasteKind;
  label: string;
  weight: number;
}

export interface TasteSourceStatus {
  source: TasteSource;
  enabled: boolean;
  enabledAt: string | null;
  lastSyncAt: string | null;
  itemCount: number;
  /** Há conta conectada via OAuth capaz de sincronizar sem arquivo. */
  canSync: boolean;
}

export interface TasteTheme {
  id: string;
  label: string;
  /** 0–100, relativo ao tema mais forte. */
  score: number;
  sources: TasteSource[];
}

export interface TasteProfile {
  themes: TasteTheme[];
  top: Partial<Record<TasteSource, TasteItemInput[]>>;
  /** Frase curta usada pela Lumi como contexto. Vazia se não houver dados. */
  summary: string;
  updatedAt: string | null;
}

export interface TasteOverview {
  sources: TasteSourceStatus[];
  profile: TasteProfile;
}

export interface TasteFile {
  name: string;
  text: string;
}

export interface TasteParseResult {
  items: TasteItemInput[];
  /** Arquivos reconhecidos (para feedback na UI). */
  recognized: string[];
  ignored: string[];
}

/** Limites aplicados no cliente e validados no servidor. */
export const TASTE_LIMITS = { itemsPerSource: 200, labelMax: 120 } as const;

// ─── Utilidades ───────────────────────────────────────────────────

/** Exports do Instagram vêm com UTF-8 lido como latin1 ("SÃ£o"). */
export function fixMojibake(s: string): string {
  if (!/[ÃÂâð]/.test(s)) return s;
  try {
    const bytes = Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 0xff));
    const out = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return out;
  } catch {
    return s;
  }
}

function clean(label: string): string {
  return fixMojibake(String(label)).replace(/\s+/g, " ").trim().slice(0, TASTE_LIMITS.labelMax);
}

class Tally {
  private m = new Map<string, { label: string; weight: number }>();
  add(label: string | undefined | null, w = 1): void {
    if (!label) return;
    const l = clean(label);
    if (!l) return;
    const key = l.toLowerCase();
    const cur = this.m.get(key);
    if (cur) cur.weight += w;
    else this.m.set(key, { label: l, weight: w });
  }
  top(kind: TasteKind, n: number): TasteItemInput[] {
    return [...this.m.values()]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, n)
      .map((v) => ({ kind, label: v.label, weight: Math.round(v.weight * 100) / 100 }));
  }
}

const STOPWORDS = new Set(
  (
    "a o e as os um uma uns umas de do da dos das em no na nos nas por pra para com sem que qual quais " +
    "como quando onde porque se mais menos muito pouco ja já não nao sim eu tu ele ela nos vos eles elas " +
    "meu minha seu sua isso isto esse essa este esta aquele aquela ao aos à às ou mas vs x " +
    "the of and to in on for with at by from is are was be it this that an or as how what why when " +
    "who you your my me we our video videos official oficial ft feat part parte ep episode episodio " +
    "full new novo nova live ao vivo hd 4k shorts short react reação reacao trailer clip lyrics letra " +
    "watched assistiu searched pesquisou visited visitou youtube google instagram spotify"
  ).split(/\s+/),
);

/** Palavras relevantes de um texto (sem acento para comparar, com acento para mostrar). */
export function keywords(text: string): string[] {
  return fixMojibake(text)
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOPWORDS.has(w));
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function asArray(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : [];
}

function baseName(name: string): string {
  return name.split(/[\\/]/).pop()!.toLowerCase();
}

/** CSV simples (com aspas) — suficiente para subscriptions.csv do Takeout. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells: string[] = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ",") { cells.push(cur); cur = ""; }
      else cur += c;
    }
    cells.push(cur);
    rows.push(cells);
  }
  return rows;
}

const TITLE_PREFIX = /^(watched|assistiu a|assistiu|viewed|searched for|pesquisou por|pesquisou|visited|visitou)\s+/i;

// ─── Parsers por fonte ────────────────────────────────────────────

function parseSpotify(files: TasteFile[], r: TasteParseResult): TasteItemInput[] {
  const artists = new Tally();
  const tracks = new Tally();
  for (const f of files) {
    const n = baseName(f.name);
    const data = safeJson(f.text);
    if (/streaminghistory|streaming_history/.test(n) && Array.isArray(data)) {
      for (const e of asArray(data)) {
        const artist = (e.artistName ?? e.master_metadata_album_artist_name) as string | undefined;
        const track = (e.trackName ?? e.master_metadata_track_name) as string | undefined;
        const ms = Number(e.msPlayed ?? e.ms_played ?? 0);
        if (!artist || ms < 30_000) continue; // ignora pulos
        const min = ms / 60_000;
        artists.add(artist, min);
        if (track) tracks.add(`${track} — ${artist}`, min);
      }
      r.recognized.push(f.name);
    } else if (/yourlibrary/.test(n) && data && typeof data === "object") {
      const lib = data as { tracks?: unknown; artists?: unknown };
      for (const t of asArray(lib.tracks)) {
        artists.add(t.artist as string, 3);
        if (t.track) tracks.add(`${t.track} — ${t.artist}`, 3);
      }
      for (const a of asArray(lib.artists)) artists.add(a.name as string, 10);
      r.recognized.push(f.name);
    } else r.ignored.push(f.name);
  }
  return [...artists.top("artist", 60), ...tracks.top("track", 40)];
}

function parseYouTube(files: TasteFile[], r: TasteParseResult): TasteItemInput[] {
  const channels = new Tally();
  const topics = new Tally();
  for (const f of files) {
    const n = baseName(f.name);
    if (n.endsWith(".csv") && /subscri|inscri/.test(n)) {
      const rows = parseCsv(f.text);
      for (const row of rows.slice(1)) channels.add(row[2] ?? row[row.length - 1], 8);
      r.recognized.push(f.name);
      continue;
    }
    const data = safeJson(f.text);
    if (n.endsWith(".json") && Array.isArray(data)) {
      let hits = 0;
      for (const e of asArray(data)) {
        if (Array.isArray(e.details)) continue; // anúncios ("From Google Ads")
        const header = String(e.header ?? "");
        if (header && !/youtube/i.test(header)) continue;
        const title = String(e.title ?? "").replace(TITLE_PREFIX, "");
        const sub = asArray(e.subtitles)[0];
        if (sub?.name) channels.add(sub.name as string, 1);
        for (const k of keywords(title)) topics.add(k, 1);
        hits++;
      }
      (hits ? r.recognized : r.ignored).push(f.name);
    } else r.ignored.push(f.name);
  }
  return [...channels.top("channel", 80), ...topics.top("topic", 60)];
}

function parseGoogle(files: TasteFile[], r: TasteParseResult): TasteItemInput[] {
  const topics = new Tally();
  for (const f of files) {
    const data = safeJson(f.text);
    if (!Array.isArray(data)) { r.ignored.push(f.name); continue; }
    let hits = 0;
    for (const e of asArray(data)) {
      const title = String(e.title ?? "");
      // Só buscas: guardar palavras-chave, nunca a busca inteira nem links visitados.
      if (!/^(searched for|pesquisou)/i.test(title)) continue;
      for (const k of keywords(title.replace(TITLE_PREFIX, ""))) topics.add(k, 1);
      hits++;
    }
    (hits ? r.recognized : r.ignored).push(f.name);
  }
  return topics.top("topic", 120);
}

function igEntries(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return asArray(data);
  if (data && typeof data === "object") {
    for (const v of Object.values(data as Record<string, unknown>)) if (Array.isArray(v)) return asArray(v);
  }
  return [];
}

function igUser(e: Record<string, unknown>): string | undefined {
  const sld = asArray(e.string_list_data)[0];
  const t = (e.title as string) || (sld?.value as string) || undefined;
  if (t) return t;
  const href = sld?.href as string | undefined;
  return href?.split("/").filter(Boolean).pop();
}

function parseInstagram(files: TasteFile[], r: TasteParseResult): TasteItemInput[] {
  const accounts = new Tally();
  const topics = new Tally();
  for (const f of files) {
    const n = baseName(f.name);
    const data = safeJson(f.text);
    if (data == null) { r.ignored.push(f.name); continue; }
    const entries = igEntries(data);
    if (/following/.test(n)) for (const e of entries) accounts.add(igUser(e), 2);
    else if (/liked_posts|liked/.test(n)) for (const e of entries) accounts.add(igUser(e), 1);
    else if (/saved/.test(n)) for (const e of entries) accounts.add(igUser(e), 3);
    else if (/topics/.test(n)) {
      for (const e of entries) {
        const m = e.string_map_data as Record<string, { value?: string }> | undefined;
        const name = m ? (m.Name?.value ?? m.Nome?.value ?? Object.values(m)[0]?.value) : (e.title as string);
        topics.add(name, 5);
      }
    } else { r.ignored.push(f.name); continue; }
    r.recognized.push(f.name);
  }
  return [...accounts.top("account", 80), ...topics.top("topic", 60)];
}

/** Lê os arquivos de exportação de uma fonte e devolve só o resumo agregado. */
export function parseTasteFiles(source: TasteSource, files: TasteFile[]): TasteParseResult {
  const r: TasteParseResult = { items: [], recognized: [], ignored: [] };
  const fn = { spotify: parseSpotify, youtube: parseYouTube, google: parseGoogle, instagram: parseInstagram }[source];
  r.items = fn(files, r).slice(0, TASTE_LIMITS.itemsPerSource);
  return r;
}

// ─── Temas (cruzando as fontes) ───────────────────────────────────

export const TASTE_THEMES: { id: string; label: string; words: string[] }[] = [
  { id: "musica", label: "Música", words: ["music", "musica", "música", "song", "cover", "album", "álbum", "show", "pop", "rock", "rap", "trap", "funk", "sertanejo", "mpb", "jazz", "kpop", "indie", "piano", "guitar", "violão", "violao", "dj", "playlist"] },
  { id: "games", label: "Games", words: ["game", "games", "gaming", "gameplay", "jogo", "jogos", "minecraft", "fortnite", "valorant", "league", "lol", "roblox", "zelda", "pokemon", "nintendo", "playstation", "xbox", "steam", "speedrun", "rpg", "gamer", "twitch", "video_game_culture", "esports"] },
  { id: "tech", label: "Tecnologia e código", words: ["tech", "tecnologia", "programação", "programacao", "programming", "code", "coding", "javascript", "typescript", "python", "react", "linux", "dev", "developer", "software", "ia", "ai", "chatgpt", "claude", "computador", "iphone", "android", "setup", "review", "technology"] },
  { id: "ciencia", label: "Ciência", words: ["ciência", "ciencia", "science", "física", "fisica", "química", "quimica", "biologia", "astronomia", "espaço", "espaco", "nasa", "universo", "matemática", "matematica", "math"] },
  { id: "culinaria", label: "Culinária", words: ["receita", "receitas", "recipe", "cozinha", "cooking", "food", "comida", "chef", "bolo", "doce", "vegano", "vegan", "café", "cafe", "restaurante", "food_drink"] },
  { id: "fitness", label: "Treino e saúde", words: ["treino", "workout", "academia", "gym", "fitness", "corrida", "running", "yoga", "pilates", "musculação", "musculacao", "dieta", "nutrição", "nutricao", "saúde", "saude", "health", "physical_fitness"] },
  { id: "moda", label: "Moda e beleza", words: ["moda", "fashion", "look", "outfit", "maquiagem", "makeup", "beleza", "beauty", "skincare", "cabelo", "unha", "estilo", "style"] },
  { id: "viagem", label: "Viagem", words: ["viagem", "viagens", "travel", "trip", "turismo", "praia", "hotel", "voo", "passagem", "mochilão", "mochilao", "roteiro", "tourism"] },
  { id: "financas", label: "Finanças", words: ["finanças", "financas", "investimento", "investimentos", "dinheiro", "money", "bolsa", "ações", "acoes", "cripto", "bitcoin", "economia", "renda", "finance"] },
  { id: "humor", label: "Humor", words: ["humor", "comédia", "comedia", "comedy", "meme", "memes", "standup", "piada", "engraçado", "engracado", "funny", "porta"] },
  { id: "cinema", label: "Filmes e séries", words: ["filme", "filmes", "movie", "movies", "série", "serie", "séries", "series", "netflix", "cinema", "marvel", "trailer", "hbo", "film", "television_program"] },
  { id: "anime", label: "Anime e mangá", words: ["anime", "animes", "mangá", "manga", "otaku", "naruto", "jujutsu", "ghibli", "cosplay"] },
  { id: "livros", label: "Livros", words: ["livro", "livros", "book", "books", "leitura", "reading", "booktok", "literatura", "romance", "autor"] },
  { id: "arte", label: "Arte e design", words: ["arte", "art", "desenho", "drawing", "design", "ilustração", "ilustracao", "pintura", "fotografia", "photography", "figma", "arquitetura", "craft"] },
  { id: "esporte", label: "Esportes", words: ["futebol", "football", "soccer", "nba", "basquete", "vôlei", "volei", "f1", "fórmula", "formula", "ufc", "tênis", "tenis", "copa", "flamengo", "corinthians", "palmeiras", "sport", "sports"] },
  { id: "carreira", label: "Carreira e negócios", words: ["carreira", "career", "negócios", "negocios", "business", "empreendedorismo", "startup", "marketing", "vendas", "linkedin", "produtividade", "productivity", "entrevista", "liderança"] },
  { id: "estudos", label: "Estudos", words: ["estudo", "estudos", "study", "enem", "vestibular", "faculdade", "aula", "curso", "inglês", "ingles", "english", "idioma", "language", "concurso"] },
  { id: "natureza", label: "Natureza e pets", words: ["natureza", "nature", "animal", "animais", "pet", "pets", "cachorro", "dog", "gato", "cat", "plantas", "jardim", "animals"] },
  { id: "bemestar", label: "Bem-estar", words: ["meditação", "meditacao", "meditation", "ansiedade", "terapia", "psicologia", "mindfulness", "autoconhecimento", "sono", "sleep", "espiritualidade"] },
];

const WORD_TO_THEME = new Map<string, string>();
for (const t of TASTE_THEMES) for (const w of t.words) WORD_TO_THEME.set(w, t.id);

function themesFor(item: TasteItemInput): string[] {
  if (item.kind === "artist" || item.kind === "track" || item.kind === "genre") return ["musica"];
  const found = new Set<string>();
  for (const w of keywords(item.label.replace(/[_-]/g, " ")).concat(item.label.toLowerCase().replace(/\s+/g, "_"))) {
    const t = WORD_TO_THEME.get(w);
    if (t) found.add(t);
  }
  return [...found];
}

/**
 * Cruza as fontes: cada fonte pesa igual (pesos normalizados por fonte),
 * pra que 10 mil minutos de Spotify não apaguem o resto.
 */
export function buildTasteThemes(bySource: Partial<Record<TasteSource, TasteItemInput[]>>): TasteTheme[] {
  const score = new Map<string, number>();
  const srcs = new Map<string, Set<TasteSource>>();
  for (const [source, items] of Object.entries(bySource) as [TasteSource, TasteItemInput[]][]) {
    const total = items.reduce((s, i) => s + i.weight, 0);
    if (!total) continue;
    for (const it of items) {
      for (const t of themesFor(it)) {
        score.set(t, (score.get(t) ?? 0) + it.weight / total);
        if (!srcs.has(t)) srcs.set(t, new Set());
        srcs.get(t)!.add(source);
      }
    }
  }
  const max = Math.max(0, ...score.values());
  if (!max) return [];
  return TASTE_THEMES.filter((t) => score.has(t.id))
    .map((t) => ({ id: t.id, label: t.label, score: Math.round((score.get(t.id)! / max) * 100), sources: [...srcs.get(t.id)!] }))
    .filter((t) => t.score >= 5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

export function tasteSummary(themes: TasteTheme[], top: Partial<Record<TasteSource, TasteItemInput[]>>): string {
  if (!themes.length && !Object.values(top).some((v) => v?.length)) return "";
  const parts: string[] = [];
  if (themes.length) parts.push(`temas fortes: ${themes.slice(0, 5).map((t) => t.label.toLowerCase()).join(", ")}`);
  const artists = top.spotify?.filter((i) => i.kind === "artist").slice(0, 5).map((i) => i.label);
  if (artists?.length) parts.push(`ouve ${artists.join(", ")}`);
  const channels = top.youtube?.filter((i) => i.kind === "channel").slice(0, 4).map((i) => i.label);
  if (channels?.length) parts.push(`assiste ${channels.join(", ")}`);
  return parts.join("; ");
}
