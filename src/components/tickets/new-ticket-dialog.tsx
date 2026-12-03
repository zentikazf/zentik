'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, ApiError } from '@/lib/api-client';
import { useOrg } from '@/providers/org-provider';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ticketService } from '@/services/ticket.service';
import { slaService } from '@/services/sla.service';
import { ticketTypeLabelFromAncestors } from '@/lib/ticket-type-path';
import { validateNewTicketDraft } from '@/lib/tickets-inbox';
import {
  CRITICALITY_LABEL,
  CRITICALITY_TEXT_CLASS,
  CRITICALITY_VALUES,
} from '@/lib/criticality';
import type { Criticality } from '@/lib/criticality';
import type { AvailableTicketType } from '@/types/sla.types';
import type { TicketDetail } from '@/types/ticket.types';

/**
 * "Nuevo ticket" del equipo (#80 E, D12): copia del diálogo de la bandeja de hoy (`_legacy/`), que conserva el
 * suyo hasta J. Mismo look y mismas reglas; las reglas viven en `validateNewTicketDraft`, con tests.
 */

interface CategoryConfig {
  id: string;
  name: string;
  criticality: Criticality;
}

/**
 * Borrador vacío del alta por staff (#48 T11).
 *
 * `category` (el enum legacy SUPPORT_REQUEST/NEW_DEVELOPMENT) NO está: quedó fijo
 * en `SUPPORT_REQUEST` (decisión 10 del dueño). `priority` tampoco: el campo
 * "Criticidad" escribe `criticality`; sin mandarla, el backend la deja en su
 * default (`MEDIUM`).
 */
const EMPTY_CREATE_FORM = {
  clientId: '',
  projectId: '',
  title: '',
  description: '',
  ticketTypeId: '',
  criticality: '' as '' | Criticality,
  categoryConfigId: '',
};

interface NewTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Botón que abre el diálogo. */
  trigger?: ReactNode;
  /** Después del alta: recargar lista, conteos, contadores y badge. */
  onCreated: (ticket: TicketDetail) => void | Promise<void>;
}

