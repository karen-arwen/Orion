import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, LogOut, Plus, ShoppingBasket, Home, Plane, ListChecks, Trash2, UserPlus, X } from "lucide-react";
import type { ListDetail, ListKind, ListSummary } from "@orion/types";
import { api } from "../../lib/api.js";
import { Lumi } from "../../components/nexus/Lumi.js";
import { NxSection } from "../../components/nexus/GameExtras.js";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Listas compartilhadas
   Mercado, casa, viagem — com amigos. Atualiza sozinha a cada poucos
   segundos enquanto a tela está aberta.
═══════════════════════════════════════════════════════════════════ */

const KINDS: { id: ListKind; label: string; icon: JSX.Element }[] = [
  { id: "mercado", label: "Mercado", icon: <ShoppingBasket size={16} /> },
  { id: "casa", label: "Casa", icon: <Home size={16} /> },
  { id: "viagem", label: "Viagem", icon: <Plane size={16} /> },
  { id: "outro", label: "Outra", icon: <ListChecks size={16} /> },
];
const kindOf = (k: ListKind) => KINDS.find((x) => x.id === k) ?? KINDS[3]!;

function Shell({ children, back = "/" }: { children: React.ReactNode; back?: string }): JSX.Element {
  return (
    <div className="nx-root">
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "calc(16px + var(--nx-safe-top)) 18px calc(120px + var(--nx-safe-bottom))" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <Link to={back} className="nx-btn" style={{ width: 44, padding: 0 }} aria-label="Voltar"><ArrowLeft size={18} /></Link>
          <span className="nx-eyebrow" style={{ letterSpacing: "0.5em" }}>NEXUS</span>
          <span style={{ width: 44 }} />
        </header>
        {children}
      </div>
    </div>
  );
}

function People({ people }: { people: ListSummary["people"] }): JSX.Element {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {people.slice(0, 5).map((p, i) => (
        <span key={p.id} title={p.name} style={{
          width: 26, height: 26, borderRadius: 999, marginLeft: i ? -8 : 0, display: "grid", placeItems: "center", fontSize: 11, fontWeight: 800,
          color: "rgb(var(--nx-bg))", background: p.isOwner ? "rgb(var(--nx-gold))" : "rgb(var(--nx-gold-lo))", boxShadow: "0 0 0 2px rgb(var(--nx-surface))",
        }}>{p.name.charAt(0).toUpperCase()}</span>
      ))}
      {people.length > 5 && <span className="nx-faint" style={{ fontSize: 11, marginLeft: 6 }}>+{people.length - 5}</span>}
    </div>
  );
}

export function ListsPage(): JSX.Element {
  const { id } = useParams();
  return id ? <ListView id={id} /> : <ListIndex />;
}

