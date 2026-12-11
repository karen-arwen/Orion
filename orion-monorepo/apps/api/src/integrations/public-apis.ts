/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Plugins sem conta
   Integrações com APIs públicas que não pedem chave nem login:
   - Clima ............ Open-Meteo (geocoding + previsão)
   - Cotações ......... AwesomeAPI (dólar, euro, bitcoin… em reais)
   - Feriados ......... BrasilAPI
   - CEP .............. BrasilAPI
   As funções de formatação são puras (testadas); as de busca só fazem
   fetch com timeout e devolvem texto pronto pra Lumi.
═══════════════════════════════════════════════════════════════════ */

const TIMEOUT_MS = 8000;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json", "user-agent": "nexus-app" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

// ── Clima ────────────────────────────────────────────────────────

/** Códigos WMO → descrição curta em pt-BR. */
export function weatherLabel(code: number): string {
  if (code === 0) return "céu limpo";
  if (code <= 2) return "poucas nuvens";
  if (code === 3) return "nublado";
  if (code === 45 || code === 48) return "neblina";
  if (code >= 51 && code <= 57) return "garoa";
  if (code >= 61 && code <= 67) return "chuva";
  if (code >= 71 && code <= 77) return "neve";
  if (code >= 80 && code <= 82) return "pancadas de chuva";
  if (code >= 85 && code <= 86) return "neve";
  if (code >= 95) return "tempestade";
  return "tempo instável";
}

export interface ForecastDay { date: string; code: number; max: number; min: number; rainChance: number }
export interface Forecast {
  place: string;
  now: { temp: number; feels: number; code: number; wind: number };
  days: ForecastDay[];
}

/** Dica prática pro dia (guarda-chuva, casaco, protetor). */
export function weatherTip(d: ForecastDay): string {
  const tips: string[] = [];
  if (d.rainChance >= 50 || (d.code >= 51 && d.code <= 82) || d.code >= 95) tips.push("leva guarda-chuva");
  if (d.min <= 14) tips.push("leva um casaco");
  if (d.max >= 30) tips.push("água e protetor solar");
  return tips.join(", ");
}

const WEEKDAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function formatForecast(f: Forecast): string {
  const lines = [
    `${f.place}: agora ${Math.round(f.now.temp)}°C (sensação ${Math.round(f.now.feels)}°C), ${weatherLabel(f.now.code)}, vento ${Math.round(f.now.wind)} km/h.`,
  ];
  f.days.forEach((d, i) => {
    const [y, m, day] = d.date.split("-").map(Number);
    const wd = WEEKDAY[new Date(y!, m! - 1, day!).getDay()];
    const label = i === 0 ? "Hoje" : i === 1 ? "Amanhã" : `${wd} ${String(day).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
    const tip = weatherTip(d);
    lines.push(`${label}: ${Math.round(d.min)}–${Math.round(d.max)}°C, ${weatherLabel(d.code)}, chuva ${d.rainChance}%${tip ? ` — ${tip}` : ""}.`);
  });
  return lines.join("\n");
}

interface GeoResult { results?: Array<{ name: string; admin1?: string; country_code?: string; latitude: number; longitude: number }> }
interface MeteoResult {
  current: { temperature_2m: number; apparent_temperature: number; weather_code: number; wind_speed_10m: number };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[] };
}

export async function getForecast(city: string, days = 3): Promise<Forecast | null> {
  const geo = await getJson<GeoResult>(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&format=json&name=${encodeURIComponent(city)}`);
  const g = geo.results?.[0];
  if (!g) return null;
  const n = Math.min(7, Math.max(1, days));
  const m = await getJson<MeteoResult>(
    `https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}` +
    `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=${n}`,
  );
  return {
    place: [g.name, g.admin1].filter(Boolean).join(", "),
    now: { temp: m.current.temperature_2m, feels: m.current.apparent_temperature, code: m.current.weather_code, wind: m.current.wind_speed_10m },
    days: m.daily.time.map((date, i) => ({
      date,
      code: m.daily.weather_code[i] ?? 0,
      max: m.daily.temperature_2m_max[i] ?? 0,
      min: m.daily.temperature_2m_min[i] ?? 0,
      rainChance: m.daily.precipitation_probability_max[i] ?? 0,
    })),
  };
}

// ── Cotações ─────────────────────────────────────────────────────

export const QUOTE_ALIASES: Record<string, string> = {
  dolar: "USD", "dólar": "USD", usd: "USD", euro: "EUR", eur: "EUR", libra: "GBP", gbp: "GBP",
  bitcoin: "BTC", btc: "BTC", ethereum: "ETH", eth: "ETH", peso: "ARS", ars: "ARS", iene: "JPY", jpy: "JPY",
};

/** Normaliza ["dólar", "btc", "EUR"] → ["USD","BTC","EUR"], sem repetir, no máximo 6. */
export function normalizeQuotes(input: string[]): string[] {
  const out = new Set<string>();
  for (const raw of input) {
    const k = raw.trim().toLowerCase();
    const code = QUOTE_ALIASES[k] ?? (/^[a-z]{3}$/.test(k) ? k.toUpperCase() : null);
    if (code && code !== "BRL") out.add(code);
  }
  return [...out].slice(0, 6);
}

interface AwesomeQuote { code: string; codein: string; name: string; bid: string; pctChange: string }

export function formatQuotes(rows: AwesomeQuote[]): string {
  const brl = (n: number): string => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: n >= 100 ? 2 : 4 });
  return rows.map((q) => {
    const pct = Number(q.pctChange);
    const arrow = pct > 0 ? "▲" : pct < 0 ? "▼" : "•";
    return `${q.code}: ${brl(Number(q.bid))} (${arrow} ${pct.toFixed(2).replace(".", ",")}% hoje)`;
  }).join("\n");
}

