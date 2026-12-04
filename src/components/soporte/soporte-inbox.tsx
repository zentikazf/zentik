'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError, getToken } from '@/lib/api-client';
import { businessDayKey } from '@/lib/business-time';
import { cn } from '@/lib/utils';
import { useOrg } from '@/providers/org-provider';
import { toast } from '@/hooks/use-toast';
import { usePermissions } from '@/hooks/use-permissions';
import { ticketService } from '@/services/ticket.service';
import { useBadgeStore } from '@/stores/use-badge-store';
import { useTicketsSocket } from '@/hooks/use-tickets-socket';
import {
  useTicketsFilters,
  buildBackendQuery,
  emptyFilters,
  INBOX_COOKIE_KEY,
  type StatusTab,
} from '@/hooks/use-tickets-filters';
import {
  counterFilterPatch,
  countersFiltered,
  countersFailure,
  countersQuery,
  createDebouncer,
  hasListFilters,
  statsAfterFailure,
  tabChangePatch,
  type CounterKey,
  type KeyedStats,
} from '@/lib/tickets-inbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { TicketCounters, TicketListItem } from '@/types/ticket.types';
import { InboxHeader } from './inbox-header';
import { InboxFilters } from './inbox-filters';
import { InboxEmpty, InboxFooter, InboxSearch, InboxTabs, NewTicketsButton } from './inbox-parts';
import { TicketRow, TicketRowSkeleton } from './ticket-row';
import { SOFT } from './soporte-atoms';
import { InboxCounters } from './inbox-counters';
import { TicketPane } from './ticket-pane';

const DEFAULT_PAGE_SIZE = 15;
const POLL_INTERVAL_MS = 60000;
/** Reintento de los contadores después de un error que no es 403 (B2). */
const COUNTERS_RETRY_MS = 30000;
/** Una ráfaga de eventos en vivo es un solo pedido (R4.9, O1). */
const LIVE_WAIT_MS = 300;
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
/** Misma clave y valores que el panel de hoy: la preferencia de expandir se comparte (R3.5). */
const PANEL_WIDTH_KEY = 'zentik:ticket-panel-width'; // 'standard' | 'expanded'

/** Desde `lg` la bandeja y el ticket van lado a lado; más angosto, el ticket ocupa toda la pantalla (R2.1). */
function useIsWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return wide;
}

/**
 * Bandeja de Soporte (#80 fase 1): la experiencia del mockup v2 sobre el stack de hoy. Misma URL, mismos filtros
 * en la URL y la cookie (`useTicketsFilters`), mismo socket y modo respaldo que la bandeja de `_legacy/`.
 */
