import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, Music2, Play, RefreshCw, Search, ShieldCheck, Trash2, Upload } from "lucide-react";
import {
  parseTasteFiles,
  type TasteItemInput,
  type TasteOverview,
  type TasteSource,
  type TasteSourceStatus,
} from "@orion/types";
import { api } from "../../lib/api.js";
import { Lumi } from "../../components/nexus/Lumi.js";
import { NxSection } from "../../components/nexus/GameExtras.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Perfil de gostos
   Opt-in por fonte. Os arquivos de exportação são lidos aqui no
   aparelho — só o resumo agregado sobe. Apagar é um toque.
═══════════════════════════════════════════════════════════════════ */

const EASE = [0.22, 1, 0.36, 1] as const;

interface SourceMeta {
  name: string;
  icon: ReactNode;
  uses: string;
  steps: ReactNode;
  accept: string;
}

const META: Record<TasteSource, SourceMeta> = {
  youtube: {
    name: "YouTube",
    icon: <Play size={18} />,
    uses: "Canais que você mais assiste, suas inscrições e os assuntos dos vídeos.",
    accept: ".json,.csv",
    steps: (
      <ol>
        <li>Abra <b>takeout.google.com</b> e clique em “Desmarcar tudo”.</li>
        <li>Marque <b>YouTube e YouTube Music</b>. Em “Vários formatos”, escolha <b>JSON</b> para o histórico.</li>
        <li>Baixe, descompacte e envie <b>watch-history.json</b> e <b>subscriptions.csv</b> (ou “inscrições.csv”).</li>
        <li>Ou conecte o Google em <Link to="/integrations">Integrações</Link> e use “Sincronizar”.</li>
      </ol>
    ),
  },
  spotify: {
    name: "Spotify",
    icon: <Music2 size={18} />,
    uses: "Artistas, músicas e gêneros que você mais ouve.",
    accept: ".json",
    steps: (
      <ol>
        <li>Em <b>spotify.com/account/privacy</b>, peça “Dados da conta” (chega por e-mail em alguns dias).</li>
        <li>Descompacte e envie os arquivos <b>StreamingHistory_music_*.json</b> e <b>YourLibrary.json</b>.</li>
        <li>Ou conecte o Spotify em <Link to="/integrations">Integrações</Link> e use “Sincronizar”.</li>
      </ol>
    ),
  },
  google: {
    name: "Google",
    icon: <Search size={18} />,
    uses: "Só palavras-chave das suas buscas. Nunca a busca inteira nem os sites visitados.",
    accept: ".json",
    steps: (
      <ol>
        <li>Em <b>takeout.google.com</b>, desmarque tudo e marque <b>Minha atividade</b>.</li>
        <li>Em “Vários formatos”, troque HTML por <b>JSON</b>.</li>
        <li>Descompacte e envie o <b>MinhaAtividade.json</b> da pasta “Pesquisa” (ou “Search”).</li>
      </ol>
    ),
  },
  instagram: {
    name: "Instagram",
    icon: <Camera size={18} />,
    uses: "Perfis que você segue, curte e salva, e os tópicos que o Instagram atribui a você.",
    accept: ".json",
    steps: (
      <ol>
        <li>No app: <b>Central de Contas → Suas informações e permissões → Baixar suas informações</b>.</li>
        <li>Escolha o formato <b>JSON</b> (não HTML).</li>
        <li>Descompacte e envie <b>following.json</b>, <b>liked_posts.json</b>, <b>saved_posts.json</b> e <b>your_topics.json</b>.</li>
      </ol>
    ),
  },
};

const KIND_LABEL: Record<string, string> = {
  artist: "Artistas", track: "Músicas", genre: "Gêneros", channel: "Canais", account: "Perfis", topic: "Assuntos",
};

function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "";
}