export async function getQuotes(codes: string[]): Promise<string> {
  const list = codes.length ? codes : ["USD", "EUR", "BTC"];
  const data = await getJson<Record<string, AwesomeQuote>>(`https://economia.awesomeapi.com.br/json/last/${list.map((c) => `${c}-BRL`).join(",")}`);
  const rows = list.map((c) => data[`${c}BRL`]).filter((q): q is AwesomeQuote => !!q);
  return rows.length ? formatQuotes(rows) : "Não achei essas moedas.";
}

// ── Feriados ─────────────────────────────────────────────────────

interface Holiday { date: string; name: string; type: string }

/** Próximos feriados a partir de `today` (YYYY-MM-DD). */
export function upcomingHolidays(list: Holiday[], today: string, limit = 5): Holiday[] {
  return list.filter((h) => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit);
}

export function formatHolidays(list: Holiday[], today: string): string {
  if (!list.length) return "Sem feriados nacionais pela frente neste período.";
  const t0 = Date.parse(`${today}T12:00:00Z`);
  return list.map((h) => {
    const [y, m, d] = h.date.split("-").map(Number);
    const wd = WEEKDAY[new Date(y!, m! - 1, d!).getDay()];
    const inDays = Math.round((Date.parse(`${h.date}T12:00:00Z`) - t0) / 86_400_000);
    const when = inDays === 0 ? "hoje" : inDays === 1 ? "amanhã" : `em ${inDays} dias`;
    const bridge = wd === "ter" || wd === "qui" ? " — dá ponte!" : "";
    return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")} (${wd}) ${h.name} — ${when}${bridge}`;
  }).join("\n");
}

export async function getHolidays(today: string, limit = 5): Promise<string> {
  const year = Number(today.slice(0, 4));
  const [a, b] = await Promise.all([
    getJson<Holiday[]>(`https://brasilapi.com.br/api/feriados/v1/${year}`),
    getJson<Holiday[]>(`https://brasilapi.com.br/api/feriados/v1/${year + 1}`).catch(() => [] as Holiday[]),
  ]);
  return formatHolidays(upcomingHolidays([...a, ...b], today, limit), today);
}

// ── CEP ──────────────────────────────────────────────────────────

export function cleanCep(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  return d.length === 8 ? d : null;
}

interface CepResult { cep: string; state: string; city: string; neighborhood?: string; street?: string }

export async function lookupCep(raw: string): Promise<string> {
  const cep = cleanCep(raw);
  if (!cep) return "CEP inválido — precisa de 8 dígitos.";
  try {
    const r = await getJson<CepResult>(`https://brasilapi.com.br/api/cep/v2/${cep}`);
    return [r.street, r.neighborhood, `${r.city} - ${r.state}`, `CEP ${cep.slice(0, 5)}-${cep.slice(5)}`].filter(Boolean).join(", ");
  } catch {
    return `Não encontrei o CEP ${cep}.`;
  }
}
