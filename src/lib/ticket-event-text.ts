// ─── Texto de un evento del ticket — función pura ───────────────────────────
//
// Salió de `ticket-event-timeline.tsx` (esperando-cliente) para que la pruebe `tests/esperando-cliente.test.cjs`:
// el runner de `tests/` no carga JSX ni lucide. El timeline del panel y el historial de la bandeja usan este texto.

import {
  INACTIVITY_CLOSE_LABEL,
  KANBAN_STATUS_LABEL,
  STATUS_LABEL,
} from '@/components/tickets/ticket-status-machine';
import type { TicketEvent, TicketStatus } from '@/types/ticket.types';

/** Un campo de clasificación que cambió (`metadata.changes` del evento RECLASSIFIED). */
interface ReclassifyChange {
  label: string;
  from: string | null;
  to: string;
}

/** Texto de una nota interna importada de OSD (COMMENT_ADDED con id de OSD, osd-notas-entrantes); null en otro evento. */
export function importedNoteText(ev: TicketEvent): string | null {
  if (ev.type !== 'COMMENT_ADDED' || !ev.externalId) return null;
  const text = (ev.metadata as Record<string, unknown> | null)?.text;
  return typeof text === 'string' ? text : null;
}

export function describeEvent(ev: TicketEvent): string {
  if (ev.type === 'COMMENT_ADDED' && ev.externalId) {
    // OSDN-R14: «Nota interna de OSD · Ada»; el autor es el nombre que manda OSD, no un usuario de Zentik.
    const author = (ev.metadata as Record<string, unknown> | null)?.author;
    return typeof author === 'string' && author ? `Nota interna de OSD · ${author}` : 'Nota interna de OSD';
  }
  if (ev.type === 'STATUS_CHANGE') {
    const reason = (ev.metadata as Record<string, unknown> | null)?.reason;
    const from = ev.fromValue ? STATUS_LABEL[ev.fromValue as TicketStatus] || ev.fromValue : '—';
    // esperando-cliente: el job cierra con un STATUS_CHANGE y `metadata.reason` CLIENT_INACTIVITY (TKWAIT-R8).
    const to =
      ev.toValue === 'CLOSED' && reason === 'CLIENT_INACTIVITY'
        ? INACTIVITY_CLOSE_LABEL
        : ev.toValue
          ? STATUS_LABEL[ev.toValue as TicketStatus] || ev.toValue
          : '—';
    // La respuesta del cliente saca el ticket de la espera con fuente SYSTEM (TKWAIT-R6).
    const clientReply = ev.source === 'SYSTEM' && ev.fromValue === 'WAITING_CLIENT' && ev.toValue === 'IN_PROGRESS';
    return `Estado: ${from} → ${to}${clientReply ? ' · respondió el cliente' : ''}`;
  }
  if (ev.type === 'KANBAN_MOVE') {
    const newKanban = (ev.metadata as Record<string, unknown> | null)?.newTaskStatus as string | undefined;
    const target = newKanban ? KANBAN_STATUS_LABEL[newKanban] || newKanban : ev.toValue || '';
    return `Kanban movio a: ${target}`;
  }
  if (ev.type === 'ASSIGNED') return 'Usuario asignado';
  if (ev.type === 'UNASSIGNED') return 'Usuario removido';
  if (ev.type === 'CLOSED') {
    // #43: CLOSED = «Cancelado». El motivo interno (metadata.note) NUNCA se
    // vuelca acá — solo el enum de motivo, que no es sensible.
    const reason = (ev.metadata as Record<string, unknown> | null)?.reason as string | undefined;
    return reason ? `Cancelado (${reason})` : 'Cancelado';
  }
  if (ev.type === 'REOPENED') return 'Reabierto';
  if (ev.type === 'FIRST_RESPONSE') return 'El equipo respondió por primera vez';
  if (ev.type === 'RESOLVED') return 'Ticket resuelto';
  if (ev.type === 'SLA_WARNING') {
    const meta = ev.metadata as Record<string, unknown> | null;
    const pct = meta?.progress ?? meta?.progressPct;
    return typeof pct === 'number'
      ? `Alerta SLA: ${Math.round(pct)}% del tiempo consumido`
      : 'Alerta SLA: tiempo agotándose';
  }
  if (ev.type === 'SLA_BREACH_RESPONSE') return 'SLA de respuesta vencido';
  if (ev.type === 'SLA_BREACH_RESOLUTION') return 'SLA de resolución vencido';
  if (ev.type === 'RECLASSIFIED') {
    // Tipificación interna (#42 Fase 2). `metadata.changes` trae los campos ya
    // legibles; `fromValue`/`toValue` son el respaldo (mismo dato, aplanado).
    const meta = ev.metadata as { reason?: string; changes?: ReclassifyChange[] } | null;
    const changes = Array.isArray(meta?.changes) ? meta.changes : [];
    const detail =
      changes.length > 0
        ? changes.map((c) => `${c.label}: ${c.from ?? '—'} → ${c.to}`).join(' · ')
        : [ev.fromValue, ev.toValue].filter(Boolean).join(' → ');
    const base = detail ? `Reclasificado: ${detail}` : 'Reclasificado';
    return meta?.reason ? `${base} · motivo: ${meta.reason}` : base;
  }
  return ev.type;
}
