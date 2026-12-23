'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError, getToken } from '@/lib/api-client';
import { businessDayKey } from '@/lib/business-time';
import {
  dailyCsvPath,
  parseResumenParams,
  resumenSearch,
  summaryQuery,
  ticketsCsvPath,
  type ResumenFilters,
} from '@/lib/support-summary';
import { countersFailure } from '@/lib/tickets-inbox';
import { toast } from '@/hooks/use-toast';
import { useOrg } from '@/providers/org-provider';
import { ticketService, type TicketsSummary } from '@/services/ticket.service';
import { useBadgeStore } from '@/stores/use-badge-store';
import type { TicketCounters } from '@/types/ticket.types';

// Los datos del Resumen de Soporte, iguales a los de `components/soporte/resumen/soporte-resumen.tsx`, que los
// pide dentro del componente. Cuando la página vieja se retire, queda solo esta copia.

export const RESUMEN_PATH = '/tickets/resumen-tv';
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
/** Reintento de los contadores de abiertos después de un error que no es 403. */
const COUNTERS_RETRY_MS = 30000;

export type CsvKind = 'tickets' | 'daily';

export function useResumen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { orgId } = useOrg();
  const search = searchParams.toString();
  const filters = useMemo(() => parseResumenParams(new URLSearchParams(search), businessDayKey()), [search]);

  const applyFilters = useCallback(
    (patch: Partial<ResumenFilters>) =>
      router.replace(`${RESUMEN_PATH}?${resumenSearch({ ...filters, ...patch })}`, { scroll: false }),
    [router, filters],
  );

  const [summary, setSummary] = useState<TicketsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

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

  // Abiertos y Asignados de ahora, sin los filtros. Un 403 los esconde; otro error se reintenta.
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

  // Después del alta: el resumen y el badge "Soporte" del menú.
  const afterCreate = () => {
    reload();
    useBadgeStore.getState().refetch('tickets', orgId);
  };

  const [exporting, setExporting] = useState(false);
  // El CSV lo arma el backend. `fetch` directo porque `api.get` siempre hace `.json()`.
  const exportCsv = async (kind: CsvKind) => {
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

  return {
    filters,
    applyFilters,
    summary,
    loading,
    error,
    updatedAt,
    reload,
    /** `null` mientras cargan o si fallan; `undefined` si el rol no los ve. */
    open: countersForbidden ? undefined : countersError ? null : counters,
    afterCreate,
    exporting,
    exportCsv,
  };
}
