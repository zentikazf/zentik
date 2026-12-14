'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  AlertCircle,
  Building,
  Clock,
  ExternalLink,
  FolderKanban,
  Layers,
  Loader2,
  Maximize2,
  Megaphone,
  Minimize2,
  RefreshCw,
  Save,
  ShieldAlert,
  Tag,
  Tags,
  User,
  UserCheck,
} from 'lucide-react';
import { cn, getInitials } from '@/lib/utils';
import { CRITICALITY_LABEL, criticalityStyle } from '@/lib/criticality';
import { api, ApiError } from '@/lib/api-client';
import { businessDayKey } from '@/lib/business-time';
import { toast } from '@/hooks/use-toast';
import { ticketService } from '@/services/ticket.service';
import { TicketActionBar } from './ticket-action-bar';
import { TicketEventTimeline } from './ticket-event-timeline';
import { TicketChat } from './ticket-chat';
import { SlaSourceBadge } from './sla-source-badge';
import { ReclassifyTicketDialog } from './reclassify-ticket-dialog';
import { useCanReclassifyTicket } from './use-can-reclassify-ticket';
import {
  STATUS_BADGE,
  KANBAN_STATUS_LABEL,
  INACTIVITY_CLOSE_LABEL,
  isInactivityClose,
  ticketStatusLabel,
} from './ticket-status-machine';
import type { TicketDetail, TicketStatus } from '@/types/ticket.types';

const PANEL_WIDTH_KEY = 'zentik:ticket-panel-width'; // 'standard' | 'expanded'

interface TicketSidePanelProps {
  ticketId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTicketUpdated?: (ticket: TicketDetail) => void;
}

