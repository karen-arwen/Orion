import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CalendarDays, Gauge, LayoutGrid, ListChecks, MessageCircle, Repeat, Search, Swords, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ALL_MODULES, MODULE_CATS, MODULE_ROUTES } from "../../lib/constants.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Navegação global
   Fica visível em todas as telas (menos a inicial, que já tem a sua):
   - computador: barra lateral fixa à esquerda
   - celular: barra fixa embaixo, igual à da tela inicial
   "Módulos" abre um painel com todos os módulos, com busca.
═══════════════════════════════════════════════════════════════════ */

const HIDDEN = [/^\/$/, /^\/sign-in/, /^\/onboarding/, /^\/m\/foco/, /^\/w$/];

interface NavItem { label: string; to: string; icon: LucideIcon; match?: RegExp }

const RAIL: NavItem[] = [
  { label: "Lumi", to: "/", icon: MessageCircle, match: /^\/$/ },
  { label: "Missões", to: "/m/quest", icon: Swords },
  { label: "Painel", to: "/dashboard", icon: Gauge },
  { label: "Listas", to: "/m/listas", icon: ListChecks },
  { label: "Agenda", to: "/m/agenda", icon: CalendarDays },
  { label: "Hábitos", to: "/m/habits", icon: Repeat },
  { label: "Alertas", to: "/inbox", icon: Bell },
];

/** Entradas que não estão no ALL_MODULES mas têm tela própria. */
const EXTRAS: Array<{ id: string; icon: string; label: string; sub: string; cat: string; route: string }> = [
  { id: "quest", icon: "⚔", label: "MISSÕES", sub: "XP · Rank · Dungeon · Amigos", cat: "core", route: "/m/quest" },
  { id: "mapa", icon: "✥", label: "MAPA DA VIDA", sub: "Regiões que ganham cor", cat: "core", route: "/m/mapa" },
  { id: "sombras", icon: "☗", label: "EXÉRCITO", sub: "Hábitos viram sombras", cat: "core", route: "/m/sombras" },
  { id: "chefes", icon: "☠", label: "CHEFES REAIS", sub: "Problemas em golpes · Duelos", cat: "core", route: "/m/chefes" },
  { id: "replay", icon: "❡", label: "REPLAY DO MÊS", sub: "Capa do seu capítulo", cat: "core", route: "/m/replay" },
  { id: "foco", icon: "◎", label: "MODO FOCO", sub: "Silêncio, trilha e XP", cat: "core", route: "/m/foco" },
  { id: "cofre", icon: "⛁", label: "COFRE", sub: "Finanças que dão XP", cat: "core", route: "/m/cofre" },
  { id: "dashboard", icon: "◐", label: "PAINEL", sub: "Resumo inteligente do dia", cat: "core", route: "/dashboard" },
  { id: "routines", icon: "↻", label: "ROTINAS", sub: "Manhã · Noite · Sequências", cat: "core", route: "/m/routines" },
  { id: "journal", icon: "✎", label: "DIÁRIO", sub: "Reflexões · Notas do dia", cat: "wellness", route: "/m/journal" },
  { id: "projects", icon: "◫", label: "PROJETOS", sub: "Metas · Etapas · Progresso", cat: "growth", route: "/m/projects" },
  { id: "inbox", icon: "✉", label: "ALERTAS", sub: "Pedidos da Lumi · Avisos", cat: "system", route: "/inbox" },
  { id: "timeline", icon: "⌁", label: "LINHA DO TEMPO", sub: "Tudo que aconteceu", cat: "system", route: "/timeline" },
  { id: "integrations", icon: "⟐", label: "INTEGRAÇÕES", sub: "Contas conectadas", cat: "system", route: "/integrations" },
];

function useIsMobile(): boolean {
  const q = "(max-width: 768px)";
  const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = (): void => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
}

function isActive(item: NavItem, path: string): boolean {
  if (item.match) return item.match.test(path);
  return path === item.to || path.startsWith(`${item.to}/`);
}

export function GlobalNav(): JSX.Element | null {
  const { pathname } = useLocation();
  const hidden = HIDDEN.some((r) => r.test(pathname));
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [pathname]);

  // abre espaço pro menu no conteúdo
  useEffect(() => {
    document.body.classList.toggle("nx-with-nav", !hidden);
    return () => document.body.classList.remove("nx-with-nav");
  }, [hidden]);

  if (hidden) return null;

  return (
    <>
      {mobile ? <BottomBar path={pathname} onMenu={() => setOpen(true)} /> : <Rail path={pathname} onMenu={() => setOpen((o) => !o)} menuOpen={open} />}
      <ModulesPanel open={open} mobile={mobile} path={pathname} onClose={() => setOpen(false)} />
    </>
  );
}

