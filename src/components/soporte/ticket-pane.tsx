'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronLeft, Clock, Loader2, Maximize2, Minimize2, MoreHorizontal, Tags, X, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { api, ApiError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { useOrg } from '@/providers/org-provider';
import { slaChip, type BusinessHoursConfig } from '@/lib/tickets-inbox';
import { ticketService } from '@/services/ticket.service';
import { STATUS_LABEL } from '@/components/tickets/ticket-status-machine';
import { useTicketActions } from '@/components/tickets/use-ticket-actions';
import { TicketActionDialogs } from '@/components/tickets/ticket-action-bar';
import { useTicketChat } from '@/components/tickets/use-ticket-chat';
import { ReclassifyTicketDialog } from '@/components/tickets/reclassify-ticket-dialog';
import { useCanReclassifyTicket } from '@/components/tickets/use-can-reclassify-ticket';
import type { TicketDetail, TicketStatus } from '@/types/ticket.types';
import { CriticalityBars, SlaChipView, StatusChip } from './soporte-atoms';
import { TicketThread } from './ticket-thread';
import { TicketHistory, useTicketEvents } from './ticket-history';
import { TicketFicha, fullDateTime } from './ticket-ficha';

type PaneTab = 'chat' | 'ficha' | 'history';

interface TicketPaneProps {
  ticketId: string;
  expanded: boolean;
  onToggleExpanded: () => void;
  onClose: () => void;
  /** Después de guardar, cancelar, reclasificar o guardar notas: lista, conteos, contadores y badge. */
  onTicketUpdated: () => void;
}

/**
 * El ticket (R3): acoplado a la derecha de la bandeja en pantallas anchas, a pantalla completa en el celular, y
 * expandido con la conversación y el historial a la izquierda y la ficha a la derecha. Misma carga, mismas
 * acciones y mismos candados que el panel de hoy (`ticket-side-panel.tsx`).
 */
