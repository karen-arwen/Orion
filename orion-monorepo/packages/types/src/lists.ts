/* NEXUS · Listas compartilhadas (mercado, casa, viagem). */

export type ListKind = "mercado" | "casa" | "viagem" | "outro";
export interface ListPerson { id: string; name: string; isOwner: boolean }
export interface ListItemView { id: string; text: string; done: boolean; addedBy: string; doneBy: string | null; createdAt: string }
export interface ListSummary { id: string; title: string; kind: ListKind; isOwner: boolean; open: number; done: number; people: ListPerson[]; updatedAt: string }
export interface ListDetail extends ListSummary { items: ListItemView[] }