function Rail({ path, onMenu, menuOpen }: { path: string; onMenu: () => void; menuOpen: boolean }): JSX.Element {
  return (
    <nav className="nx-rail" aria-label="Menu principal">
      <Link to="/" className="nx-rail-logo" aria-label="NEXUS — início">
        <span className="nx-rail-orb" />
      </Link>
      <div className="nx-rail-items">
        {RAIL.map((it) => {
          const on = isActive(it, path);
          const Icon = it.icon;
          return (
            <Link key={it.to} to={it.to} className={`nx-rail-btn${on ? " active" : ""}`} aria-current={on ? "page" : undefined} title={it.label}>
              <Icon size={19} strokeWidth={1.7} />
              <span>{it.label}</span>
            </Link>
          );
        })}
      </div>
      <button type="button" className={`nx-rail-btn${menuOpen ? " active" : ""}`} onClick={onMenu} aria-expanded={menuOpen} title="Todos os módulos">
        <LayoutGrid size={19} strokeWidth={1.7} />
        <span>Módulos</span>
      </button>
    </nav>
  );
}

function BottomBar({ path, onMenu }: { path: string; onMenu: () => void }): JSX.Element {
  const navigate = useNavigate();
  const btn = (label: string, to: string, Icon: LucideIcon): JSX.Element => {
    const on = to === "/" ? path === "/" : path === to || path.startsWith(`${to}/`);
    return (
      <button type="button" className={on ? "active" : ""} onClick={() => navigate(to)} aria-current={on ? "page" : undefined}>
        <Icon className="nav-icon" size={20} strokeWidth={1.6} />
        {label}
      </button>
    );
  };
  return (
    <nav className="orion-bottom-nav nx-global-bottom" aria-label="Menu principal">
      {btn("Lumi", "/", MessageCircle)}
      {btn("Painel", "/dashboard", Gauge)}
      <button type="button" className="nx-nav-quest" onClick={() => navigate("/m/quest")} aria-label="Missões">
        <span className="nx-nav-quest-orb"><Swords size={20} strokeWidth={1.8} /></span>
        Missões
      </button>
      <button type="button" onClick={onMenu}>
        <LayoutGrid className="nav-icon" size={20} strokeWidth={1.6} />
        Módulos
      </button>
      {btn("Alertas", "/inbox", Bell)}
    </nav>
  );
}

function ModulesPanel({ open, mobile, path, onClose }: { open: boolean; mobile: boolean; path: string; onClose: () => void }): JSX.Element {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) { setQ(""); return; }
    const t = setTimeout(() => { if (!mobile) inputRef.current?.focus(); }, 120);
    const onKey = (e: KeyboardEvent): void => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, [open, mobile, onClose]);

  const groups = useMemo(() => {
    const seen = new Set<string>();
    const all = [
      ...EXTRAS,
      ...ALL_MODULES.flatMap((m) => {
        const route = MODULE_ROUTES[m.id];
        return route ? [{ id: m.id, icon: m.icon, label: m.label, sub: m.sub, cat: m.cat, route }] : [];
      }),
    ].filter((m) => (seen.has(m.route) ? false : (seen.add(m.route), true)));
    const term = q.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const hit = (s: string): boolean => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").includes(term);
    const list = term ? all.filter((m) => hit(m.label) || hit(m.sub)) : all;
    return Object.entries(MODULE_CATS)
      .map(([cat, meta]) => ({ cat, meta, items: list.filter((m) => m.cat === cat) }))
      .filter((g) => g.items.length);
  }, [q]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            className="nx-modules-scrim"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            key="panel"
            role="dialog"
            aria-label="Todos os módulos"
            className={`nx-modules-panel${mobile ? " sheet" : ""}`}
            initial={mobile ? { y: "100%" } : { x: -24, opacity: 0 }}
            animate={mobile ? { y: 0 } : { x: 0, opacity: 1 }}
            exit={mobile ? { y: "100%" } : { x: -24, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 36 }}
          >
            <div className="nx-modules-head">
              <div className="nx-modules-search">
                <Search size={15} />
                <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar módulo…" aria-label="Buscar módulo" />
              </div>
              <button type="button" className="nx-modules-close" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
            </div>
            <div className="nx-modules-body">
              {groups.map((g) => (
                <section key={g.cat}>
                  <div className="nx-modules-cat" style={{ color: g.meta.color }}>{g.meta.label}</div>
                  <div className="nx-modules-grid">
                    {g.items.map((m) => {
                      const on = path === m.route || path.startsWith(`${m.route}/`);
                      return (
                        <Link key={m.route} to={m.route} className={`nx-modules-item${on ? " active" : ""}`}>
                          <span className="nx-modules-icon" style={{ color: g.meta.color }}>{m.icon}</span>
                          <span style={{ minWidth: 0 }}>
                            <span className="nx-modules-label">{m.label}</span>
                            <span className="nx-modules-sub">{m.sub}</span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
              {!groups.length && <p className="nx-muted" style={{ fontSize: 13, padding: "8px 4px" }}>Nada com "{q}".</p>}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