function ListIndex(): JSX.Element {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ["lists"], queryFn: () => api.lists.all(), refetchInterval: 15_000 });
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ListKind>("mercado");
  const create = useMutation({
    mutationFn: () => api.lists.create(title.trim() || kindOf(kind).label, kind),
    onSuccess: (l) => { void qc.invalidateQueries({ queryKey: ["lists"] }); nav(`/m/listas/${l.id}`); },
  });
  const submit = (e: FormEvent): void => { e.preventDefault(); create.mutate(); };

  return (
    <Shell>
      <section style={{ textAlign: "center", padding: "4px 0" }}>
        <Lumi rank="C" size={104} mood="happy" style={{ margin: "0 auto" }} />
        <h1 className="nx-display" style={{ fontSize: 44, margin: "6px 0 4px" }}>Listas</h1>
        <p className="nx-serif" style={{ fontSize: 18, fontStyle: "italic", color: "rgb(var(--nx-muted))", margin: 0 }}>
          Mercado, casa e viagem — só pra você ou com os amigos. Pode pedir pra Lumi anotar, ou mandar foto da lista.
        </p>
      </section>

      <form onSubmit={submit} className="nx-card" style={{ padding: 16, marginTop: 20 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {KINDS.map((k) => (
            <button key={k.id} type="button" className={`nx-btn${k.id === kind ? " nx-btn-gold" : ""}`} style={{ minHeight: 36, padding: "0 12px", fontSize: 12 }} onClick={() => setKind(k.id)}>
              {k.icon} {k.label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`Nome (ex.: ${kind === "viagem" ? "Viagem Floripa" : kind === "casa" ? "Casa nova" : "Mercado do mês"})`} maxLength={80}
            style={{ flex: 1, minWidth: 0, minHeight: 44, borderRadius: 999, padding: "0 16px", background: "rgb(var(--nx-raised))", border: "1px solid rgb(var(--nx-gold) / 0.2)", color: "rgb(var(--nx-text))", font: "inherit" }} />
          <button type="submit" className="nx-btn nx-btn-gold" disabled={create.isPending}><Plus size={16} /> Criar</button>
        </div>
      </form>

      <NxSection eyebrow={data ? `${data.length} lista${data.length === 1 ? "" : "s"}` : ""} title="Suas listas">
        {isLoading && <div className="nx-card" style={{ height: 90, opacity: 0.5 }} />}
        {data && !data.length && <p className="nx-muted" style={{ textAlign: "center", fontSize: 14 }}>Nenhuma lista ainda. Crie a primeira acima.</p>}
        <div style={{ display: "grid", gap: 10 }}>
          {data?.map((l) => (
            <Link key={l.id} to={`/m/listas/${l.id}`} className="nx-card" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12, textDecoration: "none", color: "inherit" }}>
              <span style={{ width: 40, height: 40, borderRadius: 999, display: "grid", placeItems: "center", color: "rgb(var(--nx-gold))", background: "rgb(var(--nx-gold) / 0.1)", border: "1px solid rgb(var(--nx-gold) / 0.3)", flexShrink: 0 }}>{kindOf(l.kind).icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.title}</div>
                <div className="nx-faint" style={{ fontSize: 12 }}>{l.open} abertos · {l.done} feitos{l.isOwner ? "" : " · compartilhada com você"}</div>
              </div>
              <People people={l.people} />
            </Link>
          ))}
        </div>
      </NxSection>
    </Shell>
  );
}

function ListView({ id }: { id: string }): JSX.Element {
  const qc = useQueryClient();
  const nav = useNavigate();
  const key = ["lists", id];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => api.lists.get(id), refetchInterval: 5_000 });
  const set = (d: ListDetail): void => { qc.setQueryData(key, d); void qc.invalidateQueries({ queryKey: ["lists"], exact: true }); };
  const [text, setText] = useState("");
  const [inviting, setInviting] = useState(false);

  const add = useMutation({ mutationFn: (items: string[]) => api.lists.addItems(id, items), onSuccess: (d) => { setText(""); set(d); } });
  const toggle = useMutation({
    mutationFn: ({ itemId, done }: { itemId: string; done: boolean }) => api.lists.setDone(itemId, done),
    onMutate: ({ itemId, done }) => {
      const cur = qc.getQueryData<ListDetail>(key);
      if (cur) qc.setQueryData(key, { ...cur, items: cur.items.map((i) => (i.id === itemId ? { ...i, done } : i)) });
      if (done) navigator.vibrate?.(8);
    },
    onSuccess: set,
  });
  const remove = useMutation({ mutationFn: (itemId: string) => api.lists.removeItem(itemId), onSuccess: set });
  const clear = useMutation({ mutationFn: () => api.lists.clearDone(id), onSuccess: set });
  const del = useMutation({ mutationFn: () => api.lists.remove(id), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["lists"] }); nav("/m/listas"); } });
  const leave = useMutation({ mutationFn: (me: string) => api.lists.removeMember(id, me), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["lists"] }); nav("/m/listas"); } });

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    // aceita vários itens de uma vez: "arroz, feijão, ovos" ou um por linha
    const items = text.split(/[\n,;]+/).map((t) => t.trim()).filter(Boolean);
    if (items.length) add.mutate(items);
  };

  if (error && !data) {
    return <Shell back="/m/listas"><p className="nx-serif" style={{ textAlign: "center", fontSize: 22, marginTop: 40 }}>Essa lista não existe mais ou você saiu dela.</p></Shell>;
  }
  if (!data) return <Shell back="/m/listas"><div className="nx-card" style={{ height: 200, marginTop: 20, opacity: 0.5 }} /></Shell>;

  const open = data.items.filter((i) => !i.done);
  const done = data.items.filter((i) => i.done);
  const me = data.people.find((p) => p.name === "Você");

  return (
    <Shell back="/m/listas">
      <section style={{ textAlign: "center", padding: "6px 0 0" }}>
        <span className="nx-eyebrow">{kindOf(data.kind).label}</span>
        <h1 className="nx-display" style={{ fontSize: 42, margin: "4px 0 8px" }}>{data.title}</h1>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <People people={data.people} />
          {data.isOwner && (
            <button type="button" className="nx-btn" style={{ minHeight: 34, padding: "0 12px", fontSize: 12 }} onClick={() => setInviting(true)}>
              <UserPlus size={14} /> Convidar
            </button>
          )}
        </div>
      </section>

      <form onSubmit={submit} style={{ display: "flex", gap: 8, marginTop: 20 }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Adicionar (ex.: arroz, feijão, ovos)" aria-label="Novo item"
          style={{ flex: 1, minWidth: 0, minHeight: 48, borderRadius: 999, padding: "0 18px", background: "rgb(var(--nx-raised))", border: "1px solid rgb(var(--nx-gold) / 0.25)", color: "rgb(var(--nx-text))", font: "inherit", fontSize: 15 }} />
        <button type="submit" className="nx-btn nx-btn-gold" style={{ width: 48, padding: 0 }} aria-label="Adicionar" disabled={add.isPending}><Plus size={18} /></button>
      </form>

      <div className="nx-card" style={{ marginTop: 14, padding: 6 }}>
        {!data.items.length && <p className="nx-muted" style={{ textAlign: "center", fontSize: 14, padding: 18, margin: 0 }}>Lista vazia. Adicione o primeiro item.</p>}
        <AnimatePresence initial={false}>
          {[...open, ...done].map((i) => (
            <motion.div key={i.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 10px", borderBottom: "1px solid rgb(var(--nx-gold) / 0.07)" }}>
              <button type="button" aria-label={i.done ? `Desmarcar ${i.text}` : `Marcar ${i.text}`} onClick={() => toggle.mutate({ itemId: i.id, done: !i.done })}
                style={{ width: 26, height: 26, borderRadius: 8, flexShrink: 0, display: "grid", placeItems: "center", cursor: "pointer",
                  border: `1.5px solid rgb(var(--nx-gold) / ${i.done ? 0.9 : 0.45})`, background: i.done ? "rgb(var(--nx-gold))" : "transparent", color: "rgb(var(--nx-bg))" }}>
                {i.done && <Check size={16} strokeWidth={3} />}
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, textDecoration: i.done ? "line-through" : "none", opacity: i.done ? 0.5 : 1 }}>{i.text}</div>
                {data.people.length > 1 && (
                  <div className="nx-faint" style={{ fontSize: 11 }}>{i.done && i.doneBy ? `feito por ${i.doneBy}` : `por ${i.addedBy}`}</div>
                )}
              </div>
              <button type="button" aria-label={`Remover ${i.text}`} onClick={() => remove.mutate(i.id)}
                style={{ background: "none", border: 0, color: "rgb(var(--nx-faint))", cursor: "pointer", padding: 6 }}><X size={15} /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 18 }}>
        {done.length > 0 && <button type="button" className="nx-btn" onClick={() => clear.mutate()}><Check size={15} /> Limpar feitos ({done.length})</button>}
        {data.isOwner ? (
          <button type="button" className="nx-btn" onClick={() => { if (confirm(`Apagar a lista "${data.title}" para todos?`)) del.mutate(); }}><Trash2 size={15} /> Apagar lista</button>
        ) : me && (
          <button type="button" className="nx-btn" onClick={() => { if (confirm("Sair desta lista?")) leave.mutate(me.id); }}><LogOut size={15} /> Sair da lista</button>
        )}
      </div>

      <AnimatePresence>{inviting && <InviteSheet list={data} onClose={() => setInviting(false)} onDone={set} />}</AnimatePresence>
    </Shell>
  );
}

