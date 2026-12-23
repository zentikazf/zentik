'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { toBusinessDateTimeInput } from '@/lib/business-time';
import { ticketService } from '@/services/ticket.service';
import { SOURCE_LABEL } from '@/components/tickets/ticket-event-timeline';
import { describeEvent, importedNoteText } from '@/lib/ticket-event-text';
import type { TicketEvent } from '@/types/ticket.types';

/** Eventos del ticket, el más reciente arriba (`ticket-events.service.ts`). `refreshKey` los vuelve a pedir. */
export function useTicketEvents(ticketId: string | null, refreshKey: number) {
  const [events, setEvents] = useState<TicketEvent[] | null>(null);
  useEffect(() => {
    if (!ticketId) return;
    let cancelled = false;
    ticketService
      .events(ticketId)
      .then((res) => !cancelled && setEvents(Array.isArray(res.data) ? res.data : []))
      .catch(() => !cancelled && setEvents([]));
    return () => {
      cancelled = true;
    };
  }, [ticketId, refreshKey]);
  return events;
}

/** "01.12 11:50" en hora de Paraguay. */
const eventDate = (iso: string) => {
  const v = toBusinessDateTimeInput(iso);
  return `${v.slice(8, 10)}.${v.slice(5, 7)} ${v.slice(11, 16)}`;
};

/** Punto del evento: rojo si venció el SLA, ámbar si se consumió el 80 %. */
function dotClass(type: TicketEvent['type']): string {
  if (type === 'SLA_BREACH_RESPONSE' || type === 'SLA_BREACH_RESOLUTION') return 'border-destructive bg-destructive';
  if (type === 'SLA_WARNING') return 'border-warning bg-warning';
  return 'border-muted-foreground bg-background';
}

/** Historial (R3.4): el mismo texto por evento que el panel de hoy (`describeEvent`), con origen, autor y hora. */
export function TicketHistory({ events, className }: { events: TicketEvent[] | null; className?: string }) {
  if (events === null) {
    return (
      <div className={cn('space-y-3', className)} aria-busy>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />
        ))}
      </div>
    );
  }
  if (events.length === 0) {
    return <p className={cn('text-sm text-muted-foreground', className)}>Sin eventos registrados.</p>;
  }
  return (
    <ol className={cn('relative space-y-4 border-l border-border pl-5', className)}>
      {events.map((ev, i) => (
        <li key={ev.id} className="relative">
          <span
            className={cn(
              'absolute left-[-25px] top-1.5 h-2.5 w-2.5 rounded-full border-2',
              i === 0 && dotClass(ev.type) === 'border-muted-foreground bg-background'
                ? 'border-foreground bg-foreground'
                : dotClass(ev.type),
            )}
            aria-hidden
          />
          <div className="text-sm text-foreground">{describeEvent(ev)}</div>
          {importedNoteText(ev) && (
            <p className="mt-1 whitespace-pre-wrap wrap-break-word rounded-md bg-muted px-2.5 py-1.5 text-sm text-foreground">
              {importedNoteText(ev)}
            </p>
          )}
          <div className="mt-0.5 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            {SOURCE_LABEL[ev.source] ?? ev.source}
            {ev.user?.name && <> · {ev.user.name}</>} · {eventDate(ev.createdAt)}
          </div>
        </li>
      ))}
    </ol>
  );
}
