'use client';

import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { useOrg } from '@/providers/org-provider';
import { ticketService } from '@/services/ticket.service';
import { STATUS_LABEL, getSelectableTransitions, canCancel } from './ticket-status-machine';
import type { TicketStatus, TicketDetail } from '@/types/ticket.types';

// Estado, responsable, "Confirmar cambios" y los tres candados del ticket (#80 E, D13). Lo usan
// `TicketActionBar` (panel de hoy) y la cabecera del ticket de la bandeja nueva; los diálogos los pinta
// `TicketActionDialogs`.

export interface OrgMember {
  id: string;
  userId: string;
  user: { id: string; name: string; email?: string; image?: string | null };
}

type UpdatePayload = { status?: TicketStatus; assigneeId?: string | null };

export interface HoursGateInfo {
  taskId: string;
  targetStatus: string;
  canCloseWithoutHours: boolean;
  logHoursEndpoint?: string;
  payload: UpdatePayload;
}

export interface ClassifyGateInfo {
  missing: ('ticketType' | 'categoryConfig')[];
  payload: UpdatePayload;
}

export function useTicketActions(ticket: TicketDetail, onUpdated: (updated: TicketDetail) => void) {
  const { orgId } = useOrg();
  const currentAssignee = ticket.task?.assignments?.[0]?.user ?? null;

  const [status, setStatus] = useState<TicketStatus>(ticket.status);
  const [assigneeId, setAssigneeId] = useState<string>(currentAssignee?.id ?? '');
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [saving, setSaving] = useState(false);

  // #43 — cancelar es una acción dedicada (comentario obligatorio), no un valor del Select.
  const [cancelOpen, setCancelOpen] = useState(false);

  // H6 — gate de horas reactivo: resolver un ticket sin horas en su task abre el diálogo.
  const [gateOpen, setGateOpen] = useState(false);
  const [gateInfo, setGateInfo] = useState<HoursGateInfo | null>(null);

  // #44 — gate de tipificación reactivo: resolver sin tipificar abre el diálogo de
  // tipificación en modo gate y, al guardar, reintenta la resolución (patrón del gate de horas).
  const [classifyOpen, setClassifyOpen] = useState(false);
  const [classifyInfo, setClassifyInfo] = useState<ClassifyGateInfo | null>(null);

  // Re-sync local state when ticket changes (WS push, etc.)
  useEffect(() => {
    setStatus(ticket.status);
    setAssigneeId(ticket.task?.assignments?.[0]?.user.id ?? '');
  }, [ticket.id, ticket.status, ticket.task?.assignments]);

  useEffect(() => {
    if (!orgId) return;
    setLoadingMembers(true);
    api
      .get<{ data?: OrgMember[] } | OrgMember[]>(`/organizations/${orgId}/members`)
      .then((res) => {
        const list = Array.isArray(res.data)
          ? (res.data as OrgMember[])
          : ((res.data as { data?: OrgMember[] })?.data ?? []);
        setMembers(list);
      })
      .catch(() => setMembers([]))
      .finally(() => setLoadingMembers(false));
  }, [orgId]);

  // #43: el Select solo ofrece estados seleccionables (Nuevo/En curso/Resuelto) +
  // el actual. «Cancelado» sale por el botón/diálogo; «En revisión» es tombstone.
  const validStatuses = useMemo(() => getSelectableTransitions(ticket.status), [ticket.status]);
  const showCancel = canCancel(ticket.status);

  const statusChanged = status !== ticket.status;
  const assigneeChanged = (assigneeId || '') !== (currentAssignee?.id ?? '');
  const hasChanges = statusChanged || assigneeChanged;

  const memberName = (id: string) => members.find((m) => m.user.id === id)?.user.name;

  /** Lo que se va a guardar, para mostrarlo junto a "Confirmar cambios" (mockup "Ficha"). */
  const pendingSummary = [
    statusChanged ? `Estado: ${STATUS_LABEL[ticket.status]} → ${STATUS_LABEL[status]}` : null,
    assigneeChanged
      ? `Responsable: ${currentAssignee?.name ?? 'Sin asignar'} → ${assigneeId ? memberName(assigneeId) ?? '…' : 'Sin asignar'}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleConfirm = async () => {
    if (!hasChanges || saving) return;

    const payload: UpdatePayload = {};
    if (statusChanged) payload.status = status;
    if (assigneeChanged) payload.assigneeId = assigneeId || null;

    setSaving(true);
    try {
      const res = await ticketService.update(ticket.id, payload);
      onUpdated(res.data);

      const parts: string[] = [];
      if (payload.status) parts.push(`Estado: ${STATUS_LABEL[payload.status]}`);
      if (payload.assigneeId !== undefined) {
        const name = payload.assigneeId ? memberName(payload.assigneeId) : undefined;
        parts.push(payload.assigneeId ? `Asignado: ${name}` : 'Sin asignar');
      }
      toast.success('Ticket actualizado', parts.join(' · '));
    } catch (err) {
      // H6: el ticket no tiene horas reales en su task → abrir el diálogo del gate
      // apuntando a ticket.task.id, en vez del toast genérico.
      // H8c: reabrir el ticket movería la task fuera de DONE; si está facturada → 409.
      // Bloqueo duro (sin escape): toast claro, la nota de crédito es H9.
      if (err instanceof ApiError && err.code === 'TASK_HOURS_BILLED') {
        toast.error('No se puede reabrir: ya está facturada', err.message);
        return;
      }
      // #44: resolver un ticket sin tipificar → abrir el diálogo de tipificación en
      // modo gate (en vez del toast genérico) y, al guardar, reintentar la resolución.
      if (err instanceof ApiError && err.code === 'TICKET_CLASSIFICATION_REQUIRED') {
        const d = (err.details || {}) as Record<string, unknown>;
        const missing = Array.isArray(d.missing)
          ? (d.missing.filter((m) => m === 'ticketType' || m === 'categoryConfig') as (
              | 'ticketType'
              | 'categoryConfig'
            )[])
          : [];
        setClassifyInfo({ missing, payload });
        setClassifyOpen(true);
        return;
      }
      if (err instanceof ApiError && err.code === 'WORK_HOURS_REQUIRED' && ticket.task?.id) {
        const d = (err.details || {}) as Record<string, unknown>;
        setGateInfo({
          taskId: (d.taskId as string) || ticket.task.id,
          targetStatus: (d.targetStatus as string) || 'IN_REVIEW',
          canCloseWithoutHours: !!d.canCloseWithoutHours,
          logHoursEndpoint: d.logHoursEndpoint as string | undefined,
          payload,
        });
        setGateOpen(true);
        return;
      }
      toast.error('Error', err instanceof ApiError ? err.message : 'No se pudo actualizar');
    } finally {
      setSaving(false);
    }
  };

  return {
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
    pendingSummary,
    handleConfirm,
    cancelOpen,
    setCancelOpen,
    gateOpen,
    setGateOpen,
    gateInfo,
    classifyOpen,
    setClassifyOpen,
    classifyInfo,
  };
}

export type TicketActions = ReturnType<typeof useTicketActions>;