export function TicketSidePanel({
  ticketId,
  open,
  onOpenChange,
  onTicketUpdated,
}: TicketSidePanelProps) {
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [eventsKey, setEventsKey] = useState(0);
  const [expanded, setExpanded] = useState(false);

  // Tipificación interna (#42 Fase 2): solo roles del equipo.
  const canReclassify = useCanReclassifyTicket();
  const [showReclassify, setShowReclassify] = useState(false);

  // Notas del admin
  const [adminNotes, setAdminNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  // H4 — Registrar horas en la tarea del ticket
  const [hoursToLog, setHoursToLog] = useState('');
  const [workedOnDraft, setWorkedOnDraft] = useState<string>(() => businessDayKey());
  const [logNote, setLogNote] = useState('');
  const [loggingHours, setLoggingHours] = useState(false);

  // Cargar preferencia de ancho desde localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(PANEL_WIDTH_KEY);
      setExpanded(saved === 'expanded');
    } catch {
      // ignore
    }
  }, []);

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PANEL_WIDTH_KEY, next ? 'expanded' : 'standard');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // #45 T7: `onOpenChange` (= `closePanel` del padre, sin useCallback) cambiaba de
  // identidad en CADA render de TicketsPage → este efecto refetcheaba el ticket en
  // cada render (la "tormenta" de GET /tickets/:id, en dev Y prod; StrictMode solo
  // la duplica). Se lee vía ref para que el efecto dependa SOLO de [ticketId, open]
  // y no de la identidad del callback. Robusto aunque el padre pase uno inestable.
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  // Cargar ticket cuando cambia el id
  useEffect(() => {
    if (!ticketId || !open) {
      setTicket(null);
      setAdminNotes('');
      return;
    }
    let cancelled = false;
    setLoading(true);
    ticketService
      .detail(ticketId)
      .then((res) => {
        if (cancelled) return;
        setTicket(res.data);
        setAdminNotes(res.data.adminNotes ?? '');
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error('Error', err instanceof ApiError ? err.message : 'No se pudo cargar el ticket');
          onOpenChangeRef.current(false);
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [ticketId, open]);

  const handleUpdated = (updated: TicketDetail) => {
    setTicket(updated);
    setAdminNotes(updated.adminNotes ?? '');
    setEventsKey((k) => k + 1);
    onTicketUpdated?.(updated);
  };

  // El PATCH de clasificación devuelve solo el subset de clasificación, así que
  // se refetchea el detalle completo y se refresca el timeline (el evento nuevo).
  const handleReclassified = async () => {
    setEventsKey((k) => k + 1);
    if (!ticket) return;
    try {
      const res = await ticketService.detail(ticket.id);
      setTicket(res.data);
      onTicketUpdated?.(res.data);
    } catch {
      // El cambio ya quedó guardado; si el refetch falla el panel sigue con el
      // estado previo y el usuario puede reabrirlo.
    }
  };

  const handleSaveNotes = async () => {
    if (!ticket || savingNotes) return;
    if ((adminNotes ?? '') === (ticket.adminNotes ?? '')) {
      toast.error('Sin cambios', 'Las notas son iguales a las guardadas');
      return;
    }
    setSavingNotes(true);
    try {
      const res = await ticketService.update(ticket.id, { adminNotes });
      handleUpdated(res.data);
      toast.success('Notas guardadas', 'Las notas internas se actualizaron');
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'No se pudieron guardar las notas');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleLogHours = async () => {
    const taskId = ticket?.task?.id;
    if (!taskId) return;
    const hours = Number(hoursToLog);
    if (!hoursToLog || Number.isNaN(hours) || hours <= 0) {
      toast.error('Error', 'Ingresá una cantidad de horas válida');
      return;
    }
    setLoggingHours(true);
    try {
      await api.post(`/tasks/${taskId}/time-entries`, {
        minutes: Math.round(hours * 60),
        workedOn: workedOnDraft,
        note: logNote || undefined,
      });
      setHoursToLog('');
      setLogNote('');
      toast.success('Horas registradas');
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'No se pudieron registrar las horas');
    } finally {
      setLoggingHours(false);
    }
  };

  const sla = ticket && (ticket.slaResponseBreached || ticket.slaResolutionBreached);
  const todayStr = businessDayKey();
  const assignee = ticket?.task?.assignments?.[0]?.user;
  const criticality = ticket?.criticality || ticket?.categoryConfig?.criticality || ticket?.priority;
  const criticalityBadge = criticality ? criticalityStyle(criticality) : null;

  // ── Declaración del cliente vs. tipificación del equipo (#42 Fase 2.1) ──────
  //
  // `reportedTicketType` / `reportedCriticality` se congelan al crear el ticket
  // desde el portal y NO cambian al reclasificar. La línea solo aparece si algo
  // DIFIERE de lo vigente: si el equipo dejó lo que el cliente declaró, repetirlo
  // es ruido. En tickets históricos o creados por admin no existen → no se pinta.
  //
  // Se compara por id (`reportedTicketTypeId` vs `ticketTypeId`) porque el escalar
  // siempre viaja, aunque la relación `reportedTicketType` no venga incluida.
  const reportedTypeDiffers = Boolean(
    ticket?.reportedTicketTypeId && ticket.reportedTicketTypeId !== (ticket.ticketTypeId ?? null),
  );
  const reportedCriticalityDiffers = Boolean(
    ticket?.reportedCriticality && ticket.reportedCriticality !== (ticket.criticality ?? null),
  );
  const reportedParts = [
    ticket?.reportedTicketType?.name,
    ticket?.reportedCriticality ? CRITICALITY_LABEL[ticket.reportedCriticality] : null,
  ].filter((part): part is string => Boolean(part));
  const showReported =
    (reportedTypeDiffers || reportedCriticalityDiffers) && reportedParts.length > 0;

  const formatFull = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('es-PY', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          'p-0 flex flex-col gap-0',
          'w-full sm:max-w-none',
          expanded ? 'sm:w-screen' : 'sm:w-[60vw]',
          'transition-[width] duration-200 ease-in-out',
        )}
      >
        {loading || !ticket ? (
          <div className="p-4 space-y-3">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="px-4 py-3 border-b border-border shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                      #{ticket.ticketNumber || ticket.id.slice(-8).toUpperCase()}
                    </span>
                    <SheetTitle className="text-base font-semibold text-foreground truncate">
                      {ticket.title}
                    </SheetTitle>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {ticket.client?.name || 'Sin cliente'} ·{' '}
                    {new Date(ticket.createdAt).toLocaleDateString('es-PY', {
                      day: '2-digit', month: 'short', year: 'numeric',
                    })}
                    {ticket.project && <> · <span className="text-primary">{ticket.project.name}</span></>}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 mr-8">
                  {sla && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                      <ShieldAlert className="h-3 w-3" /> SLA
                    </span>
                  )}
                  <Badge className={cn(STATUS_BADGE[ticket.status], 'text-[10px]')}>
                    {ticketStatusLabel(ticket)}
                  </Badge>
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={toggleExpanded}
                          aria-label={expanded ? 'Reducir panel' : 'Expandir panel'}
                        >
                          {expanded ? (
                            <Minimize2 className="h-3.5 w-3.5" />
                          ) : (
                            <Maximize2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">
                        {expanded ? 'Reducir a 60%' : 'Expandir a pantalla completa'}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
              </div>
            </div>

            {/* Body */}
            <div
              className={cn(
                'flex-1 min-h-0 overflow-hidden grid gap-3 p-3',
                expanded ? 'grid-cols-1 lg:grid-cols-[1fr_380px]' : 'grid-cols-1',
              )}
            >
              {/* Columna izquierda: chat */}
              <TicketChat channelId={ticket.channel?.id} className="min-h-0 h-full" />

              {/* Columna derecha: action bar + estado kanban + detalles + notas + descripcion + timeline */}
              <div className={cn(
                'flex flex-col gap-3 min-h-0 overflow-y-auto',
                !expanded && 'border-t border-border pt-3',
              )}>
                {/* #43 T8: banner del ticket cancelado. Distingue el cierre
                    automático por cliente deshabilitado (closeReason null — el
                    único cierre que no setea motivo) de la cancelación manual
                    (siempre trae closeReason + comentario del staff). */}
                {ticket.status === 'CLOSED' && (
                  <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs">
                    {ticket.closeReason == null ? (
                      <p className="text-muted-foreground">
                        <span className="font-semibold text-foreground">Cerrado automáticamente:</span>{' '}
                        cliente deshabilitado. Se reabrirá a su estado anterior si el cliente vuelve a activarse.
                      </p>
                    ) : isInactivityClose(ticket) ? (
                      <p className="text-muted-foreground">
                        <span className="font-semibold text-foreground">{INACTIVITY_CLOSE_LABEL}.</span>{' '}
                        El cliente no respondió durante la espera. Este cierre no cuenta para el SLA.
                      </p>
                    ) : (
                      <p className="text-muted-foreground">
                        <span className="font-semibold text-foreground">Ticket cancelado.</span>{' '}
                        {ticket.closeNote ? <span className="italic">«{ticket.closeNote}»</span> : 'Sin comentario.'}
                      </p>
                    )}
                  </div>
                )}

                {/* 1) Action bar */}
                <TicketActionBar
                  ticket={ticket}
                  onUpdated={handleUpdated}
                />

                {/* 1.5) Registrar horas en la tarea del ticket (H4) — oculto si el ticket no tiene tarea */}
                {ticket.task && (
                  <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                      <Clock className="h-3 w-3" /> Registrar horas
                    </h4>
                    <div className="flex items-center gap-2">
                      <input
                        type="number" min="0" step="0.25" value={hoursToLog}
                        onChange={(e) => setHoursToLog(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleLogHours(); } }}
                        placeholder="Horas"
                        className="h-8 w-20 rounded border border-border bg-background px-2 text-sm text-foreground"
                      />
                      <input
                        type="date" value={workedOnDraft} max={todayStr}
                        onChange={(e) => setWorkedOnDraft(e.target.value)}
                        className="h-8 flex-1 rounded border border-border bg-background px-2 text-xs text-foreground"
                      />
                    </div>
                    <Textarea
                      value={logNote} onChange={(e) => setLogNote(e.target.value)}
                      placeholder="Nota (opcional)" rows={2}
                      className="text-xs resize-none min-h-0"
                    />
                    <Button
                      size="sm" className="w-full h-8 text-xs"
                      disabled={loggingHours || !hoursToLog}
                      onClick={handleLogHours}
                    >
                      {loggingHours ? 'Registrando...' : 'Registrar horas'}
                    </Button>
                  </div>
                )}

                {/* 2) Estado en Kanban — educativo + link al board */}
                {ticket.task?.boardColumn && (
                  <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                        <RefreshCw className="h-3 w-3" /> Estado en Kanban
                      </h4>
                      {ticket.project && ticket.task && (
                        <Link
                          href={`/projects/${ticket.project.id}/board?task=${ticket.task.id}`}
                          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                        >
                          Ver en kanban <ExternalLink className="h-2.5 w-2.5" />
                        </Link>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: ticket.task.boardColumn.color || '#6366F1' }}
                      />
                      <span className="font-medium text-foreground">
                        {KANBAN_STATUS_LABEL[ticket.task.boardColumn.mappedStatus || ''] ||
                          ticket.task.boardColumn.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Mapeado desde el estado del ticket. Para cambiarlo, usá el selector de arriba —
                      la sincronización es automática.
                    </p>
                  </div>
                )}

                {/* 3) Detalles enriquecidos */}
                <div className="rounded-xl border border-border bg-card p-3 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Detalles
                    </h4>
                    {/* Tipificación interna (#42 Fase 2): el cliente reporta, el
                        equipo tipifica. Los plazos NO se recalculan. */}
                    {canReclassify && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 gap-1.5 px-2 text-[11px]"
                        onClick={() => setShowReclassify(true)}
                      >
                        <Tags className="h-3 w-3" /> Reclasificar
                      </Button>
                    )}
                  </div>

                  {ticket.client && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <Building className="h-3.5 w-3.5" /> Cliente
                      </span>
                      <div className="text-right min-w-0">
                        <div className="font-medium truncate">{ticket.client.name}</div>
                        {ticket.client.email && (
                          <div className="text-[11px] text-muted-foreground truncate">{ticket.client.email}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {ticket.project && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <FolderKanban className="h-3.5 w-3.5" /> Proyecto
                      </span>
                      <Link
                        href={`/projects/${ticket.project.id}`}
                        className="font-medium text-primary hover:underline inline-flex items-center gap-1 truncate"
                      >
                        {ticket.project.name} <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      </Link>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                      <UserCheck className="h-3.5 w-3.5" /> Asignado
                    </span>
                    {assignee ? (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar className="h-5 w-5 shrink-0">
                          <AvatarImage src={assignee.image || undefined} />
                          <AvatarFallback className="text-[9px] bg-primary/10 text-primary">
                            {getInitials(assignee.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium truncate">{assignee.name}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground italic">Sin asignar</span>
                    )}
                  </div>

                  {/* Tipo de solicitud VIGENTE (#42 Fase 2.1). Ausente en tickets
                      históricos → la fila no se pinta. */}
                  {ticket.ticketType?.name && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <Tag className="h-3.5 w-3.5" /> Tipo de solicitud
                      </span>
                      <span className="font-medium truncate">{ticket.ticketType.name}</span>
                    </div>
                  )}

                  {criticalityBadge && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <AlertCircle className="h-3.5 w-3.5" /> Criticidad
                      </span>
                      {/* `border-transparent` mantiene el look del `Badge` de shadcn,
                          que trae borde por defecto. */}
                      <Badge
                        className={cn(criticalityBadge.badgeClass, 'border-transparent text-[10px]')}
                      >
                        {criticalityBadge.label}
                      </Badge>
                    </div>
                  )}

                  {/* SLA aplicado + origen de la cascada (#42 Fase 1). No se
                      renderiza en tickets históricos (sin slaSource). */}
                  {ticket.slaSource && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <ShieldAlert className="h-3.5 w-3.5" /> SLA aplicado
                      </span>
                      <SlaSourceBadge
                        policyName={ticket.slaPolicy?.name}
                        source={ticket.slaSource}
                      />
                    </div>
                  )}

                  {/* Clasificación interna del equipo — el cliente no la elige. */}
                  {ticket.categoryConfig?.name && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <Layers className="h-3.5 w-3.5" /> Categoría interna
                      </span>
                      <span className="font-medium truncate">{ticket.categoryConfig.name}</span>
                    </div>
                  )}

                  {showReported && (
                    <TooltipProvider delayDuration={200}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div className="flex cursor-help items-center justify-between gap-2">
                            <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                              <Megaphone className="h-3.5 w-3.5" /> Reportado por el cliente
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              {reportedParts.join(' · ')}
                            </span>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent side="left" className="max-w-[260px] text-xs leading-relaxed">
                          Lo que declaró el cliente al crear el ticket; no cambia al reclasificar.
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                      <Clock className="h-3.5 w-3.5" /> Creado
                    </span>
                    <span className="font-medium text-xs">{formatFull(ticket.createdAt)}</span>
                  </div>

                  {ticket.createdByUser && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <User className="h-3.5 w-3.5" /> Creado por
                      </span>
                      <span className="font-medium truncate">{ticket.createdByUser.name}</span>
                    </div>
                  )}

                  {ticket.closedAt && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                      <span className="text-muted-foreground flex items-center gap-1.5 shrink-0">
                        <Clock className="h-3.5 w-3.5" /> Cerrado
                      </span>
                      <div className="text-right">
                        <div className="font-medium text-xs">{formatFull(ticket.closedAt)}</div>
                        {ticket.closedByUser && (
                          <div className="text-[11px] text-muted-foreground">por {ticket.closedByUser.name}</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 4) Descripcion */}
                {ticket.description && (
                  <div className="rounded-xl border border-border bg-card p-3 space-y-1">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Descripcion
                    </h4>
                    <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                      {ticket.description}
                    </p>
                  </div>
                )}

                {/* 5) Notas del admin */}
                <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Notas del admin
                  </h4>
                  <Textarea
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Notas internas sobre este ticket — no son visibles para el cliente..."
                    rows={3}
                    className="text-sm resize-none"
                    maxLength={2000}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">
                      {(adminNotes ?? '').length}/2000
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleSaveNotes}
                      disabled={savingNotes || (adminNotes ?? '') === (ticket.adminNotes ?? '')}
                      className="h-7 gap-1.5 text-xs"
                    >
                      {savingNotes ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      {savingNotes ? 'Guardando...' : 'Guardar notas'}
                    </Button>
                  </div>
                </div>

                {/* 6) Notas del cierre (si aplica) */}
                {ticket.closeNote && (
                  <div className="rounded-xl border border-warning/30 bg-warning/5 p-3 space-y-1">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-warning">
                      Nota de cierre
                    </h4>
                    <p className="text-sm text-foreground leading-relaxed">{ticket.closeNote}</p>
                  </div>
                )}

                {/* 7) Timeline */}
                <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Historial
                  </h4>
                  <TicketEventTimeline ticketId={ticket.id} refreshKey={eventsKey} />
                </div>
              </div>
            </div>

            {canReclassify && (
              <ReclassifyTicketDialog
                open={showReclassify}
                onOpenChange={setShowReclassify}
                ticket={ticket}
                onReclassified={handleReclassified}
              />
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
