'use client';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, Check, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { ticketService } from '@/services/ticket.service';
import { TaskHoursGateDialog } from '@/components/task/task-hours-gate-dialog';
import { CancelTicketDialog } from './cancel-ticket-dialog';
import { ReclassifyTicketDialog } from './reclassify-ticket-dialog';
import { STATUS_LABEL } from './ticket-status-machine';
import { useTicketActions, type TicketActions } from './use-ticket-actions';
import type { TicketStatus, TicketDetail } from '@/types/ticket.types';

interface TicketActionBarProps {
  ticket: TicketDetail;
  onUpdated: (updated: TicketDetail) => void;
}

/** La lógica (estado, responsable, confirmar y los tres candados) vive en `useTicketActions` (#80 E). */
export function TicketActionBar({ ticket, onUpdated }: TicketActionBarProps) {
  const actions = useTicketActions(ticket, onUpdated);
  const {
    status,
    setStatus,
    assigneeId,
    setAssigneeId,
    members,
    loadingMembers,
    saving,
    validStatuses,
    showCancel,
    hasChanges,
    handleConfirm,
    setCancelOpen,
  } = actions;

  return (
    <>
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {/* Estado */}
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Estado</label>
          <Select value={status} onValueChange={(v) => setStatus(v as TicketStatus)}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {validStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Asignado */}
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Asignado</label>
          <Select
            value={assigneeId || 'none'}
            onValueChange={(v) => setAssigneeId(v === 'none' ? '' : v)}
            disabled={loadingMembers}
          >
            <SelectTrigger className="h-9">
              <SelectValue placeholder={loadingMembers ? 'Cargando...' : 'Sin asignar'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sin asignar</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.user.id} value={m.user.id}>
                  {m.user.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Boton confirmar — aparece solo si hay cambios pendientes */}
      <div
        className={cn(
          'overflow-hidden transition-all duration-200',
          hasChanges ? 'max-h-12 opacity-100' : 'max-h-0 opacity-0',
        )}
      >
        <Button
          onClick={handleConfirm}
          disabled={saving || !hasChanges}
          className="w-full h-9 gap-2"
          size="sm"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          {saving ? 'Guardando...' : 'Confirmar cambios'}
        </Button>
      </div>

      {/* #43: cancelar ticket — acción dedicada, secundaria, con comentario obligatorio */}
      {showCancel && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCancelOpen(true)}
          className="w-full h-8 gap-1.5 text-xs text-muted-foreground hover:text-destructive"
        >
          <XCircle className="h-3.5 w-3.5" />
          Cancelar ticket
        </Button>
      )}
    </div>

    <TicketActionDialogs ticket={ticket} actions={actions} onUpdated={onUpdated} />
    </>
  );
}

/**
 * Los diálogos de las acciones del ticket: candado de horas (H6), tipificación (#44) y cancelar (#43). Los
 * abre `useTicketActions`; los usan el panel de hoy y la cabecera del ticket de la bandeja nueva.
 */
export function TicketActionDialogs({
  ticket,
  actions,
  onUpdated,
}: {
  ticket: TicketDetail;
  actions: TicketActions;
  onUpdated: (updated: TicketDetail) => void;
}) {
  const { gateInfo, gateOpen, setGateOpen, classifyInfo, classifyOpen, setClassifyOpen, cancelOpen, setCancelOpen } =
    actions;
  return (
    <>
    {gateInfo && (
      <TaskHoursGateDialog
        open={gateOpen}
        onOpenChange={setGateOpen}
        taskId={gateInfo.taskId}
        targetLabel={gateInfo.targetStatus === 'DONE' ? 'Completada' : 'En Revisión'}
        canCloseWithoutHours={gateInfo.canCloseWithoutHours}
        logHoursEndpoint={gateInfo.logHoursEndpoint}
        onLogged={async () => {
          // Horas registradas → reintentar la transición del ticket.
          const res = await ticketService.update(ticket.id, gateInfo.payload);
          onUpdated(res.data);
        }}
        onEscape={async (reason) => {
          // Cerrar la task sin horas (audita) y luego re-aplicar la transición del ticket.
          await api.patch(`/tasks/${gateInfo.taskId}`, {
            status: gateInfo.targetStatus,
            closeWithoutHours: true,
            closeWithoutHoursReason: reason,
          });
          const res = await ticketService.update(ticket.id, gateInfo.payload);
          onUpdated(res.data);
        }}
      />
    )}

    {classifyInfo && (
      <ReclassifyTicketDialog
        open={classifyOpen}
        onOpenChange={setClassifyOpen}
        ticket={ticket}
        mode="gate"
        missingFields={classifyInfo.missing}
        onReclassified={async () => {
          // Tipificado → reintentar la resolución con el mismo payload.
          const res = await ticketService.update(ticket.id, classifyInfo.payload);
          onUpdated(res.data);
        }}
      />
    )}

    <CancelTicketDialog
      open={cancelOpen}
      onOpenChange={setCancelOpen}
      ticketId={ticket.id}
      onCancelled={onUpdated}
    />
    </>
  );
}
