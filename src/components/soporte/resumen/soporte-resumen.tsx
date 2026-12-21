'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BarChart3, Plus, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { NewTicketDialog } from '@/components/tickets/new-ticket-dialog';
import { InboxCounters } from '@/components/soporte/inbox-counters';
import { SoporteSectionHeader } from '@/components/soporte/soporte-section-header';
import { ApiError, getToken } from '@/lib/api-client';
import { businessDayKey } from '@/lib/business-time';
import { emptyFilters } from '@/lib/tickets-filters';
import { countersFailure } from '@/lib/tickets-inbox';
import { cn } from '@/lib/utils';
import {
  dailyCsvPath,
  drill,
  parseResumenParams,
  resumenSearch,
  summaryQuery,
  ticketsCsvPath,
  updatedLabel,
  type ResumenFilters,
} from '@/lib/support-summary';
import { toast } from '@/hooks/use-toast';
import { useOrg } from '@/providers/org-provider';
import { ticketService, type TicketsSummary } from '@/services/ticket.service';
import { useBadgeStore } from '@/stores/use-badge-store';
import type { TicketCounters } from '@/types/ticket.types';
import { ResumenFiltersBar, type CsvKind } from './resumen-filters';
import { DailyChart, SEGMENT_LABELS, SegmentSwatch } from './resumen-chart';
import { ByAssignee, ByClient, CardHead, ResumenKpis, StatusStrip } from './resumen-parts';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
/** Reintento de los contadores de abiertos después de un error que no es 403 (B2). */
const COUNTERS_RETRY_MS = 30000;
/** Los contadores de abiertos no aplican los filtros del Resumen (2A): ninguno queda marcado. */
const NO_FILTERS = emptyFilters('all');

/** La tele LG (webOS 5/6, Chromium < 84) ignora `gap` en flex; con `.no-flex-gap`, globals.css separa con márgenes. */
function flexGapUnsupported(): boolean {
  const probe = document.createElement('div');
  probe.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute';
  probe.appendChild(document.createElement('div'));
  probe.appendChild(document.createElement('div'));
  document.body.appendChild(probe);
  const unsupported = probe.scrollHeight !== 1;
  document.body.removeChild(probe);
  return unsupported;
}

/**
 * Soporte › Resumen (S6, cupo 1): los números del período de ingreso con sus filtros. El estado vive en la URL
 * de esta página, con los nombres de parámetro de la bandeja; cada número abre la bandeja filtrada (FC5).
 */
