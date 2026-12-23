'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowRight, GitBranch, MessageSquare, UserPlus, UserMinus, Lock, RefreshCcw,
  Send, CheckCircle2, Clock, AlertTriangle, AlertOctagon, Tags,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ticketService } from '@/services/ticket.service';
import { describeEvent, importedNoteText } from '@/lib/ticket-event-text';
import type { TicketEvent } from '@/types/ticket.types';

interface TicketEventTimelineProps {
  ticketId: string;
  refreshKey?: number;
}

// Exportados para el historial de la bandeja nueva (#80 E): un solo texto por evento.
export const EVENT_ICON: Record<string, React.ElementType> = {
  STATUS_CHANGE: ArrowRight,
  ASSIGNED: UserPlus,
  UNASSIGNED: UserMinus,
  KANBAN_MOVE: GitBranch,
  CLOSED: Lock,
  REOPENED: RefreshCcw,
  COMMENT_ADDED: MessageSquare,
  FIRST_RESPONSE: Send,
  RESOLVED: CheckCircle2,
  SLA_WARNING: Clock,
  SLA_BREACH_RESPONSE: AlertTriangle,
  SLA_BREACH_RESOLUTION: AlertOctagon,
  RECLASSIFIED: Tags,
};

export const SOURCE_LABEL: Record<string, string> = {
  TICKET: 'Tickets',
  KANBAN: 'Kanban',
  SYSTEM: 'Sistema',
};

export const SOURCE_COLOR: Record<string, string> = {
  TICKET: 'text-primary',
  KANBAN: 'text-info',
  SYSTEM: 'text-muted-foreground',
};

function formatDate(s: string): string {
  try {
    const d = new Date(s);
    return d.toLocaleString('es-PY', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return s;
  }
}

export function TicketEventTimeline({ ticketId, refreshKey }: TicketEventTimelineProps) {
  const [events, setEvents] = useState<TicketEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    ticketService
      .events(ticketId)
      .then((res) => {
        if (cancelled) return;
        setEvents(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => !cancelled && setEvents([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [ticketId, refreshKey]);

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 rounded-lg" />
        <Skeleton className="h-12 rounded-lg" />
        <Skeleton className="h-12 rounded-lg" />
      </div>
    );
  }

  if (events.length === 0) {
    return <p className="text-xs text-muted-foreground">Sin eventos registrados.</p>;
  }

  return (
    <ol className="relative space-y-3 border-l border-border pl-4">
      {events.map((ev) => {
        const Icon = EVENT_ICON[ev.type] || ArrowRight;
        return (
          <li key={ev.id} className="relative">
            <span className={cn(
              'absolute left-[-22px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-card border border-border',
              SOURCE_COLOR[ev.source],
            )}>
              <Icon className="h-2.5 w-2.5" />
            </span>
            <div className="text-xs text-foreground">{describeEvent(ev)}</div>
            {importedNoteText(ev) && (
              <p className="mt-1 whitespace-pre-wrap wrap-break-word rounded-md bg-muted px-2 py-1 text-xs text-foreground">
                {importedNoteText(ev)}
              </p>
            )}
            <div className="text-[10px] text-muted-foreground mt-0.5">
              <span className={cn('font-medium', SOURCE_COLOR[ev.source])}>{SOURCE_LABEL[ev.source]}</span>
              {ev.user?.name && <span> · {ev.user.name}</span>}
              <span> · {formatDate(ev.createdAt)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
