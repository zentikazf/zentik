'use client';

import { MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { kanbanLabel, rowTime, rowSlaChip, formatDuration } from '@/lib/tickets-inbox';
import { diffMin } from '@/lib/format/humanize-delta';
import type { StatusTab } from '@/lib/tickets-filters';
import type { TicketListItem } from '@/types/ticket.types';
import { AssigneeAvatar, CriticalityBars, SlaChipView, StatusChip } from './soporte-atoms';

const CATEGORY_LABEL: Record<string, string> = {
  SUPPORT_REQUEST: 'Soporte',
  NEW_DEVELOPMENT: 'Desarrollo',
};

interface TicketRowProps {
  ticket: TicketListItem;
  tab: StatusTab;
  selected: boolean;
  now: Date;
  onOpen: (ticketId: string) => void;
}

/**
 * Fila de la bandeja (R2.5): número, chip de SLA (sin la cuenta regresiva: solo el vencido), "Kanban: X" (solo si
 * dice algo distinto, 2A) y hora; el título; estado, criticidad, "cliente · categoría", mensajes y el asignado. En
 * Resuelto, "Resuelto en X" y el resultado del SLA en lugar de Kanban.
 */
export function TicketRow({ ticket, tab, selected, now, onOpen }: TicketRowProps) {
  const isResolvedTab = tab === 'RESOLVED';
  const chip = rowSlaChip(ticket, now);
  const kanban = isResolvedTab ? null : kanbanLabel(ticket.status, ticket.task?.boardColumn?.mappedStatus);
  // Igual que la bandeja de hoy: el tiempo total de resolución (creación → cierre), en Resuelto.
  const resolutionMin = isResolvedTab && ticket.closedAt ? diffMin(ticket.createdAt, ticket.closedAt) : 0;
  const criticality = ticket.criticality || ticket.categoryConfig?.criticality || ticket.priority;
  const category = ticket.categoryConfig?.name || CATEGORY_LABEL[ticket.category] || ticket.category;
  const assignee = ticket.task?.assignments?.[0]?.user;
  const messages = ticket.channel?._count?.messages ?? 0;
  const number = ticket.ticketNumber || ticket.id.slice(-8).toUpperCase();

  return (
    <button
      type="button"
      onClick={() => onOpen(ticket.id)}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'group relative block w-full border-b border-border px-4 py-3 text-left transition-colors',
        'hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        selected && 'bg-muted before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-foreground',
      )}
    >
      <div className="flex items-center gap-2 text-[11px] leading-5">
        <span className="shrink-0 font-mono text-muted-foreground">#{number}</span>
        <SlaChipView chip={chip} />
        {resolutionMin > 0 && (
          <span className="shrink-0 text-muted-foreground">Resuelto en {formatDuration(resolutionMin)}</span>
        )}
        {kanban && <span className="min-w-0 truncate text-muted-foreground">Kanban: {kanban}</span>}
        <span className="ml-auto shrink-0 font-mono text-muted-foreground">{rowTime(ticket.createdAt, now)}</span>
      </div>
      <div className="mt-1 truncate text-sm font-semibold text-foreground">{ticket.title}</div>
      <div className="mt-1.5 flex items-center gap-2">
        <StatusChip status={ticket.status} closeReason={ticket.closeReason} />
        <CriticalityBars value={criticality} />
        <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
          {ticket.client?.name || 'Sin cliente'}
          {category ? ` · ${category}` : ''}
        </span>
        {messages > 0 && (
          <span
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground"
            aria-label={`${messages} mensajes`}
          >
            <MessageSquare className="h-3 w-3" aria-hidden /> {messages}
          </span>
        )}
        <AssigneeAvatar user={assignee} />
      </div>
    </button>
  );
}

/** Fila de carga, con la forma de la fila real. */
export function TicketRowSkeleton() {
  return (
    <div className="border-b border-border px-4 py-3" aria-hidden>
      <div className="flex items-center gap-2">
        <span className="h-3.5 w-24 animate-pulse rounded bg-muted" />
        <span className="h-3.5 w-14 animate-pulse rounded bg-muted" />
        <span className="ml-auto h-3.5 w-9 animate-pulse rounded bg-muted" />
      </div>
      <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-muted" />
      <div className="mt-2 flex items-center gap-2">
        <span className="h-5 w-16 animate-pulse rounded-full bg-muted" />
        <span className="h-3.5 w-12 animate-pulse rounded bg-muted" />
        <span className="h-3.5 w-40 animate-pulse rounded bg-muted" />
        <span className="ml-auto h-7 w-7 animate-pulse rounded-full bg-muted" />
      </div>
    </div>
  );
}