export function TicketPane({ ticketId, expanded, onToggleExpanded, onClose, onTicketUpdated }: TicketPaneProps) {
  const { orgId } = useOrg();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [eventsKey, setEventsKey] = useState(0);
  const [tab, setTab] = useState<PaneTab>('chat');
  const [showReclassify, setShowReclassify] = useState(false);
  const [businessHours, setBusinessHours] = useState<BusinessHoursConfig | null>(null);
  const [now, setNow] = useState(() => new Date());
  const canReclassify = useCanReclassifyTicket();
  const hoursInputRef = useRef<HTMLInputElement>(null);
  const focusHours = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  // Carga el detalle; si falla, toast y cierra (como el panel de hoy).
  useEffect(() => {
    let cancelled = false;
    ticketService
      .detail(ticketId)
      .then((res) => !cancelled && setTicket(res.data))
      .catch((err) => {
        if (cancelled) return;
        toast.error('Error', err instanceof ApiError ? err.message : 'No se pudo cargar el ticket');
        onCloseRef.current();
      });
    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  // Horario hábil de la org, para la tarjeta SLA (R3.6).
  useEffect(() => {
    if (!orgId) return;
    api
      .get<BusinessHoursConfig | { data: BusinessHoursConfig }>(`/organizations/${orgId}/business-hours`)
      .then((res) => {
        const raw = res.data as BusinessHoursConfig | { data: BusinessHoursConfig };
        setBusinessHours('data' in raw ? raw.data : raw);
      })
      .catch(() => setBusinessHours(null));
  }, [orgId]);

  const chat = useTicketChat(ticket?.channel?.id);
  const events = useTicketEvents(ticket ? ticket.id : null, eventsKey);

  const handleUpdated = (updated: TicketDetail) => {
    setTicket(updated);
    setEventsKey((k) => k + 1);
    onTicketUpdated();
  };

  // El PATCH de clasificación devuelve solo la clasificación: se vuelve a pedir el detalle.
  const handleReclassified = async () => {
    setEventsKey((k) => k + 1);
    try {
      const res = await ticketService.detail(ticketId);
      setTicket(res.data);
    } catch {
      // Ya quedó guardado; el ticket sigue con lo de antes hasta reabrirlo.
    }
    onTicketUpdated();
  };

  // "Registrar horas" de la cabecera lleva a la Ficha y pone el foco en las horas.
  const goToHours = () => {
    focusHours.current = true;
    if (!expanded) setTab('ficha');
    else hoursInputRef.current?.focus();
  };
  useEffect(() => {
    if (tab === 'ficha' && focusHours.current) {
      focusHours.current = false;
      hoursInputRef.current?.focus();
    }
  }, [tab, ticket]);

  return (
    <section
      aria-label={ticket ? `Ticket ${ticket.ticketNumber ?? ''}` : 'Ticket'}
      className="fixed inset-0 z-50 flex min-h-0 min-w-0 flex-col bg-background lg:static lg:z-auto lg:flex-1"
    >
      {!ticket ? (
        <PaneSkeleton onClose={onClose} />
      ) : (
        <LoadedPane
          ticket={ticket}
          now={now}
          tab={tab}
          setTab={setTab}
          expanded={expanded}
          onToggleExpanded={onToggleExpanded}
          onClose={onClose}
          chat={chat}
          events={events}
          businessHours={businessHours}
          canReclassify={canReclassify}
          onReclassify={() => setShowReclassify(true)}
          onHours={goToHours}
          hoursInputRef={hoursInputRef}
          onUpdated={handleUpdated}
        />
      )}
      {ticket && canReclassify && (
        <ReclassifyTicketDialog
          open={showReclassify}
          onOpenChange={setShowReclassify}
          ticket={ticket}
          onReclassified={handleReclassified}
        />
      )}
    </section>
  );
}

function PaneSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="space-y-3 p-5" aria-busy>
      <div className="flex justify-end">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Cerrar el panel">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
      <div className="h-7 w-2/3 animate-pulse rounded bg-muted" />
      <div className="h-9 w-1/2 animate-pulse rounded bg-muted" />
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

function LoadedPane({
  ticket,
  now,
  tab,
  setTab,
  expanded,
  onToggleExpanded,
  onClose,
  chat,
  events,
  businessHours,
  canReclassify,
  onReclassify,
  onHours,
  hoursInputRef,
  onUpdated,
}: {
  ticket: TicketDetail;
  now: Date;
  tab: PaneTab;
  setTab: (t: PaneTab) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  onClose: () => void;
  chat: ReturnType<typeof useTicketChat>;
  events: ReturnType<typeof useTicketEvents>;
  businessHours: BusinessHoursConfig | null;
  canReclassify: boolean;
  onReclassify: () => void;
  onHours: () => void;
  hoursInputRef: React.Ref<HTMLInputElement>;
  onUpdated: (t: TicketDetail) => void;
}) {
  const actions = useTicketActions(ticket, onUpdated);
  const number = ticket.ticketNumber || ticket.id.slice(-8).toUpperCase();
  const chip = slaChip(ticket, now, { long: true });
  const criticality = ticket.criticality || ticket.categoryConfig?.criticality || ticket.priority;
  const messageCount = chat.messages.length || ticket.channel?._count?.messages || 0;

  const ficha = (
    <TicketFicha
      ref={hoursInputRef}
      ticket={ticket}
      now={now}
      businessHours={businessHours}
      canReclassify={canReclassify}
      onReclassify={onReclassify}
      onUpdated={onUpdated}
    />
  );

  return (
    <>
      <header className="shrink-0 border-b border-border px-4 pt-4 lg:px-6">
        <div className="flex items-center gap-2">
          {expanded && (
            <Button variant="ghost" size="sm" className="hidden h-8 gap-1 px-2 lg:inline-flex" onClick={onToggleExpanded}>
              <ChevronLeft className="h-4 w-4" /> Bandeja
            </Button>
          )}
          <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">
            {expanded && <span className="hidden lg:inline">Soporte / </span>}#{number} · {fullDateTime(ticket.createdAt)}
          </span>
          <SlaChipView chip={chip} />
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="hidden h-8 w-8 lg:inline-flex"
              onClick={onToggleExpanded}
              aria-label={expanded ? 'Reducir a la bandeja' : 'Expandir el ticket'}
              title={expanded ? 'Reducir a la bandeja' : 'Expandir a pantalla completa'}
            >
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
            {actions.showCancel && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Más acciones del ticket">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => actions.setCancelOpen(true)} className="text-destructive focus:text-destructive">
                    <XCircle className="mr-2 h-4 w-4" /> Cancelar ticket
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {!expanded && (
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Cerrar el panel">
                <X className="h-4 w-4" />
              </Button>
            )}
            {expanded && (
              <Button variant="ghost" size="icon" className="h-8 w-8 lg:hidden" onClick={onClose} aria-label="Cerrar el panel">
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <h2 className="mt-2 text-xl font-semibold leading-tight text-foreground lg:text-2xl lg:leading-8">{ticket.title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
          <StatusChip status={ticket.status} closeReason={ticket.closeReason} />
          <CriticalityBars value={criticality} />
          {ticket.client && <span className="text-muted-foreground">{ticket.client.name}</span>}
          {ticket.project && (
            <Link href={`/projects/${ticket.project.id}`} className="font-medium text-foreground underline underline-offset-4">
              {ticket.project.name}
            </Link>
          )}
        </div>

        {/* Estado y Responsable (R3.2), con Registrar horas y Reclasificar (R3.3). */}
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs font-medium text-foreground">
            Estado
            <Select value={actions.status} onValueChange={(v) => actions.setStatus(v as TicketStatus)}>
              {/* Ancho para "Esperando al cliente", la etiqueta más larga (esperando-cliente). */}
              <SelectTrigger className="h-9 w-[184px]" aria-label="Estado">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {actions.validStatuses.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            Responsable
            <Select
              value={actions.assigneeId || 'none'}
              onValueChange={(v) => actions.setAssigneeId(v === 'none' ? '' : v)}
              disabled={actions.loadingMembers}
            >
              <SelectTrigger className="h-9 w-[168px]" aria-label="Responsable">
                <SelectValue placeholder={actions.loadingMembers ? 'Cargando...' : 'Sin asignar'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin asignar</SelectItem>
                {actions.members.map((m) => (
                  <SelectItem key={m.user.id} value={m.user.id}>
                    {m.user.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <div className="ml-auto flex gap-1.5">
            {ticket.task && (
              <Button variant="secondary" size="sm" className="h-9 gap-1.5" onClick={onHours}>
                <Clock className="h-4 w-4" /> Registrar horas
              </Button>
            )}
            {canReclassify && (
              <Button variant="secondary" size="sm" className="h-9 gap-1.5" onClick={onReclassify}>
                <Tags className="h-4 w-4" /> Reclasificar
              </Button>
            )}
          </div>
        </div>

        {/* "Confirmar cambios" aparece solo con cambios, con los tres candados (useTicketActions). */}
        {actions.hasChanges && (
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-muted px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{actions.pendingSummary}</span>
            <Button size="sm" className="h-8 gap-1.5" onClick={actions.handleConfirm} disabled={actions.saving}>
              {actions.saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              {actions.saving ? 'Guardando...' : 'Confirmar cambios'}
            </Button>
          </div>
        )}

        {!expanded && (
          <div role="tablist" aria-label="Secciones del ticket" className="mt-3 flex gap-1">
            {(
              [
                ['chat', 'Conversación', messageCount],
                ['ficha', 'Ficha', null],
                ['history', 'Historial', events?.length ?? null],
              ] as const
            ).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                  'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  tab === value ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
                {count !== null && <span className="text-[11px] font-normal text-muted-foreground">{count}</span>}
              </button>
            ))}
          </div>
        )}
      </header>

      {expanded ? (
        // Expandido (R3.5): conversación e historial a la izquierda, ficha a la derecha.
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_400px] lg:overflow-hidden">
          <div className="flex min-h-0 flex-col lg:overflow-y-auto">
            <div className="px-4 pt-5 lg:px-6">
              <h3 className="text-sm font-semibold text-foreground">
                Conversación <span className="ml-1 text-xs font-normal text-muted-foreground">El cliente ve este chat</span>
              </h3>
            </div>
            <TicketThread chat={chat} channelId={ticket.channel?.id} className="min-h-[480px] lg:min-h-[560px]" />
            <div className="border-t border-border px-4 py-5 lg:px-6">
              <h3 className="mb-4 text-sm font-semibold text-foreground">
                Historial <span className="ml-1 text-xs font-normal text-muted-foreground">El más reciente arriba</span>
              </h3>
              <TicketHistory events={events} />
            </div>
          </div>
          <aside className="border-t border-border p-4 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:p-5" aria-label="Ficha">
            {ficha}
          </aside>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {tab === 'chat' && <TicketThread chat={chat} channelId={ticket.channel?.id} className="min-h-0 flex-1" />}
          {tab === 'ficha' && <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-5">{ficha}</div>}
          {tab === 'history' && (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 lg:px-6">
              <p className="mb-4 text-xs text-muted-foreground">El más reciente arriba.</p>
              <TicketHistory events={events} />
            </div>
          )}
        </div>
      )}

      <TicketActionDialogs ticket={ticket} actions={actions} onUpdated={onUpdated} />
    </>
  );
}