function InviteSheet({ list, onClose, onDone }: { list: ListDetail; onClose: () => void; onDone: (d: ListDetail) => void }): JSX.Element {
  const { data } = useQuery({ queryKey: ["quest", "social"], queryFn: () => api.quest.social() });
  const invite = useMutation({ mutationFn: (friendId: string) => api.lists.addMember(list.id, friendId), onSuccess: onDone });
  const inList = new Set(list.people.map((p) => p.id));
  const friends = (data?.friends ?? []).filter((f) => !f.isMe);
  return (
    <motion.div className="nx-root" role="dialog" aria-modal="true" aria-label="Convidar amigos" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 8500, minHeight: 0, display: "grid", placeItems: "end center", background: "rgb(var(--nx-bg) / 0.7)", backdropFilter: "blur(8px)" }}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} className="nx-card"
        style={{ width: "100%", maxWidth: 460, boxSizing: "border-box", padding: "18px 18px calc(18px + var(--nx-safe-bottom))", borderRadius: "22px 22px 0 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span className="nx-eyebrow">Convidar para “{list.title}”</span>
          <button type="button" className="nx-btn" style={{ width: 36, minHeight: 36, padding: 0 }} aria-label="Fechar" onClick={onClose}><X size={16} /></button>
        </div>
        {!friends.length && (
          <p className="nx-muted" style={{ fontSize: 13, lineHeight: 1.5 }}>
            Você ainda não tem amigos no NEXUS. Troque o código de amizade em <Link to="/m/quest#amigos">Missões → Amigos</Link> e depois volte aqui.
          </p>
        )}
        <div style={{ display: "grid", gap: 8, maxHeight: "50vh", overflow: "auto" }}>
          {friends.map((f) => (
            <div key={f.userId} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 32, height: 32, borderRadius: 999, display: "grid", placeItems: "center", background: "rgb(var(--nx-gold) / 0.15)", color: "rgb(var(--nx-gold))", fontWeight: 800 }}>{f.classSigil}</span>
              <span style={{ flex: 1, fontWeight: 700 }}>{f.name}</span>
              {inList.has(f.userId)
                ? <span className="nx-chip nx-chip-gold">Na lista</span>
                : <button type="button" className="nx-btn nx-btn-gold" style={{ minHeight: 34, fontSize: 12 }} disabled={invite.isPending} onClick={() => invite.mutate(f.userId)}>Convidar</button>}
            </div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
