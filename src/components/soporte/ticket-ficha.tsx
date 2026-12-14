'use client';

import { forwardRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Info, Loader2, Save, Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { api, ApiError } from '@/lib/api-client';
import { businessDayKey, toBusinessDateTimeInput } from '@/lib/business-time';
import { CRITICALITY_LABEL } from '@/lib/criticality';
import { toast } from '@/hooks/use-toast';
import { slaDeadlineCard, businessHoursLabel, type SlaLine, type BusinessHoursConfig } from '@/lib/tickets-inbox';
import { ticketService } from '@/services/ticket.service';
import { SlaSourceBadge } from '@/components/tickets/sla-source-badge';
import { INACTIVITY_CLOSE_LABEL, KANBAN_STATUS_LABEL, isInactivityClose } from '@/components/tickets/ticket-status-machine';
import type { TicketCloseReason, TicketDetail } from '@/types/ticket.types';
import { CriticalityBars } from './soporte-atoms';

/** "01.12.2026 10:40" en hora de Paraguay. */
export const fullDateTime = (iso: string) => {
  const v = toBusinessDateTimeInput(iso);
  return `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)} ${v.slice(11, 16)}`;
};
/** El plazo con fecha si no es de hoy: "14:30" o "02.12 11:30". */
const deadlineText = (iso: string, now: Date) => {
  const v = toBusinessDateTimeInput(iso);
  return v.slice(0, 10) === businessDayKey(now) ? v.slice(11, 16) : `${v.slice(8, 10)}.${v.slice(5, 7)} ${v.slice(11, 16)}`;
};

const CLOSE_REASON_LABEL: Record<TicketCloseReason, string> = {
  OTHER: 'otro',
  DUPLICATE: 'duplicado',
  SPAM: 'spam',
  RESOLVED_BY_CLIENT: 'resuelto por el cliente',
  RESOLVED_BY_SUPPORT: 'resuelto por soporte',
  CLIENT_INACTIVITY: 'inactividad del cliente',
};

function Card({ title, hint, action, children, className }: { title: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border border-border bg-card p-4', className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-foreground">{children}</dd>
    </div>
  );
}

const LINE_COLOR: Record<SlaLine['state'], { text: string; bar: string }> = {
  met: { text: 'text-muted-foreground', bar: 'bg-foreground' },
  ok: { text: 'text-muted-foreground', bar: 'bg-foreground' },
  risk: { text: 'text-[color-mix(in_oklab,var(--warning)_62%,var(--foreground))] dark:text-warning', bar: 'bg-warning' },
  breach: { text: 'text-destructive', bar: 'bg-destructive' },
  none: { text: 'text-muted-foreground', bar: 'bg-muted-foreground' },
};

function SlaLineView({ title, line, doneLabel, notDone, now }: { title: string; line: SlaLine; doneLabel: string; notDone: string; now: Date }) {
  const c = LINE_COLOR[line.state];
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-foreground">{title}</span>
        <span className={cn('font-mono text-xs font-medium', c.text)}>{line.label}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(line.progress * 100)} aria-label={`${title}: consumo del plazo`}>
        <div className={cn('h-full rounded-full', c.bar)} style={{ width: `${Math.round(line.progress * 100)}%` }} />
      </div>
      <p className="font-mono text-[11px] text-muted-foreground">
        Plazo {deadlineText(line.deadline, now)} · {line.doneAt ? `${doneLabel} ${deadlineText(line.doneAt, now)}` : notDone}
      </p>
    </div>
  );
}

interface TicketFichaProps {
  ticket: TicketDetail;
  now: Date;
  businessHours: BusinessHoursConfig | null;
  canReclassify: boolean;
  onReclassify: () => void;
  onUpdated: (ticket: TicketDetail) => void;
  className?: string;
}

/**
 * Ficha del ticket (R3.4, R3.6, R3.8): aviso de cancelado (motivo y comentario juntos, 3A), SLA, Registrar
 * horas, Kanban, Detalles, Descripción, Notas internas y Nota de cierre. Las reglas son las del panel de hoy.
 */