export function TastePage(): JSX.Element {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["taste"], queryFn: () => api.taste.overview() });
  const set = (d: TasteOverview): void => { qc.setQueryData(["taste"], d); };
  const wipe = useMutation({ mutationFn: () => api.taste.removeAll(), onSuccess: set });

  return (
    <div className="nx-root">
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 18px calc(120px + var(--nx-safe-bottom))" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <Link to="/" className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
          <span className="nx-eyebrow" style={{ letterSpacing: "0.5em" }}>NEXUS</span>
          <span style={{ width: 44 }} />
        </header>

        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }} style={{ textAlign: "center", padding: "4px 0" }}>
          <Lumi rank="C" size={128} mood="happy" style={{ margin: "0 auto" }} />
          <h1 className="nx-display" style={{ fontSize: 44, margin: "6px 0 6px" }}>Seus gostos</h1>
          <p className="nx-serif" style={{ fontSize: 19, fontStyle: "italic", color: "rgb(var(--nx-muted))", margin: "0 auto", maxWidth: 480 }}>
            A Lumi aprende o que você curte para recomendar melhor. Você escolhe as fontes e apaga quando quiser.
          </p>
        </motion.section>

        <div className="nx-card" style={{ padding: 16, marginTop: 20, display: "flex", gap: 12, alignItems: "flex-start" }}>
          <ShieldCheck size={20} style={{ color: "rgb(var(--nx-gold))", flexShrink: 0, marginTop: 2 }} />
          <p className="nx-muted" style={{ fontSize: 13, lineHeight: 1.55, margin: 0 }}>
            Os arquivos são lidos <b style={{ color: "rgb(var(--nx-text))" }}>aqui no seu aparelho</b>. Só o resumo
            (por exemplo, seus artistas mais ouvidos) vai para a nuvem. Nada de mensagens, buscas completas ou sites visitados.
            Cada fonte só é usada depois que você ativa.
          </p>
        </div>

        {isLoading && <div className="nx-card" style={{ height: 160, marginTop: 24, opacity: 0.5 }} />}
        {error && !data && (
          <div className="nx-card" style={{ padding: 24, textAlign: "center", marginTop: 24 }}>
            <p className="nx-serif" style={{ fontSize: 22, margin: "0 0 12px" }}>Não consegui carregar seus gostos.</p>
            <button type="button" className="nx-btn" onClick={() => void refetch()}>Tentar de novo</button>
          </div>
        )}

        {data && (
          <>
            <ProfileView data={data} />
            <NxSection eyebrow="Opt-in por fonte" title="Fontes" id="fontes">
              <div style={{ display: "grid", gap: 12 }}>
                {data.sources.map((s) => (
                  <SourceCard key={s.source} status={s} top={data.profile.top[s.source] ?? []} onData={set} />
                ))}
              </div>
            </NxSection>
            {data.sources.some((s) => s.enabled) && (
              <div style={{ textAlign: "center", marginTop: 28 }}>
                <button
                  type="button"
                  className="nx-btn"
                  disabled={wipe.isPending}
                  onClick={() => { if (confirm("Apagar todo o perfil de gostos e desligar todas as fontes?")) wipe.mutate(); }}
                >
                  <Trash2 size={15} /> Apagar tudo
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ProfileView({ data }: { data: TasteOverview }): JSX.Element | null {
  const { themes, summary, updatedAt } = data.profile;
  if (!themes.length && !summary) return null;
  return (
    <NxSection eyebrow={updatedAt ? `Atualizado ${fmtDate(updatedAt)}` : "Perfil"} title="Como a Lumi te vê">
      <div className="nx-card nx-frame" style={{ padding: 20 }}>
        {summary && (
          <p className="nx-serif" style={{ fontSize: 19, fontStyle: "italic", margin: "0 0 16px", lineHeight: 1.4 }}>“{summary}.”</p>
        )}
        <div style={{ display: "grid", gap: 10 }}>
          {themes.map((t, i) => (
            <div key={t.id}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 5 }}>
                <span style={{ fontWeight: 700 }}>{t.label}</span>
                <span className="nx-faint" style={{ fontSize: 11 }}>{t.sources.map((s) => META[s].name).join(" · ")}</span>
              </div>
              <div className="nx-progress" style={{ height: 6 }}>
                <motion.span
                  initial={{ width: 0 }}
                  animate={{ width: `${t.score}%` }}
                  transition={{ duration: 0.9, delay: i * 0.06, ease: EASE }}
                  style={{ display: "block", height: "100%", borderRadius: 999, background: "linear-gradient(90deg, rgb(var(--nx-gold-lo)), rgb(var(--nx-gold-hi)))" }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </NxSection>
  );
}

function SourceCard({ status, top, onData }: { status: TasteSourceStatus; top: TasteItemInput[]; onData: (d: TasteOverview) => void }): JSX.Element {
  const m = META[status.source];
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const onOk = (d: TasteOverview): void => { setErr(null); onData(d); };
  const onErr = (e: unknown): void => { setErr(e instanceof Error ? e.message : "Algo deu errado."); };

  const enable = useMutation({ mutationFn: () => api.taste.enable(status.source), onSuccess: onOk, onError: onErr });
  const remove = useMutation({ mutationFn: () => api.taste.remove(status.source), onSuccess: (d) => { setNote(null); onOk(d); }, onError: onErr });
  const sync = useMutation({
    mutationFn: () => api.taste.sync(status.source),
    onSuccess: (d) => { setNote("Sincronizado com a sua conta."); onOk(d); },
    onError: onErr,
  });
  const upload = useMutation({
    mutationFn: async (files: FileList) => {
      const read = await Promise.all([...files].map(async (f) => ({ name: f.name, text: await f.text() })));
      const parsed = parseTasteFiles(status.source, read);
      if (!parsed.items.length) {
        throw new Error(
          parsed.ignored.length
            ? `Não reconheci ${parsed.ignored.join(", ")}. Confira o passo a passo (formato JSON, arquivo descompactado).`
            : "Nenhum dado encontrado nesses arquivos.",
        );
      }
      const d = await api.taste.importItems(status.source, parsed.items);
      setNote(`${parsed.items.length} itens lidos de ${parsed.recognized.length} arquivo(s).` + (parsed.ignored.length ? ` Ignorados: ${parsed.ignored.join(", ")}.` : ""));
      return d;
    },
    onSuccess: onOk,
    onError: onErr,
  });

  const busy = enable.isPending || remove.isPending || sync.isPending || upload.isPending;
  const groups = top.reduce<Record<string, TasteItemInput[]>>((acc, i) => { (acc[i.kind] ??= []).push(i); return acc; }, {});

  return (
    <div className="nx-card" style={{ padding: 18, opacity: busy ? 0.75 : 1, transition: "opacity .2s" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 40, height: 40, borderRadius: 999, display: "grid", placeItems: "center", flexShrink: 0, color: status.enabled ? "rgb(var(--nx-bg))" : "rgb(var(--nx-gold))", background: status.enabled ? "rgb(var(--nx-gold))" : "rgb(var(--nx-gold) / 0.1)", border: "1px solid rgb(var(--nx-gold) / 0.35)" }}>
          {m.icon}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>{m.name}</div>
          <div className="nx-faint" style={{ fontSize: 12 }}>
            {status.enabled
              ? status.itemCount
                ? `Ativo · ${status.itemCount} itens · ${fmtDate(status.lastSyncAt)}`
                : "Ativo · aguardando dados"
              : "Desligado"}
          </div>
        </div>
        {status.enabled ? (
          <button type="button" className="nx-btn" style={{ minHeight: 36, padding: "0 14px", fontSize: 12 }} disabled={busy}
            onClick={() => { if (confirm(`Desligar ${m.name} e apagar os dados dessa fonte?`)) remove.mutate(); }}>
            <Trash2 size={14} /> Apagar
          </button>
        ) : (
          <button type="button" className="nx-btn nx-btn-gold" style={{ minHeight: 36, padding: "0 16px", fontSize: 12 }} disabled={busy} onClick={() => enable.mutate()}>
            Ativar
          </button>
        )}
      </div>

      <p className="nx-muted" style={{ fontSize: 13, margin: "12px 0 0", lineHeight: 1.5 }}>{m.uses}</p>

      {status.enabled && (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
            <input ref={fileRef} type="file" multiple accept={m.accept} hidden
              onChange={(e) => { if (e.target.files?.length) upload.mutate(e.target.files); e.target.value = ""; }} />
            <button type="button" className="nx-btn" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Upload size={15} /> {upload.isPending ? "Lendo…" : "Importar arquivos"}
            </button>
            {status.canSync && (
              <button type="button" className="nx-btn" disabled={busy} onClick={() => sync.mutate()}>
                <RefreshCw size={15} /> {sync.isPending ? "Sincronizando…" : "Sincronizar conta"}
              </button>
            )}
          </div>
          <details style={{ marginTop: 12 }}>
            <summary className="nx-eyebrow" style={{ cursor: "pointer" }}>Como exportar</summary>
            <div className="nx-muted" style={{ fontSize: 13, lineHeight: 1.6, marginTop: 6 }}>{m.steps}</div>
          </details>
        </>
      )}

      {note && <p style={{ fontSize: 12, margin: "10px 0 0", color: "rgb(var(--nx-gold))" }}>{note}</p>}
      {err && <p style={{ fontSize: 12, margin: "10px 0 0", color: "#C8685C" }}>{err}</p>}

      {status.enabled && top.length > 0 && (
        <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
          {Object.entries(groups).map(([kind, list]) => (
            <div key={kind}>
              <div className="nx-eyebrow" style={{ marginBottom: 6 }}>{KIND_LABEL[kind] ?? kind}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {list.slice(0, 10).map((i) => <span key={i.label} className="nx-chip">{i.label}</span>)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
