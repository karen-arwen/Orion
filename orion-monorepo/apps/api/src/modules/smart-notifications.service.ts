import { prisma } from "../db/prisma.js";

/**
 * Smart Notifications — priorização, agrupamento e delivery inteligente.
 * Agrupa notificações similares, prioriza por contexto, respeita DND.
 */

interface NotificationInput {
  userId: string;
  title: string;
  body?: string;
  type: string;      // alert, reminder, insight, action, social
  channel: string;   // push, inbox, email, sms
  priority: number;  // 1-10
  module?: string;
  entityId?: string;
  actionUrl?: string;
  groupKey?: string;  // para agrupar notificações similares
  metadata?: Record<string, unknown>;
  scheduledFor?: Date;
}

const PRIORITY_ORDER = ["silent", "low", "normal", "high", "critical"] as const;

/** Prioridade numérica (1-10) → rótulo da tabela. */
function priorityLabel(n: number): (typeof PRIORITY_ORDER)[number] {
  if (n >= 9) return "critical";
  if (n >= 7) return "high";
  if (n >= 4) return "normal";
  if (n >= 2) return "low";
  return "silent";
}

const rankOf = (p: string): number => Math.max(0, PRIORITY_ORDER.indexOf(p as (typeof PRIORITY_ORDER)[number]));

/** Criar smart notification com agrupamento */
export async function createSmartNotification(input: NotificationInput) {
  const priority = priorityLabel(input.priority);
  // Se tem groupKey, agrupa com uma notificação não lida da última hora
  if (input.groupKey) {
    const recent = await prisma.smartNotification.findFirst({
      where: {
        userId: input.userId,
        groupKey: input.groupKey,
        read: false,
        createdAt: { gte: new Date(Date.now() - 3600000) },
      },
    });

    if (recent) {
      const m = /\(\+(\d+)\)$/.exec(recent.title);
      const extra = (m ? Number(m[1]) : 0) + 1;
      return prisma.smartNotification.update({
        where: { id: recent.id },
        data: {
          title: `${input.title} (+${extra})`,
          body: input.body ?? recent.body,
          priority: rankOf(priority) > rankOf(recent.priority) ? priority : recent.priority,
        },
      });
    }
  }

  return prisma.smartNotification.create({
    data: {
      userId: input.userId,
      title: input.title,
      body: input.body ?? "",
      channel: input.channel,
      priority,
      module: input.module,
      actionUrl: input.actionUrl,
      groupKey: input.groupKey,
      // agendada = adiada até a data
      snoozedTo: input.scheduledFor,
    },
  });
}

/** Listar notificações pendentes (não lidas, não adiadas), priorizadas */
export async function listPendingNotifications(userId: string, limit = 30) {
  const rows = await prisma.smartNotification.findMany({
    where: {
      userId,
      read: false,
      OR: [{ snoozedTo: null }, { snoozedTo: { lte: new Date() } }],
    },
    orderBy: { createdAt: "desc" },
    take: limit * 2,
  });
  return rows.sort((a, b) => rankOf(b.priority) - rankOf(a.priority)).slice(0, limit);
}

/** Marcar como entregue */
export async function markDelivered(userId: string, id: string) {
  return prisma.smartNotification.update({ where: { id, userId }, data: { delivered: true } });
}

/** Marcar como lida */
export async function markNotifRead(userId: string, id: string) {
  return prisma.smartNotification.update({ where: { id, userId }, data: { read: true, readAt: new Date() } });
}

/** Dispensar = marcar como lida */
export async function dismissNotif(userId: string, id: string) {
  return markNotifRead(userId, id);
}

/** Stats rápidos */
export async function getNotifStats(userId: string) {
  const [pending, delivered, today] = await Promise.all([
    prisma.smartNotification.count({ where: { userId, read: false } }),
    prisma.smartNotification.count({ where: { userId, delivered: true } }),
    prisma.smartNotification.count({
      where: { userId, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
    }),
  ]);
  return { pending, delivered, today };
}

/** Dispensa notificações antigas não lidas */
export async function cleanOldNotifications(userId: string, daysOld = 7) {
  const cutoff = new Date(Date.now() - daysOld * 86400000);
  return prisma.smartNotification.updateMany({
    where: { userId, read: false, createdAt: { lt: cutoff } },
    data: { read: true, readAt: new Date() },
  });
}