export const TicketFicha = forwardRef<HTMLInputElement, TicketFichaProps>(function TicketFicha(
  { ticket, now, businessHours, canReclassify, onReclassify, onUpdated, className },
  hoursInputRef,
) {
  const card = slaDeadlineCard(ticket, now);
  const hoursText = businessHoursLabel(businessHours);
  const assignee = ticket.task?.assignments?.[0]?.user;
  const criticality = ticket.criticality || ticket.categoryConfig?.criticality || ticket.priority;
  const cancelled = ticket.status === 'CLOSED';

  // "Reportado por el cliente" (#42 Fase 2.1): solo si difiere de lo vigente.
  const reportedTypeDiffers = Boolean(ticket.reportedTicketTypeId && ticket.reportedTicketTypeId !== (ticket.ticketTypeId ?? null));
  const reportedCriticalityDiffers = Boolean(ticket.reportedCriticality && ticket.reportedCriticality !== (ticket.criticality ?? null));
  const reportedParts = [
    ticket.reportedTicketType?.name,
    ticket.reportedCriticality ? CRITICALITY_LABEL[ticket.reportedCriticality] : null,
  ].filter((p): p is string => Boolean(p));
  const showReported = (reportedTypeDiffers || reportedCriticalityDiffers) && reportedParts.length > 0;

  // Registrar horas (H4): horas, fecha (hasta hoy en Paraguay) y nota.
  const [hours, setHours] = useState('');
  const [workedOn, setWorkedOn] = useState(() => businessDayKey());
  const [note, setNote] = useState('');
  const [logging, setLogging] = useState(false);
  const handleLogHours = async () => {
    const taskId = ticket.task?.id;
    if (!taskId) return;
    const value = Number(hours);
    if (!hours || Number.isNaN(value) || value <= 0) {
      toast.error('Error', 'Ingresá una cantidad de horas válida');
      return;
    }
    setLogging(true);
    try {
      await api.post(`/tasks/${taskId}/time-entries`, { minutes: Math.round(value * 60), workedOn, note: note || undefined });
      setHours('');
      setNote('');
      toast.success('Horas registradas');
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'No se pudieron registrar las horas');
    } finally {
      setLogging(false);
    }
  };

  // Notas internas (antes "Notas del admin"): hasta 2000, se guardan solo si cambiaron.
  const [notes, setNotes] = useState(ticket.adminNotes ?? '');
  const [savingNotes, setSavingNotes] = useState(false);
  const notesChanged = notes !== (ticket.adminNotes ?? '');
  const handleSaveNotes = async () => {
    if (savingNotes) return;
    if (!notesChanged) {
      toast.error('Sin cambios', 'Las notas son iguales a las guardadas');
      return;
    }
    setSavingNotes(true);
    try {
      const res = await ticketService.update(ticket.id, { adminNotes: notes });
      onUpdated(res.data);
      setNotes(res.data.adminNotes ?? '');
      toast.success('Notas guardadas', 'Las notas internas se actualizaron');
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'No se pudieron guardar las notas');
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className={cn('space-y-3', className)}>
      {cancelled && (
        <div className="flex gap-3 rounded-xl border border-border bg-muted p-4 text-sm" role="status">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          {ticket.closeReason == null ? (
            <div>
              <p className="font-semibold text-foreground">Cerrado automáticamente</p>
              <p className="text-muted-foreground">
                Cliente deshabilitado. Se reabrirá a su estado anterior si el cliente vuelve a activarse.
              </p>
            </div>
          ) : isInactivityClose(ticket) ? (
            <div>
              <p className="font-semibold text-foreground">{INACTIVITY_CLOSE_LABEL}</p>
              <p className="text-muted-foreground">
                El cliente no respondió durante la espera. Este cierre no cuenta para el SLA.
              </p>
            </div>
          ) : (
            <div>
              <p className="font-semibold text-foreground">Ticket cancelado</p>
              <p className="text-muted-foreground">
                Motivo: {CLOSE_REASON_LABEL[ticket.closeReason] ?? ticket.closeReason}.{' '}
                {ticket.closeNote ? `«${ticket.closeNote}»` : 'Sin comentario.'}
              </p>
            </div>
          )}
        </div>
      )}

      <Card
        title="SLA"
        action={
          ticket.slaSource ? (
            <SlaSourceBadge policyName={ticket.slaPolicy?.name} source={ticket.slaSource} />
          ) : !card.response && !card.resolution ? (
            <span className="font-mono text-xs text-muted-foreground">Sin SLA</span>
          ) : null
        }
      >
        {!card.response && !card.resolution ? (
          <p className="text-xs text-muted-foreground">El ticket se creó sin SLA asignado.</p>
        ) : (
          <div className="space-y-4">
            {card.response && (
              <SlaLineView title="Primera respuesta" line={card.response} doneLabel="respondida" notDone="sin respuesta todavía" now={now} />
            )}
            {card.resolution && (
              <SlaLineView title="Resolución" line={card.resolution} doneLabel="resuelta" notDone="sin resolver todavía" now={now} />
            )}
          </div>
        )}
        {hoursText && <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Horario hábil: {hoursText}</p>}
      </Card>

      {ticket.task && (
        <Card title="Registrar horas" hint="Se cargan en la tarea del ticket.">
          <div className="flex flex-wrap gap-2">
            <div className="w-[88px] space-y-1">
              <Label htmlFor="soporte-horas" className="text-xs">Horas</Label>
              <Input
                id="soporte-horas"
                ref={hoursInputRef}
                type="number"
                min="0"
                step="0.25"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleLogHours();
                  }
                }}
                placeholder="1,5"
                className="h-9"
              />
            </div>
            <div className="w-[150px] space-y-1">
              <Label htmlFor="soporte-fecha" className="text-xs">Fecha</Label>
              <Input id="soporte-fecha" type="date" value={workedOn} max={businessDayKey()} onChange={(e) => setWorkedOn(e.target.value)} className="h-9" />
            </div>
            <div className="min-w-[140px] flex-1 space-y-1">
              <Label htmlFor="soporte-nota" className="text-xs">Nota</Label>
              <Input id="soporte-nota" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" className="h-9" />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="secondary" className="h-8" disabled={logging || !hours} onClick={handleLogHours}>
              {logging ? 'Registrando...' : 'Registrar horas'}
            </Button>
          </div>
        </Card>
      )}

      {ticket.task?.boardColumn && (
        <section className="rounded-xl border border-border bg-card p-4">
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">Estado en Kanban</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: ticket.task.boardColumn.color || '#6366F1' }} aria-hidden />
              {KANBAN_STATUS_LABEL[ticket.task.boardColumn.mappedStatus || ''] || ticket.task.boardColumn.name}
            </span>
            {ticket.project && (
              <Link href={`/projects/${ticket.project.id}/board?task=${ticket.task.id}`} className="text-sm font-medium text-foreground underline underline-offset-4">
                Ver en kanban
              </Link>
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Mapeado desde el estado del ticket. Para cambiarlo, usá el selector de Estado: la sincronización es automática.
          </p>
        </section>
      )}

      <Card
        title="Detalles"
        action={
          canReclassify ? (
            <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs" onClick={onReclassify}>
              <Tags className="h-3.5 w-3.5" /> Reclasificar
            </Button>
          ) : null
        }
      >
        <dl>
          {ticket.client && (
            <Row label="Cliente">
              <div className="truncate">{ticket.client.name}</div>
              {ticket.client.email && <div className="truncate text-xs text-muted-foreground">{ticket.client.email}</div>}
            </Row>
          )}
          {ticket.project && (
            <Row label="Proyecto">
              <Link href={`/projects/${ticket.project.id}`} className="font-medium underline underline-offset-4">
                {ticket.project.name}
              </Link>
            </Row>
          )}
          <Row label="Asignado">{assignee ? assignee.name : <span className="text-muted-foreground">Sin asignar</span>}</Row>
          {ticket.ticketType?.name && <Row label="Tipo de solicitud">{ticket.ticketType.name}</Row>}
          {criticality && (
            <Row label="Criticidad">
              <CriticalityBars value={criticality} />
            </Row>
          )}
          {ticket.slaSource && (
            <Row label="SLA aplicado">
              <SlaSourceBadge policyName={ticket.slaPolicy?.name} source={ticket.slaSource} />
            </Row>
          )}
          {ticket.categoryConfig?.name && <Row label="Categoría interna">{ticket.categoryConfig.name}</Row>}
          {showReported && (
            <Row label="Reportado por el cliente">
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-help text-muted-foreground">{reportedParts.join(' · ')}</span>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-[260px] text-xs leading-relaxed">
                    Lo que declaró el cliente al crear el ticket; no cambia al reclasificar.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Row>
          )}
          <Row label="Creado">
            <span className="font-mono text-xs">{fullDateTime(ticket.createdAt)}</span>
          </Row>
          {ticket.createdByUser && <Row label="Creado por">{ticket.createdByUser.name}</Row>}
          {ticket.closedAt && (
            <Row label="Cerrado">
              <span className="font-mono text-xs">{fullDateTime(ticket.closedAt)}</span>
            </Row>
          )}
          {ticket.closedAt && ticket.closedByUser && <Row label="Cerrado por">{ticket.closedByUser.name}</Row>}
        </dl>
      </Card>

      {ticket.description && (
        <Card title="Descripción">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{ticket.description}</p>
        </Card>
      )}

      <Card title="Notas internas" hint="Solo las ve el equipo.">
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notas internas sobre este ticket — no son visibles para el cliente..."
          rows={3}
          maxLength={2000}
          aria-label="Notas internas"
          className="resize-none text-sm"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="font-mono text-[11px] text-muted-foreground">{notes.length} / 2000</span>
          <Button size="sm" variant="secondary" className="h-8 gap-1.5" onClick={handleSaveNotes} disabled={savingNotes || !notesChanged}>
            {savingNotes ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {savingNotes ? 'Guardando...' : 'Guardar notas'}
          </Button>
        </div>
      </Card>

      {/* 3A: en un cancelado el comentario ya está en el aviso de arriba. */}
      {ticket.closeNote && !cancelled && (
        <section className="rounded-xl border border-border bg-card p-4">
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">Nota de cierre</p>
          <p className="mt-2 text-sm leading-relaxed text-foreground">{ticket.closeNote}</p>
        </section>
      )}
    </div>
  );
});

