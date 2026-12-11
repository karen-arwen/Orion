import type { OrionModule, ModuleCategoryMeta } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   Constantes do frontend.
   Idealmente o backend é fonte da verdade — espelhamos aqui pra render
   imediato sem round-trip no boot.
═══════════════════════════════════════════════════════════════════ */

export const ALL_MODULES: readonly OrionModule[] = [
  { id: "comms",    icon: "◈", label: "COMMS",         sub: "Email · WhatsApp · Slack",          cat: "core",     hasReal: true  },
  { id: "calendar", icon: "⬡", label: "AGENDA",        sub: "Eventos · Conflitos · Focus",       cat: "core",     hasReal: true  },
  { id: "life",     icon: "◎", label: "LIFE OS",       sub: "Tarefas · Energia · Planner",       cat: "core",     hasReal: false },
  { id: "know",     icon: "◉", label: "CONHECIMENTO",  sub: "Tutor · Expert · Dev",              cat: "core",     hasReal: false },
  { id: "career",   icon: "↑", label: "CARREIRA",      sub: "Coach · Portfólio · Vagas",         cat: "growth",   hasReal: false },
  { id: "finance",  icon: "◆", label: "CFO PESSOAL",   sub: "Gastos · Metas · Alertas",          cat: "growth",   hasReal: false },
  { id: "health",   icon: "♡", label: "SAÚDE",         sub: "Sono · Energia · Pausas",           cat: "wellness", hasReal: false },
  { id: "focus",    icon: "◐", label: "FOCO",          sub: "Pomodoro · Flow · Bloqueio",        cat: "wellness", hasReal: false },
  { id: "habit",    icon: "✓", label: "HÁBITOS",       sub: "Streak · Tracking · Coach",         cat: "wellness", hasReal: false },
  { id: "sleep",    icon: "☽", label: "SLEEP",         sub: "Rotina · Qualidade · Relax",        cat: "wellness", hasReal: false },
  { id: "creative", icon: "✦", label: "CRIAÇÃO",       sub: "Ideias · Nomes · Conteúdo",         cat: "create",   hasReal: false },
  { id: "entert",   icon: "▷", label: "MÍDIA",         sub: "Filmes · Animes · Séries",          cat: "create",   hasReal: false },
  { id: "lists",    icon: "☰", label: "LISTAS",        sub: "Mercado · Casa · Viagem",           cat: "core",     hasReal: true  },
  { id: "taste",    icon: "♪", label: "GOSTOS",        sub: "YouTube · Spotify · Insta",         cat: "create",   hasReal: true  },
  { id: "gaming",   icon: "▣", label: "GAMING",        sub: "Deals · Builds · Companion",        cat: "create",   hasReal: false },
  { id: "chef",     icon: "◍", label: "CHEF",          sub: "Receitas · Nutrição · Compras",     cat: "create",   hasReal: false },
  { id: "travel",   icon: "◁", label: "TRAVEL",        sub: "Passagens · Deals · Roteiros",      cat: "explore",  hasReal: false },
  { id: "news",     icon: "◌", label: "RADAR",         sub: "Notícias · Trends · Oportunidades", cat: "explore",  hasReal: false },
  { id: "social",   icon: "◫", label: "SOCIAL",        sub: "Networking · Conexões · CRM",       cat: "explore",  hasReal: false },
  { id: "shop",     icon: "◬", label: "COMPRAS",       sub: "Price Watch · Deals · Cupons",      cat: "explore",  hasReal: false },
  { id: "sec",      icon: "⬡", label: "SEGURANÇA",     sub: "Senhas · Privacidade · Guard",      cat: "system",   hasReal: false },
  { id: "auto",     icon: "⚙", label: "AUTOMAÇÕES",    sub: "Triggers · Rotinas · Flows",        cat: "system",   hasReal: false },
  { id: "docs",     icon: "◧", label: "DOCUMENTOS",    sub: "Análise · Contratos · Drive",       cat: "system",   hasReal: true  },
  { id: "iot",      icon: "◩", label: "CASA / IOT",    sub: "Luzes · Temp · Dispositivos",       cat: "system",   hasReal: false },
  { id: "whatif",   icon: "◮", label: "WHAT-IF",       sub: "Cenários · Simulações · Planos",    cat: "system",   hasReal: false },
  { id: "lang",     icon: "◷", label: "IDIOMAS",       sub: "Inglês · Prática · Imersão",        cat: "growth",   hasReal: false },
  { id: "mindset",  icon: "◶", label: "MINDSET",       sub: "Motivação · Clareza · Metas",       cat: "wellness", hasReal: false },
  { id: "dev",      icon: "</>", label: "DEV",          sub: "Workspace · Diffs · Executor",      cat: "system",   hasReal: true  },
  { id: "plugin",   icon: "◴", label: "PLUGINS",       sub: "API · Extensões · Ecosystem",       cat: "system",   hasReal: false },
];

export const MODULE_CATS: Record<string, ModuleCategoryMeta> = {
  core:     { label: "CORE",        color: "#D4AF6A" },
  growth:   { label: "CRESCIMENTO", color: "#E0A458" },
  wellness: { label: "BEM-ESTAR",   color: "#96B280" },
  create:   { label: "CRIAÇÃO",     color: "#A8636E" },
  explore:  { label: "EXPLORAR",    color: "#C77D8A" },
  system:   { label: "SISTEMA",     color: "#8C7B6E" },
};

export const QUICK_COMMANDS: readonly string[] = [
  "Verifica meu email urgente",
  "O que tenho na agenda hoje?",
  "Plano de estudos para hoje",
  "Ideias de conteúdo pra mim",
  "Me treina pra entrevista técnica",
  "O que assistir hoje?",
];

export const MODES = ["SILENCIOSO", "NORMAL", "STARK"] as const;

/** Rota de cada módulo (id do constants → caminho). Usado no layout, na navegação global e no Command Palette. */
export const MODULE_ROUTES: Partial<Record<string, string>> = {
  comms: "/m/comms",
  calendar: "/m/agenda",
  life: "/m/life",
  know: "/m/know",
  career: "/m/career",
  finance: "/m/finance",
  docs: "/m/docs",
  health: "/m/health",
  focus: "/m/focus",
  habit: "/m/habits",
  creative: "/m/creative",
  entert: "/m/media",
  gaming: "/m/gaming",
  news: "/m/news",
  sleep: "/m/sleep",
  shop: "/m/shop",
  travel: "/m/travel",
  lang: "/m/language",
  whatif: "/m/whatif",
  chef: "/m/chef",
  mindset: "/m/mindset",
  social: "/m/social",
  sec: "/m/security",
  dev: "/m/dev",
  autonomy: "/autonomy",
  behavioral: "/profile/behavioral",
  quest: "/m/quest",
  taste: "/m/gostos",
  lists: "/m/listas",
  routines: "/m/routines",
  journal: "/m/journal",
  projects: "/m/projects",
  dashboard: "/dashboard",
};