export function SoporteResumen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { orgId } = useOrg();
  const search = searchParams.toString();
  const filters = useMemo(() => parseResumenParams(new URLSearchParams(search), businessDayKey()), [search]);

  const applyFilters = useCallback(
    (patch: Partial<ResumenFilters>) =>
      router.replace(`/tickets/resumen?${resumenSearch({ ...filters, ...patch })}`, { scroll: false }),
    [router, filters],
  );

  const [summary, setSummary] = useState<TicketsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Hora del último pedido que salió bien: es lo que dice "Actualizado".
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showCreate, setShowCreate] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [noFlexGap, setNoFlexGap] = useState(false);
  useEffect(() => setNoFlexGap(flexGapUnsupported()), []);

  useEffect(() => {
    if (!orgId) return;
    // Si los filtros cambian antes de que llegue la respuesta, la vieja no pisa a la nueva.
    let stale = false;
    setLoading(true);
    setError(null);
    ticketService
      .summary(orgId, summaryQuery(filters))
      .then((res) => {
        if (stale) return;
        setSummary(res.data);
        setUpdatedAt(new Date());
      })
      .catch((err) => {
        if (stale) return;
        // Un fallo de red llega como TypeError de fetch, no como ApiError.
        setSummary(null);
        setError(err instanceof ApiError ? err.message : 'No se pudo cargar el resumen');
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [orgId, filters, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  // Tickets abiertos ahora (dueño, 2026-12-21: 1A, 2A), sin los filtros del Resumen. `null` mientras cargan. Un 403
  // los esconde para siempre (R4.11); otro error, mientras falle, y se vuelven a pedir solos (B2).
  const [counters, setCounters] = useState<TicketCounters | null>(null);
  const [countersError, setCountersError] = useState<'forbidden' | 'retry' | null>(null);
  const [countersAttempt, setCountersAttempt] = useState(0);
  const countersForbidden = countersError === 'forbidden';

  useEffect(() => {
    if (!orgId || countersForbidden) return;
    let stale = false;
    ticketService
      .counters(orgId)
      .then((res) => {
        if (stale) return;
        setCounters(res.data);
        setCountersError(null);
      })
      .catch((err) => {
        if (!stale) setCountersError(countersFailure(err instanceof ApiError ? err.statusCode : undefined));
      });
    return () => {
      stale = true;
    };
  }, [orgId, reloadKey, countersAttempt, countersForbidden]);

  useEffect(() => {
    if (countersError !== 'retry') return;
    const id = setTimeout(() => setCountersAttempt((n) => n + 1), COUNTERS_RETRY_MS);
    return () => clearTimeout(id);
  }, [countersError, countersAttempt]);

  // Después del alta: el resumen y el badge "Soporte" del menú (#20).
  const afterCreate = () => {
    reload();
    useBadgeStore.getState().refetch('tickets', orgId);
  };

  // El CSV lo arma el backend. `fetch` directo porque `api.get` siempre hace `.json()`.
  const handleExport = async (kind: CsvKind) => {
    if (!orgId || exporting) return;
    setExporting(true);
    const path = kind === 'tickets' ? ticketsCsvPath(orgId, filters) : dailyCsvPath(orgId, filters);
    const fallbackName = `${kind === 'tickets' ? 'tickets' : 'tickets-por-dia'}_${filters.createdFrom}_${filters.createdTo}.csv`;
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/api/v1${path}`, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) {
        if (res.status === 403) {
          toast.error('Sin permisos', 'No tenés permiso para exportar tickets');
          return;
        }
        const body: { error?: { message?: string | string[] } } | null = await res.json().catch(() => null);
        toast.error('Error', body?.error?.message ? String(body.error.message) : `No se pudo exportar (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      // Entre dominios el navegador solo deja leer el header si el backend lo expone; si no, el nombre es el mismo.
      const filename = res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objUrl);
      toast.success('Descarga iniciada', filename);
    } catch (err) {
      toast.error('Error', err instanceof Error ? err.message : 'No se pudo exportar');
    } finally {
      setExporting(false);
    }
  };

  return (
    // `resumen-compat`: colores en hex para navegadores sin oklch() (globals.css).
    <div className={cn('resumen-compat space-y-6', noFlexGap && 'no-flex-gap')}>
      <SoporteSectionHeader
        active="resumen"
        meta={updatedAt && <span className="font-mono text-xs text-muted-foreground">{updatedLabel(updatedAt)}</span>}
        actions={
          <NewTicketDialog
            open={showCreate}
            onOpenChange={setShowCreate}
            onCreated={afterCreate}
            trigger={
              <Button size="sm" className="h-9 gap-1.5">
                <Plus className="h-4 w-4" /> Nuevo ticket
              </Button>
            }
          />
        }
      />

      {/* Arriba de los filtros: estos números no dependen de ellos. */}
      {countersError === null && (
        <section aria-labelledby="resumen-abiertos" className="space-y-2">
          <h2 id="resumen-abiertos" className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Abiertos ahora
          </h2>
          <InboxCounters
            counters={counters}
            filters={NO_FILTERS}
            filtered={false}
            onSelect={(key) => router.push(drill.openCounter(key))}
          />
        </section>
      )}

      <ResumenFiltersBar
        filters={filters}
        onApply={applyFilters}
        totals={summary?.totals ?? null}
        exporting={exporting}
        onExport={handleExport}
      />

      {loading && !summary ? (
        <ResumenSkeleton />
      ) : error ? (
        <div role="alert" className="flex flex-col items-center rounded-xl border border-border bg-card py-16 text-center">
          <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/50" aria-hidden />
          <p className="text-destructive">{error}</p>
          <Button variant="outline" size="sm" className="mt-4 gap-1.5" onClick={reload}>
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> Reintentar
          </Button>
        </div>
      ) : !summary ? null : summary.totals.created === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-border bg-card py-16 text-center">
          <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/50" aria-hidden />
          <p className="text-muted-foreground">No ingresaron tickets en este período.</p>
        </div>
      ) : (
        // Mientras llega el período nuevo queda el anterior, atenuado.
        <div aria-busy={loading} className={cn('space-y-6 transition-opacity', loading && 'opacity-60')}>
          <ResumenKpis summary={summary} filters={filters} />

          <section aria-labelledby="resumen-por-dia" className="rounded-xl border border-border bg-card p-4">
            <CardHead id="resumen-por-dia" title="Ingresos por día" hint="Clic en un día para verlo en Soporte">
              <div className="ml-auto flex items-center gap-4 text-xs text-muted-foreground">
                {SEGMENT_LABELS.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1.5">
                    <SegmentSwatch segment={s.key} />
                    {s.label}
                  </span>
                ))}
              </div>
            </CardHead>
            <DailyChart days={summary.byDay} filters={filters} />
            <StatusStrip byStatus={summary.byStatus} filters={filters} />
          </section>

          {/* Lado a lado desde xl: más angosto, la tabla "Por asesor" no entra y las barras quedan sin largo. */}
          <div className="grid gap-4 xl:grid-cols-2">
            <ByClient byClient={summary.byClient} filters={filters} />
            <ByAssignee byAssignee={summary.byAssignee} filters={filters} />
          </div>
        </div>
      )}
    </div>
  );
}

function ResumenSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}