export function SoporteInbox() {
  const { orgId } = useOrg();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Cupo 1: `manage:projects`, el mismo permiso de las pestañas de la sección (S3).
  const tier1 = usePermissions().hasPermission('manage:projects');
  // Cookie propia: la bandeja de hoy no hereda los filtros de los contadores si se apaga el interruptor (B1).
  const { filters, filtersKey, applyFilters } = useTicketsFilters({ cookieKey: INBOX_COOKIE_KEY });
  const activeTab = filters.status;

  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [stats, setStats] = useState<KeyedStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [hasNewTickets, setHasNewTickets] = useState(false);
  // Contadores (R4): `null` mientras cargan. Un 403 los esconde para siempre (R4.11); otro error, mientras falle (B2).
  const [counters, setCounters] = useState<TicketCounters | null>(null);
  const [countersForbidden, setCountersForbidden] = useState(false);
  const [countersFailures, setCountersFailures] = useState(0);
  // Reloj de la bandeja: el chip de SLA y la hora de la fila se recalculan cada minuto.
  const [now, setNow] = useState(() => new Date());

  const listRef = useRef<HTMLDivElement>(null);
  const panelTicketId = searchParams.get('ticket');
  const panelOpen = searchParams.get('panel') === 'open' && !!panelTicketId;

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  // ─── Panel del ticket en la URL (independiente de los filtros) ────────────
  const syncPanelUrl = useCallback(
    (next: { ticket: string | null; panel: 'open' | null }) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.ticket) params.set('ticket', next.ticket);
      else params.delete('ticket');
      if (next.panel) params.set('panel', next.panel);
      else params.delete('panel');
      router.replace(`/tickets${params.toString() ? `?${params}` : ''}`, { scroll: false });
    },
    [router, searchParams],
  );
  const openTicket = useCallback(
    (ticketId: string) => syncPanelUrl({ ticket: ticketId, panel: 'open' }),
    [syncPanelUrl],
  );
  const closeTicket = useCallback(() => syncPanelUrl({ ticket: null, panel: null }), [syncPanelUrl]);

  // Expandido: recordado en localStorage como hoy. En el celular no aplica: el ticket ya ocupa toda la pantalla.
  const isWide = useIsWide();
  const [expandedPref, setExpandedPref] = useState(false);
  useEffect(() => {
    try {
      setExpandedPref(localStorage.getItem(PANEL_WIDTH_KEY) === 'expanded');
    } catch {
      // Sin localStorage (modo privado estricto): queda acoplado.
    }
  }, []);
  const toggleExpanded = useCallback(() => {
    setExpandedPref((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PANEL_WIDTH_KEY, next ? 'expanded' : 'standard');
      } catch {
        // La preferencia no se guarda, pero el cambio se ve igual.
      }
      return next;
    });
  }, []);
  const expanded = panelOpen && isWide && expandedPref;

  // ─── Pedidos ──────────────────────────────────────────────────────────────
  // En Resuelto el orden por defecto es resolvedAt desc; si el usuario eligió otro, se respeta.
  const effectiveSort = useMemo(() => {
    if (filters.sortBy) return { sortBy: filters.sortBy, sortOrder: filters.sortOrder ?? 'desc' };
    if (activeTab === 'RESOLVED') return { sortBy: 'resolvedAt' as const, sortOrder: 'desc' as const };
    return undefined;
  }, [filters.sortBy, filters.sortOrder, activeTab]);

  // Lo que devuelve el backend es lo que se muestra: sin el filtro del navegador de la bandeja de hoy (D14).
  const backendQuery = useMemo(
    () => ({ ...buildBackendQuery(filters), ...(effectiveSort ?? {}), limit: pageSize }),
    [filters, effectiveSort, pageSize],
  );

  // Si los filtros cambian rápido, una respuesta vieja no pisa a la nueva: la lista y los contadores tienen que
  // coincidir (R4.7).
  const listSeq = useRef(0);
  const countersSeq = useRef(0);
  const statsSeq = useRef(0);

  const loadTickets = useCallback(
    async (targetPage = 1) => {
      if (!orgId) return;
      const seq = ++listSeq.current;
      try {
        const res = await ticketService.list(orgId, { ...backendQuery, page: targetPage });
        if (seq !== listSeq.current) return;
        setTickets(res.data.data);
        setTotal(res.data.meta.total);
        setTotalPages(res.data.meta.totalPages);
        setPage(res.data.meta.page);
        setHasNewTickets(false);
      } catch (err) {
        if (err instanceof ApiError && err.statusCode === 404) {
          setTickets([]);
          setTotal(0);
          setTotalPages(0);
        } else {
          toast.error('Error', err instanceof ApiError ? err.message : 'Error al cargar tickets');
        }
      } finally {
        if (seq === listSeq.current) setLoading(false);
      }
    },
    [orgId, backendQuery],
  );

  // Un solo pedido trae los cinco contadores (R4.10), con los filtros de la lista salvo estado y orden (R4.4).
  // Las pestañas cuentan con esos mismos filtros (S5): cambiar solo de pestaña no vuelve a pedir ninguno de los dos.
  const countersParams = useMemo(() => countersQuery(filters), [filters]);
  const countersKey = JSON.stringify(countersParams);

  const loadStats = useCallback(async () => {
    if (!orgId) return;
    const seq = ++statsSeq.current;
    const key = `${orgId}|${countersKey}`;
    try {
      const res = await ticketService.stats(orgId, countersParams);
      if (seq !== statsSeq.current) return;
      setStats({ key, data: res.data });
    } catch {
      // Los conteos de las pestañas son secundarios: la lista sigue. Con otros filtros, sin número; si no, los últimos.
      if (seq === statsSeq.current) setStats((last) => statsAfterFailure(last, key));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, countersKey]);

  const loadCounters = useCallback(async () => {
    if (!orgId || countersForbidden) return;
    const seq = ++countersSeq.current;
    try {
      const res = await ticketService.counters(orgId, countersParams);
      if (seq !== countersSeq.current) return;
      setCounters(res.data);
      setCountersFailures(0);
    } catch (err) {
      if (seq !== countersSeq.current) return;
      // La bandeja sigue sin el bloque (R4.11). Un 403 no cambia; otro error se vuelve a pedir (B2).
      if (countersFailure(err instanceof ApiError ? err.statusCode : undefined) === 'forbidden') {
        setCountersForbidden(true);
      } else {
        setCountersFailures((n) => n + 1);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, countersKey, countersForbidden]);

  // Cualquier cambio de filtro o de cantidad por página vuelve a la página 1 (como hoy, sin `page` en la URL).
  useEffect(() => {
    if (!orgId) return;
    setLoading(true);
    setPage(1);
    loadTickets(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, filtersKey, pageSize]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Los contadores ignoran estado, orden y página: cambiar de pestaña no los vuelve a pedir.
  useEffect(() => {
    loadCounters();
  }, [loadCounters]);

  // Mientras fallen (no 403), además de los eventos, el modo respaldo y los cambios de filtro, se reintenta solo.
  useEffect(() => {
    if (countersFailures === 0) return;
    const id = setTimeout(() => loadCounters(), COUNTERS_RETRY_MS);
    return () => clearTimeout(id);
  }, [countersFailures, loadCounters]);

  const handlePageChange = useCallback(
    (target: number) => {
      setLoading(true);
      loadTickets(target);
      listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [loadTickets],
  );

  // ─── En vivo ──────────────────────────────────────────────────────────────
  // Las funciones de recarga cambian con los filtros y la página: el debouncer llama siempre a las últimas.
  const pageRef = useRef(page);
  pageRef.current = page;
  const liveRef = useRef({ loadTickets, loadStats, loadCounters });
  liveRef.current = { loadTickets, loadStats, loadCounters };
  const listDirtyRef = useRef(false);
  const [live] = useState(() =>
    createDebouncer(() => {
      const { loadTickets: reloadList, loadStats: reloadStats, loadCounters: reloadCounters } = liveRef.current;
      reloadStats();
      reloadCounters();
      if (listDirtyRef.current) {
        listDirtyRef.current = false;
        reloadList(pageRef.current);
      }
    }, LIVE_WAIT_MS),
  );
  useEffect(() => () => live.cancel(), [live]);
  const refreshLive = useCallback(
    (reloadList: boolean) => {
      if (reloadList) listDirtyRef.current = true;
      live.trigger();
    },
    [live],
  );

  const { status: wsStatus, shouldFallbackPoll } = useTicketsSocket(orgId, {
    'ticket:updated': (payload) => {
      if (payload.status) {
        // Patch en el lugar: no se mueve la página.
        setTickets((prev) =>
          prev.map((t) =>
            t.id === payload.ticketId ? { ...t, status: payload.status as TicketListItem['status'] } : t,
          ),
        );
        refreshLive(false);
      } else {
        // Sin estado (kanban, cliente reactivado): se recarga la página actual (O6).
        refreshLive(true);
      }
    },
    // Un alta o un cierre no recargan la página: se enciende "Nuevos tickets".
    'ticket:created': () => {
      setHasNewTickets(true);
      refreshLive(false);
    },
    'ticket:closed': () => {
      setHasNewTickets(true);
      refreshLive(false);
    },
    // El payload no trae la asignación completa: se recarga la página actual para el avatar.
    'ticket:assigned': () => refreshLive(true),
  });

  // Modo respaldo: el socket lleva más de 30 s caído → recarga la página actual cada 60 s.
  useEffect(() => {
    if (!shouldFallbackPoll || !orgId) return;
    const interval = setInterval(() => {
      loadTickets(pageRef.current);
      loadStats();
      loadCounters();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [shouldFallbackPoll, orgId, loadTickets, loadStats, loadCounters]);

  // Después de una acción propia (crear, guardar, cancelar, reclasificar): la página actual, los conteos y el
  // badge "Soporte" del menú (#20).
  const afterOwnAction = useCallback(() => {
    loadTickets(pageRef.current);
    loadStats();
    loadCounters();
    if (orgId) useBadgeStore.getState().refetch('tickets', orgId);
  }, [loadTickets, loadStats, loadCounters, orgId]);

  // ─── Acciones de la bandeja ───────────────────────────────────────────────
  // Cambia solo la pestaña: asesor y asignación quedan, visibles en los chips.
  const handleTabChange = (tab: StatusTab) => applyFilters(tabChangePatch(tab));

  const handleSortChange = (value: string) => {
    if (value === 'overshoot_desc') applyFilters({ sortBy: 'overshoot', sortOrder: 'desc' });
    else applyFilters({ sortBy: 'resolvedAt', sortOrder: 'desc' });
  };

  // Clic en un contador: vista "Abiertos" con su filtro; el segundo clic lo quita (R4.6).
  const handleCounter = (key: CounterKey) => applyFilters(counterFilterPatch(filters, key));

  // "Limpiar filtros" deja la pestaña activa (D15).
  const clearFilters = () => applyFilters(emptyFilters(activeTab));

  const handleExportCsv = useCallback(async () => {
    if (!orgId || exporting) return;
    setExporting(true);
    try {
      // Los mismos filtros de la lista, sin página ni cantidad.
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(buildBackendQuery(filters))) {
        if (v !== undefined && v !== '') params.append(k, String(v));
      }
      const qs = params.toString();
      const url = `${API_URL}/api/v1/organizations/${orgId}/tickets/export-csv${qs ? `?${qs}` : ''}`;
      const token = getToken();
      const res = await fetch(url, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) {
        if (res.status === 403) toast.error('Sin permisos', 'No tenés permiso para exportar tickets');
        else toast.error('Error', `No se pudo exportar (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      const filename = `tickets-${businessDayKey()}.csv`;
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objUrl);
      toast.success('Descarga iniciada', `${filename}`);
    } catch (err) {
      toast.error('Error', err instanceof Error ? err.message : 'No se pudo exportar');
    } finally {
      setExporting(false);
    }
  }, [orgId, filters, exporting]);

  const filtered = hasListFilters(filters);
  const showSkeleton = loading && tickets.length === 0;

  // Cupo 1 (S2): el encabezado con las pestañas de la sección va arriba, a lo ancho y en el mismo lugar que en
  // Resumen y Horas del equipo; la bandeja y el ticket, debajo en una tarjeta (board Soporte). Cupo 2: como hoy.
  const header = (
    <InboxHeader
      wsStatus={wsStatus}
      shouldFallbackPoll={shouldFallbackPoll}
      isResolvedTab={activeTab === 'RESOLVED'}
      exporting={exporting}
      onExportCsv={handleExportCsv}
      onShowAll={() => handleTabChange('all')}
      onCreated={afterOwnAction}
    />
  );

  return (
    // Ocupa todo el alto del área de contenido: anula el padding del layout del dashboard.
    <div className="-m-4 flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col sm:-m-6 md:h-dvh lg:-m-8">
      {/* El mismo padding del layout: el título y las pestañas quedan donde están en las otras dos pestañas. */}
      {tier1 && <div className="shrink-0 px-4 pb-6 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">{header}</div>}
      <div
        className={cn(
          'flex min-h-0 flex-1',
          tier1 && 'mx-4 mb-4 overflow-hidden rounded-xl border border-border sm:mx-6 sm:mb-6 lg:mx-8 lg:mb-8',
        )}
      >
        <section
          aria-label="Bandeja de soporte"
          className={cn(
            'flex min-h-0 w-full min-w-0 flex-col bg-background lg:w-[540px] lg:shrink-0 lg:border-r lg:border-border',
            expanded && 'lg:hidden',
          )}
        >
          <header className="shrink-0 space-y-3 px-4 pb-3 pt-4">
            {!tier1 && header}
            <InboxTabs active={activeTab} stats={stats?.data ?? null} onChange={handleTabChange} />
            {!countersForbidden && countersFailures === 0 && (
              <InboxCounters
                counters={counters}
                filters={filters}
                filtered={countersFiltered(filters)}
                onSelect={handleCounter}
              />
            )}
            <InboxFilters filters={filters} onApply={applyFilters}>
              <InboxSearch value={filters.search} onChange={(search) => applyFilters({ search })} />
              {activeTab === 'RESOLVED' && (
                <Select
                  value={effectiveSort?.sortBy === 'overshoot' ? 'overshoot_desc' : 'resolvedAt_desc'}
                  onValueChange={handleSortChange}
                >
                  <SelectTrigger className="h-9 w-40 shrink-0 text-xs" aria-label="Orden">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="resolvedAt_desc">Más recientes</SelectItem>
                    <SelectItem value="overshoot_desc">Peor overshoot</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </InboxFilters>
          </header>

          {/* Con un período de ingreso la lista no es "todo": el aviso no aplica (enlaces del Resumen). */}
          {activeTab === 'all' && !filters.createdFrom && !filters.createdTo && (
            <div className={cn('mx-4 mb-3 shrink-0 rounded-md px-3 py-2 text-xs', SOFT.warning)}>
              Vista completa — incluye tickets de todos los estados (cerrados y resueltos antiguos también).
            </div>
          )}
          {hasNewTickets && <NewTicketsButton onClick={() => loadTickets(1)} />}

          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto border-t border-border" aria-busy={loading}>
            {showSkeleton ? (
              Array.from({ length: 5 }).map((_, i) => <TicketRowSkeleton key={i} />)
            ) : tickets.length === 0 ? (
              <InboxEmpty tab={activeTab} hasFilters={filtered} onClear={clearFilters} />
            ) : (
              tickets.map((t) => (
                <TicketRow
                  key={t.id}
                  ticket={t}
                  tab={activeTab}
                  selected={panelOpen && panelTicketId === t.id}
                  now={now}
                  onOpen={openTicket}
                />
              ))
            )}
          </div>
          <InboxFooter
            page={page}
            totalPages={totalPages}
            total={total}
            limit={pageSize}
            onPageChange={handlePageChange}
            onPageSizeChange={setPageSize}
          />
        </section>

        {panelOpen && panelTicketId ? (
          <TicketPane
            key={panelTicketId}
            ticketId={panelTicketId}
            expanded={expanded}
            onToggleExpanded={toggleExpanded}
            onClose={closeTicket}
            onTicketUpdated={afterOwnAction}
          />
        ) : (
          <div className="hidden min-w-0 flex-1 items-center justify-center p-8 text-center lg:flex">
            <p className="max-w-xs text-sm text-muted-foreground">Elegí un ticket de la bandeja para verlo acá.</p>
          </div>
        )}
      </div>
    </div>
  );
}