export function NewTicketDialog({ open, onOpenChange, trigger, onCreated }: NewTicketDialogProps) {
  const { orgId } = useOrg();
  const [creating, setCreating] = useState(false);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [clientProjects, setClientProjects] = useState<{ id: string; name: string }[]>([]);
  const [categoryConfigs, setCategoryConfigs] = useState<CategoryConfig[]>([]);
  // Tipos ofrecibles en el PROYECTO elegido (#48 T11), del endpoint de staff: no
  // filtra por `clientVisible`, el equipo ve todo el árbol.
  const [availableTypes, setAvailableTypes] = useState<AvailableTicketType[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [form, setForm] = useState(EMPTY_CREATE_FORM);

  // Se cargan al montar, como la bandeja de hoy: la validación depende de si la
  // org tiene categorías, y no puede correr antes de saberlo.
  useEffect(() => {
    if (!orgId) return;
    api
      .get(`/organizations/${orgId}/clients?limit=200`)
      .then((res) => {
        const list = (res.data as any)?.data || (Array.isArray(res.data) ? res.data : []);
        setClients(list);
      })
      .catch(() => {});
    api
      .get(`/organizations/${orgId}/ticket-categories`)
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : (res.data as any)?.data || [];
        setCategoryConfigs(list.filter((c: any) => c.isActive !== false));
      })
      .catch(() => {});
  }, [orgId]);

  useEffect(() => {
    if (form.clientId && form.clientId !== 'none') {
      api
        .get(`/organizations/${orgId}/projects?clientId=${form.clientId}`)
        .then((res) => {
          const list = Array.isArray(res.data) ? res.data : (res.data as any)?.data || [];
          setClientProjects(list);
        })
        .catch(() => setClientProjects([]));
    } else {
      setClientProjects([]);
    }
  }, [form.clientId, orgId]);

  /**
   * Tipos disponibles del proyecto elegido (#48 T11). Este efecto SOLO recarga la
   * lista: limpiar el tipo elegido lo hacen los `onValueChange` de cliente y
   * proyecto, porque el backend no valida disponibilidad por proyecto en el alta
   * por staff y un valor viejo se guardaría tal cual.
   */
  useEffect(() => {
    if (!orgId || !form.projectId) {
      setAvailableTypes([]);
      return;
    }
    let cancelled = false;
    setLoadingTypes(true);
    slaService
      .getAvailableTicketTypes(orgId, form.projectId)
      .then((res) => {
        if (cancelled) return;
        setAvailableTypes(res.data.types ?? []);
      })
      .catch(() => {
        if (!cancelled) setAvailableTypes([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingTypes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, form.projectId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    // #48 T11 / R8.3 — el ticket tiene que nacer TIPIFICABLE (candado de #44).
    const check = validateNewTicketDraft(form, {
      hasTypes: availableTypes.length > 0,
      hasCategories: categoryConfigs.length > 0,
    });
    if (!check.ok) {
      toast.error(check.title, check.message);
      return;
    }
    setCreating(true);
    try {
      const res = await ticketService.create(orgId, {
        clientId: form.clientId,
        projectId: form.projectId,
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        // Enum legacy fijo (decisión 10 del dueño). ⚠️ NO es inerte: decide el
        // prefijo del canal, la categoría del listado y si el ticket se replica a
        // Onnix (solo SUPPORT_REQUEST). Ver la bandeja de hoy.
        category: 'SUPPORT_REQUEST',
        ...(form.ticketTypeId && { ticketTypeId: form.ticketTypeId }),
        ...(form.criticality && { criticality: form.criticality }),
        ...(form.categoryConfigId && { categoryConfigId: form.categoryConfigId }),
      });
      const ticketNum = res.data.ticketNumber || res.data.id?.slice(-8).toUpperCase();
      toast.success('Ticket creado', `Ticket #${ticketNum} creado exitosamente`);
      onOpenChange(false);
      setForm(EMPTY_CREATE_FORM);
      await onCreated(res.data);
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'Error al crear el ticket');
    } finally {
      setCreating(false);
    }
  };

  return (
    // Cerrar el modal DESCARTA el borrador.
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setForm(EMPTY_CREATE_FORM);
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nuevo ticket</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-muted-foreground">Titulo</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Describe brevemente la solicitud"
              required
            />
          </div>
          <div className="space-y-2">
            <Label className="text-muted-foreground">Descripcion</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Detalla el problema o funcionalidad..."
              rows={3}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-muted-foreground">Cliente</Label>
              <Select
                value={form.clientId || 'none'}
                // Cambiar de cliente invalida proyecto Y tipo (#48 T11).
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    clientId: v === 'none' ? '' : v,
                    projectId: '',
                    ticketTypeId: '',
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar cliente" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Seleccionar...</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-muted-foreground">Proyecto</Label>
              <Select
                value={form.projectId || 'none'}
                // Cambiar de proyecto LIMPIA el tipo elegido: si no, Radix deja el
                // campo en blanco y el POST manda el tipo del proyecto anterior.
                onValueChange={(v) =>
                  setForm({ ...form, projectId: v === 'none' ? '' : v, ticketTypeId: '' })
                }
                disabled={!form.clientId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar proyecto" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Seleccionar...</SelectItem>
                  {clientProjects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* #48 T11 — "Tipo" es el árbol de tipos de solicitud. */}
            <div className="space-y-2">
              <Label className="text-muted-foreground">
                Tipo{availableTypes.length > 0 && <span className="ml-1 text-destructive">*</span>}
              </Label>
              <Select
                value={form.ticketTypeId || 'none'}
                onValueChange={(v) => setForm({ ...form, ticketTypeId: v === 'none' ? '' : v })}
                disabled={!form.projectId || loadingTypes || availableTypes.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      !form.projectId
                        ? 'Elegí un proyecto primero'
                        : loadingTypes
                          ? 'Cargando...'
                          : availableTypes.length === 0
                            ? 'Sin tipos disponibles'
                            : 'Seleccionar tipo'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Seleccionar...</SelectItem>
                  {/* Ancestros resueltos por el backend (#48 T4). */}
                  {availableTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {ticketTypeLabelFromAncestors(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Criticidad REAL (columna `criticality`). */}
            <div className="space-y-2">
              <Label className="text-muted-foreground">Criticidad</Label>
              <Select
                value={form.criticality || 'none'}
                onValueChange={(v) =>
                  setForm({ ...form, criticality: v === 'none' ? '' : (v as Criticality) })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Según la categoría interna" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Según la categoría interna</SelectItem>
                  {CRITICALITY_VALUES.map((c) => (
                    <SelectItem key={c} value={c}>
                      <span className={cn(CRITICALITY_TEXT_CLASS[c])}>{CRITICALITY_LABEL[c]}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {categoryConfigs.length > 0 && (
            <div className="space-y-2">
              <Label className="text-muted-foreground">
                Categoria interna <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.categoryConfigId || 'none'}
                onValueChange={(v) => setForm({ ...form, categoryConfigId: v === 'none' ? '' : v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Seleccionar...</SelectItem>
                  {categoryConfigs.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} —{' '}
                      <span className={cn('text-xs', CRITICALITY_TEXT_CLASS[c.criticality])}>
                        {CRITICALITY_LABEL[c.criticality]}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Tipo y categoría interna son lo que el candado de tipificación exige para poder
                resolver el ticket. Si elegís una criticidad, manda esa; si no, la de la categoría.
              </p>
            </div>
          )}
          {/* Sin catálogo no se puede exigir la categoría (dejaría el alta bloqueada),
              pero el ticket va a nacer condenado al 409 del candado (#44): se avisa. */}
          {categoryConfigs.length === 0 && (
            <p className="rounded-lg border border-warning/40 bg-warning/5 p-2.5 text-[11px] text-muted-foreground">
              La organización no tiene categorías internas. El ticket se va a crear, pero no se
              va a poder resolver hasta tipificarlo.{' '}
              <Link href="/settings/sla/categorias-internas" className="text-primary hover:underline">
                Creá la primera
              </Link>
              .
            </p>
          )}
          <Button type="submit" className="w-full" disabled={creating}>
            {creating ? 'Creando...' : 'Crear ticket'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
