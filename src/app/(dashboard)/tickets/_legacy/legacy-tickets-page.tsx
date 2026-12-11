'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  CheckCircle2,
  CircleDot,
  Clock,
  Download,
  Filter,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  TicketIcon,
  Wifi,
  WifiOff,
  Eye,
  XCircle,
} from 'lucide-react';
import { api, ApiError, getToken } from '@/lib/api-client';
import { businessDayKey } from '@/lib/business-time';
import { useOrg } from '@/providers/org-provider';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ticketService } from '@/services/ticket.service';
import { slaService } from '@/services/sla.service';
import { ticketTypeLabelFromAncestors } from '@/lib/ticket-type-path';
import { useBadgeStore } from '@/stores/use-badge-store';
import { useTicketsSocket } from '@/hooks/use-tickets-socket';
import { TicketSidePanel } from '@/components/tickets/ticket-side-panel';
import { TicketsFacetsPanel, countActiveFacets } from '@/components/tickets/tickets-facets-panel';
import { TicketsPagination } from '@/components/tickets/tickets-pagination';
import { OnnixSyncButton } from '@/components/tickets/onnix-sync-button';
import { SlaBadge } from '@/components/tickets/ticket-resolved-badges';
import { CriticalityBadge } from '@/components/tickets/criticality-badge';
import { STATUS_BADGE, STATUS_DOT, KANBAN_STATUS_LABEL, ticketStatusLabel } from '@/components/tickets/ticket-status-machine';
import {
  useTicketsFilters,
  buildBackendQuery,
  withoutCreatedPeriod,
  type StatusTab,
} from '@/hooks/use-tickets-filters';
import { SoporteSectionTabs } from '@/components/soporte/soporte-section-tabs';
import { humanizeDelta, diffMin } from '@/lib/format/humanize-delta';
import {
  CRITICALITY_LABEL,
  CRITICALITY_TEXT_CLASS,
  CRITICALITY_VALUES,
  criticalityStyle,
} from '@/lib/criticality';
import type { Criticality } from '@/lib/criticality';
import type { AvailableTicketType } from '@/types/sla.types';
import type { TicketListItem, TicketStats } from '@/types/ticket.types';

interface CategoryConfig {
  id: string;
  name: string;
  criticality: Criticality;
}

// #43: labels alineados con la fuente única (STATUS_LABEL). «Cancelados» (CLOSED)
// es un tab vivo; «En revisión» queda como tombstone (se filtra si count=0, ver
// visibleTabs). Los dotColor espejan STATUS_DOT.
const tabConfig: { value: StatusTab; label: string; icon: React.ElementType; dotColor: string }[] = [
  { value: 'OPEN', label: 'Nuevo', icon: CircleDot, dotColor: 'bg-destructive' },
  { value: 'IN_PROGRESS', label: 'En curso', icon: Loader2, dotColor: 'bg-warning' },
  // esperando-cliente: se muestra si tiene tickets o está activo (ver visibleTabs).
  { value: 'WAITING_CLIENT', label: 'Esperando al cliente', icon: Clock, dotColor: STATUS_DOT.WAITING_CLIENT },
  { value: 'IN_REVIEW', label: 'En revisión', icon: Eye, dotColor: 'bg-info' },
  { value: 'RESOLVED', label: 'Resuelto', icon: CheckCircle2, dotColor: 'bg-success' },
  { value: 'CLOSED', label: 'Cancelados', icon: XCircle, dotColor: 'bg-muted-foreground' },
];

const categoryLabelMap: Record<string, string> = {
  SUPPORT_REQUEST: 'Soporte',
  NEW_DEVELOPMENT: 'Desarrollo',
};

/**
 * Borrador vacío del alta por staff (#48 T11).
 *
 * `category` (el enum legacy SUPPORT_REQUEST/NEW_DEVELOPMENT) NO está: quedó fijo
 * en `SUPPORT_REQUEST` (decisión 10 del dueño). Lo elegía un campo que también se
 * llamaba "Tipo", y esa era la fuente del malentendido: la etiqueta "Tipo" ahora
 * es del árbol de tipos de solicitud.
 *
 * `priority` tampoco está: la columna existe pero la UI ya no la lee como eje
 * propio — el badge resuelve `criticality || categoryConfig.criticality ||
 * priority`, o sea que `priority` es el fallback histórico de la criticidad. El
 * campo que decía "Criticidad" escribía `priority`; ahora escribe `criticality`,
 * que es lo que el usuario creía estar eligiendo. Sin mandarla, el backend la
 * deja en su default (`MEDIUM`).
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

const DEFAULT_PAGE_SIZE = 15;
const POLL_INTERVAL_MS = 60000;

// API base URL para el endpoint de export CSV (necesario para construir
// la URL absoluta + auth headers fuera del json client).
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function TicketsPage() {
  const { orgId } = useOrg();
  const router = useRouter();
  const searchParams = useSearchParams();

  // ─── Filtros (URL source of truth + cookie restore) ──────────
  const { filters, filtersKey, applyFilters, resetFilters } = useTicketsFilters();
  const activeTab = filters.status;

  const initialTicketParam = searchParams.get('ticket');
  const initialPanelOpen = searchParams.get('panel') === 'open';

  // ─── State local de la lista ─────────────────────────────────
  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [stats, setStats] = useState<TicketStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // ─── Paginación offset (feature #12) ─────────────────────────
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  // Items por página configurable (feature #12 P3): 10/15/20/50, default 15.
  // El cap es 50 (límite del backend en ListTicketsQueryDto).
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Indicador "hay tickets nuevos" — se enciende ante ticket:created/closed
  // por WS sin saltar de página; el usuario decide refrescar.
  const [hasNewTickets, setHasNewTickets] = useState(false);

  // ─── Crear ticket modal ──────────────────────────────────────
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [clients, setClients] = useState<{ id: string; name: string; portalEnabled?: boolean }[]>([]);
  const [clientProjects, setClientProjects] = useState<{ id: string; name: string }[]>([]);
  const [categoryConfigs, setCategoryConfigs] = useState<CategoryConfig[]>([]);

  /**
   * Tipos de solicitud ofrecibles en el PROYECTO elegido (#48 T11). Sale del
   * endpoint de staff (`available-ticket-types`), que NO filtra por
   * `clientVisible`: el equipo ve todo el árbol, carpetas incluidas.
   */
  const [availableTypes, setAvailableTypes] = useState<AvailableTicketType[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(false);

  // Panel lateral
  const [panelTicketId, setPanelTicketId] = useState<string | null>(initialTicketParam);
  const [panelOpen, setPanelOpen] = useState(initialPanelOpen && !!initialTicketParam);

  /**
   * #48 T11 — el formulario del alta por staff.
   *
   * `category` (el enum legacy SUPPORT_REQUEST/NEW_DEVELOPMENT) NO está más en el
   * form: quedó fijo en `SUPPORT_REQUEST` (decisión 10 del dueño). Lo único que
   * decide es el prefijo del nombre del canal, y tener dos campos llamados "Tipo"
   * era la fuente del malentendido. La etiqueta "Tipo" ahora es del árbol de tipos.
   *
   * `priority` tampoco está: la columna existe pero la UI ya no la lee como eje
   * propio — el badge resuelve `criticality || categoryConfig.criticality ||
   * priority`, o sea que `priority` es solo el fallback histórico de la
   * criticidad. El campo que decía "Criticidad" escribía `priority`; ahora
   * escribe `criticality`, que es lo que el usuario creía estar eligiendo. Sin
   * mandarla, el backend la deja en su default (`MEDIUM`).
   */
  const [form, setForm] = useState(EMPTY_CREATE_FORM);

  // ─── Sync URL para panel/ticket (independiente de filtros) ────
  const syncPanelUrl = useCallback(
    (next: { ticket?: string | null; panel?: 'open' | null }) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.ticket !== undefined) {
        if (next.ticket) params.set('ticket', next.ticket);
        else params.delete('ticket');
      }
      if (next.panel !== undefined) {
        if (next.panel) params.set('panel', next.panel);
        else params.delete('panel');
      }
      router.replace(`/tickets${params.toString() ? `?${params}` : ''}`, { scroll: false });
    },
    [router, searchParams],
  );

  // ─── Loaders ────────────────────────────────────────────────
  // Sort default segun tab: en RESOLVED, default = resolvedAt desc;
  // si el usuario eligio otro, se respeta su seleccion.
  const effectiveSort = useMemo(() => {
    if (filters.sortBy) {
      return { sortBy: filters.sortBy, sortOrder: filters.sortOrder ?? 'desc' };
    }
    if (activeTab === 'RESOLVED') {
      return { sortBy: 'resolvedAt' as const, sortOrder: 'desc' as const };
    }
    return undefined;
  }, [filters.sortBy, filters.sortOrder, activeTab]);

  // Sin el período de ingreso: esta bandeja no lo muestra ni lo limpia (un enlace del Resumen lo trae en la URL).
  const backendQuery = useMemo(
    () => ({
      ...buildBackendQuery(withoutCreatedPeriod(filters)),
      ...(effectiveSort && { sortBy: effectiveSort.sortBy, sortOrder: effectiveSort.sortOrder }),
      limit: pageSize,
    }),
    [filters, effectiveSort, pageSize],
  );

  // Paginación offset: loadTickets SIEMPRE hace REPLACE (no append).
  // Recibe la página destino (1-based). Default: la página actual.
  const loadTickets = useCallback(
    async (targetPage = 1) => {
      if (!orgId) return;
      try {
        const res = await ticketService.list(orgId, {
          ...backendQuery,
          page: targetPage,
        });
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
        setLoading(false);
      }
    },
    [orgId, backendQuery],
  );

  const loadStats = useCallback(async () => {
    if (!orgId) return;
    try {
      const res = await ticketService.stats(orgId);
      setStats(res.data);
    } catch {
      // silent — los contadores son secundarios
    }
  }, [orgId]);

  // Reset de página centralizado: cuando cambia CUALQUIER filtro
  // (tab/search/sort/facets/reset → cambia `filtersKey`) o la cantidad por
  // página (`pageSize`, feature #12 P3) volvemos a page 1 y recargamos.
  // NO persistimos `page` en URL/cookie (AC4 #12). Un solo efecto cubre
  // todos los entry points.
  useEffect(() => {
    if (!orgId) return;
    setLoading(true);
    setPage(1);
    loadTickets(1);
    // loadTickets depende de backendQuery (≈ filtersKey + pageSize); ambos están
    // en deps para reforzar el reset explícito ante cualquier mutación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, filtersKey, pageSize]);

  // Cambio de página explícito desde el paginador.
  const handlePageChange = useCallback(
    (target: number) => {
      setLoading(true);
      loadTickets(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [loadTickets],
  );

  useEffect(() => {
    if (!orgId) return;
    loadStats();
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
  }, [orgId, loadStats]);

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
   * Tipos disponibles del proyecto elegido (#48 T11).
   *
   * La disponibilidad es del par (proyecto, tipo): sin proyecto no hay lista.
   *
   * Este efecto SOLO recarga la lista. Limpiar el tipo elegido lo hacen los
   * `onValueChange` de los selectores de cliente y proyecto — y tiene que ser
   * ahí: el backend NO valida disponibilidad por proyecto en el alta por staff
   * (a diferencia del portal, que pasa por `isTypeAvailable`), porque R6.2
   * habilita al equipo a tipificar con tipos que el proyecto no contrata. O sea
   * que acá no hay red: un valor stale se persistiría tal cual.
   *
   * Es el endpoint de STAFF: no filtra por `clientVisible`, así que el equipo ve
   * también las carpetas (#48 R2.1).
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


  // ─── WebSocket: actualizar SIN saltar de página (feature #12) ─
  // Patch in-place del ticket visible para updated/assigned (no refetch que
  // cambie la página). created/closed NO recargan la página actual saltando a
  // page 1: solo refrescan stats + encienden el indicador "nuevos".
  const patchTicketStatus = useCallback((ticketId: string, status?: string) => {
    if (!status) return;
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId ? { ...t, status: status as TicketListItem['status'] } : t,
      ),
    );
  }, []);

  const { status: wsStatus, shouldFallbackPoll } = useTicketsSocket(orgId, {
    'ticket:updated': (payload) => {
      patchTicketStatus(payload.ticketId, payload.status);
      loadStats();
    },
    'ticket:created': () => {
      // No recargar la página actual (no patear al usuario a page 1).
      setHasNewTickets(true);
      loadStats();
    },
    'ticket:closed': () => {
      setHasNewTickets(true);
      loadStats();
    },
    'ticket:assigned': (payload) => {
      // El assignment no viene completo en el payload; refrescamos stats y
      // marcamos cambio sin mover la página. El detalle al abrir el panel.
      patchTicketStatus(payload.ticketId, undefined);
      loadStats();
    },
  });

  // Fallback polling si WS lleva >30s caido — recarga la página ACTUAL
  // (no salta a page 1).
  useEffect(() => {
    if (!shouldFallbackPoll || !orgId) return;
    const interval = setInterval(() => {
      loadTickets(page);
      loadStats();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [shouldFallbackPoll, orgId, page, loadTickets, loadStats]);

  // ─── Handlers ───────────────────────────────────────────────
  const handleTabChange = (v: string) => {
    const next = v as StatusTab;
    // Cambiar de tab → reset sort para que el default por tab tome efecto.
    applyFilters({ status: next, sortBy: null, sortOrder: null });
  };

  const handleSearchChange = (value: string) => {
    applyFilters({ search: value });
  };

  const handleSortChange = (value: string) => {
    if (value === 'resolvedAt_desc') {
      applyFilters({ sortBy: 'resolvedAt', sortOrder: 'desc' });
    } else if (value === 'overshoot_desc') {
      applyFilters({ sortBy: 'overshoot', sortOrder: 'desc' });
    } else {
      applyFilters({ sortBy: null, sortOrder: null });
    }
  };

  const openPanel = (ticketId: string) => {
    setPanelTicketId(ticketId);
    setPanelOpen(true);
    syncPanelUrl({ ticket: ticketId, panel: 'open' });
  };

  // #45 T7: memoizado (era la única función del archivo sin useCallback). Se pasa
  // como `onOpenChange` al panel y al Sheet; sin memoizar, su identidad cambiaba en
  // cada render y hacía refetchear el detalle del ticket (ver TicketSidePanel).
  const closePanel = useCallback(
    (open: boolean) => {
      setPanelOpen(open);
      if (!open) {
        syncPanelUrl({ ticket: null, panel: null });
        setPanelTicketId(null);
      }
    },
    [syncPanelUrl],
  );

  // ─── Export CSV (T12) ────────────────────────────────────────
  const handleExportCsv = useCallback(async () => {
    if (!orgId || exporting) return;
    setExporting(true);
    try {
      // Construye el QS con los mismos filtros del listing (sin cursor/limit).
      const params = new URLSearchParams();
      const q = buildBackendQuery(withoutCreatedPeriod(filters));
      for (const [k, v] of Object.entries(q)) {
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
        if (res.status === 403) {
          toast.error('Sin permisos', 'No tenés permiso para exportar tickets');
        } else {
          toast.error('Error', `No se pudo exportar (HTTP ${res.status})`);
        }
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !form.clientId || !form.projectId || !form.title.trim()) {
      toast.error('Error', 'Completa todos los campos requeridos');
      return;
    }
    // #48 T11 / R8.3 — el ticket tiene que nacer TIPIFICABLE. El candado de #44
    // exige tipo Y categoría interna para poder resolver, y los deadlines se
    // congelan al crear: pedirlo acá evita el 409 más tarde, cuando ya no se
    // puede arreglar sin reclasificar.
    //
    // Se exige solo si la organización TIENE el catálogo cargado: con la lista
    // vacía, exigirlo dejaría el alta de tickets bloqueada sin salida desde esta
    // pantalla.
    if (availableTypes.length > 0 && !form.ticketTypeId) {
      toast.error('Falta el tipo', 'Elegí el tipo de solicitud para que el ticket se pueda resolver');
      return;
    }
    if (categoryConfigs.length > 0 && !form.categoryConfigId) {
      toast.error(
        'Falta la categoría interna',
        'Sin categoría interna el ticket no se va a poder resolver (candado de tipificación)',
      );
      return;
    }
    setCreating(true);
    try {
      const res = await ticketService.create(orgId, {
        clientId: form.clientId,
        projectId: form.projectId,
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        // Enum legacy fijo (decisión 10 del dueño), para que no haya dos campos
        // llamados "Tipo": esa etiqueta es ahora del árbol de tipos.
        //
        // ⚠️ NO es inerte. `category` decide TRES cosas en el backend:
        //   1. el prefijo del canal de chat (`[Soporte]` / `[Desarrollo]`);
        //   2. la categoría que se muestra en el listado de tickets;
        //   3. si el ticket se replica a Onnix — `ticket.service.ts` encola al
        //      outbox SOLO con `SUPPORT_REQUEST`.
        // Al fijarlo acá, todo ticket creado por staff desde este modal se
        // sincroniza a Onnix; antes, los de "Nueva Funcionalidad" no. El endpoint
        // sigue aceptando las otras categorías, así que revertirlo es volver a
        // mandar el valor elegido.
        category: 'SUPPORT_REQUEST',
        ...(form.ticketTypeId && { ticketTypeId: form.ticketTypeId }),
        ...(form.criticality && { criticality: form.criticality }),
        ...(form.categoryConfigId && { categoryConfigId: form.categoryConfigId }),
      });
      const ticketNum = res.data.ticketNumber || res.data.id?.slice(-8).toUpperCase();
      toast.success('Ticket creado', `Ticket #${ticketNum} creado exitosamente`);
      setShowCreate(false);
      setForm(EMPTY_CREATE_FORM);
      await loadTickets();
      await loadStats();
      // Capa 1 (#20): crear un ticket sube el conteo de abiertos → refetch del
      // badge "Soporte" del sidebar contra DB (debounced).
      if (orgId) useBadgeStore.getState().refetch('tickets', orgId);
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'Error al crear el ticket');
    } finally {
      setCreating(false);
    }
  };

  const counts = useMemo(() => {
    return {
      OPEN: stats?.OPEN ?? 0,
      IN_PROGRESS: stats?.IN_PROGRESS ?? 0,
      IN_REVIEW: stats?.IN_REVIEW ?? 0,
      RESOLVED: stats?.RESOLVED ?? 0,
      CLOSED: stats?.CLOSED ?? 0,
      WAITING_CLIENT: stats?.WAITING_CLIENT ?? 0,
      all: stats?.TOTAL ?? 0,
    };
  }, [stats]);

  // #43: los 4 estados vivos (Nuevo/En curso/Resuelto/Cancelados) + un tab
  // tombstone «En revisión» que se muestra SOLO si quedan históricos ahí (el
  // estado se retiró; el tab se autooculta al drenarse). Se mantiene visible si
  // es el tab activo, para no dejarlo "huérfano" si su último ticket se drena.
  const visibleTabs = useMemo(() => {
    return tabConfig.filter((t) => {
      if (t.value === 'IN_REVIEW' || t.value === 'WAITING_CLIENT') return counts[t.value] > 0 || activeTab === t.value;
      return true;
    });
  }, [counts, activeTab]);

  // Filtros del toolbar simple (criticality basico, category basico) usan
  // el primer item del array si esta seteado, para mantener compatibilidad
  // con el dropdown viejo (single-select estilo). El facets panel maneja
  // multi-select completo.
  const filterPriority = filters.criticality[0] ?? null;
  const filterCategory = filters.category[0] ?? null;
  const filterClient = filters.clientId;

  const hasActiveFilters =
    filterPriority !== null ||
    filterCategory !== null ||
    filterClient !== null ||
    !!filters.search;

  const activeFacetsCount = countActiveFacets(filters);

  // Filtros client-side adicionales sobre la lista paginada (defensivo:
  // por si el backend no filtra todavia algun campo).
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const matchesPriority = !filterPriority || t.priority === filterPriority || t.criticality === filterPriority;
      const matchesCategory = !filterCategory || t.category === filterCategory;
      return matchesPriority && matchesCategory;
    });
  }, [tickets, filterPriority, filterCategory]);

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('es-PY', { day: '2-digit', month: 'short' });
    } catch {
      return dateStr;
    }
  };

  const isSlaBreached = (t: TicketListItem) => t.slaResponseBreached || t.slaResolutionBreached;

  const renderTicketCard = (ticket: TicketListItem) => {
    const status = STATUS_BADGE[ticket.status];
    const catLabel = ticket.categoryConfig?.name || categoryLabelMap[ticket.category] || ticket.category;
    const crit = ticket.criticality || ticket.categoryConfig?.criticality || ticket.priority;
    // `crit` puede traer un `priority` heredado que no sea una criticidad conocida:
    // el fallback neutro vive en `criticalityStyle`, ya no se disfraza de "Media".
    const critStyle = criticalityStyle(crit);
    const breached = isSlaBreached(ticket);
    const kanbanStatus = ticket.task?.boardColumn?.mappedStatus;
    const kanbanLabel = kanbanStatus ? KANBAN_STATUS_LABEL[kanbanStatus] : null;
    const assignee = ticket.task?.assignments?.[0]?.user;

    const isResolvedTab = activeTab === 'RESOLVED';
    // Para RESOLVED: tiempo total de resolucion (createdAt → closedAt/resolvedAt).
    const resolvedAt = ticket.closedAt; // closedAt + resolvedAt comparten semantica post-feature #10
    const resolutionMin =
      isResolvedTab && resolvedAt ? diffMin(ticket.createdAt, resolvedAt) : 0;

    return (
      <button
        key={ticket.id}
        onClick={() => openPanel(ticket.id)}
        className="w-full text-left"
      >
        <div
          className={cn(
            'group rounded-xl border bg-card p-4 hover:shadow-md transition-all cursor-pointer',
            breached ? 'border-destructive/50 hover:border-destructive/70' : 'border-border hover:border-primary/30',
            panelTicketId === ticket.id && 'ring-2 ring-primary/40',
          )}
        >
          <div className="flex items-start gap-3">
            {/* Punto de color: solo la clase de fondo del badge. */}
            <div
              className={cn('mt-1 h-2 w-2 rounded-full shrink-0', critStyle.badgeClass.split(' ')[0])}
            />

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono text-muted-foreground/60">
                      #{ticket.ticketNumber || ticket.id.slice(-8).toUpperCase()}
                    </span>
                    <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                      {ticket.title}
                    </h3>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!isResolvedTab && breached && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive"
                      title="SLA vencido"
                    >
                      <ShieldAlert className="h-3 w-3" /> SLA
                    </span>
                  )}
                  {isResolvedTab && <SlaBadge ticket={ticket} />}
                  <Badge className={cn(status, 'text-[10px]')}>{ticketStatusLabel(ticket)}</Badge>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {catLabel}
                </span>
                <CriticalityBadge value={crit} />
                {kanbanLabel && !isResolvedTab && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-info/10 px-2 py-0.5 text-[10px] font-medium text-info"
                    title="Estado en Kanban"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-info" />
                    Kanban: {kanbanLabel}
                  </span>
                )}
                <span className="text-[11px] text-muted-foreground">{ticket.client?.name || 'Sin cliente'}</span>
              </div>

              <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {formatDate(ticket.createdAt)}
                </span>
                {isResolvedTab && resolutionMin > 0 && (
                  <span
                    className="flex items-center gap-1 font-medium text-foreground/80"
                    title="Tiempo total de resolucion"
                  >
                    <CheckCircle2 className="h-3 w-3 text-success" /> Resuelto en {humanizeDelta(resolutionMin)}
                  </span>
                )}
                {assignee && (
                  <span className="text-foreground/80">{assignee.name}</span>
                )}
                {ticket.channel?._count?.messages !== undefined && ticket.channel._count.messages > 0 && (
                  <span className="flex items-center gap-1">
                    <MessageSquare className="h-3 w-3" /> {ticket.channel._count.messages}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </button>
    );
  };

  if (loading && tickets.length === 0) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-5 w-80" />
        <Skeleton className="h-10 w-full max-w-lg rounded-lg mt-4" />
        <div className="space-y-3 mt-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-[22px] font-semibold text-foreground">Tickets de soporte</h1>
          <p className="mt-1 text-sm text-muted-foreground flex items-center gap-2">
            Gestion de solicitudes y soporte
            {wsStatus === 'connected' && (
              <span className="inline-flex items-center gap-1 text-success text-xs">
                <Wifi className="h-3 w-3" /> En vivo
              </span>
            )}
            {wsStatus === 'disconnected' && (
              <span
                className="inline-flex items-center gap-1 text-warning text-xs"
                title={shouldFallbackPoll ? 'Actualizando cada 60s' : 'Reconectando...'}
              >
                <WifiOff className="h-3 w-3" />
                {shouldFallbackPoll ? 'Modo respaldo' : 'Reconectando...'}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Indicador "hay tickets nuevos" — no salta de página, el usuario
              decide refrescar (feature #12, WS created/closed). */}
          {hasNewTickets && (
            <button
              type="button"
              onClick={() => {
                setPage(1);
                loadTickets(1);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
              title="Hay tickets nuevos — actualizar lista"
            >
              <RefreshCw className="h-3 w-3" /> Nuevos tickets
            </button>
          )}
          {counts.OPEN > 0 && (
            <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">
              <CircleDot className="h-3 w-3" /> {counts.OPEN} abiertos
            </div>
          )}
          {/* Sincronizar a Onnix — solo roles internos (feature #13) */}
          <OnnixSyncButton />
          {/* Cerrar el modal DESCARTA el borrador. Antes solo se limpiaba tras
              un alta exitosa, así que un tipo elegido para un cliente sobrevivía
              a cerrar, reabrir y elegir otro cliente. */}
          <Dialog
            open={showCreate}
            onOpenChange={(open) => {
              setShowCreate(open);
              if (!open) setForm(EMPTY_CREATE_FORM);
            }}
          >
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" /> Nuevo ticket
              </Button>
            </DialogTrigger>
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
                      // Cambiar de cliente invalida proyecto Y tipo: el tipo se
                      // eligió de la lista de OTRO proyecto (#48 T11).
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
                      /*
                       * Cambiar de proyecto LIMPIA el tipo elegido.
                       *
                       * Sin esto, `form.ticketTypeId` sobrevivía al cambio: el
                       * Select se recargaba con los tipos del proyecto nuevo, el
                       * valor viejo dejaba de tener `SelectItem`, y Radix — que
                       * solo pinta el placeholder cuando el value es "" — dejaba
                       * el campo EN BLANCO. El usuario veía "Tipo *" vacío, la
                       * validación pasaba (el valor era truthy) y el POST mandaba
                       * el tipo del proyecto anterior. Lo mostrado ≠ lo enviado.
                       */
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
                  {/* #48 T11 — "Tipo" es AHORA el árbol de tipos de solicitud
                      (el enum legacy quedó fijo en SUPPORT_REQUEST, decisión 10:
                      solo decidía el prefijo del canal y duplicaba la etiqueta). */}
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
                        {/* Ancestros resueltos por el backend (#48 T4): esta
                            lista trae solo los tipos ofrecidos, así que un padre
                            sin contrato no está en ella y derivar la cadena acá
                            la cortaría. Como audiencia STAFF, viajan todos. */}
                        {availableTypes.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {ticketTypeLabelFromAncestors(t)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {/* Criticidad REAL (columna `criticality`). Antes esta etiqueta
                      escribía `priority`, que es otra columna y otro dominio. */}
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
                            <span className={cn(CRITICALITY_TEXT_CLASS[c])}>
                              {CRITICALITY_LABEL[c]}
                            </span>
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
                      onValueChange={(v) =>
                        setForm({ ...form, categoryConfigId: v === 'none' ? '' : v })
                      }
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
                {/* Sin catálogo no se puede exigir la categoría (dejaría el alta
                    bloqueada sin salida), pero el ticket va a nacer condenado al
                    409 del candado (#44). Se avisa acá, con el link para
                    resolverlo, en vez de descubrirlo al querer resolverlo. */}
                {categoryConfigs.length === 0 && (
                  <p className="rounded-lg border border-warning/40 bg-warning/5 p-2.5 text-[11px] text-muted-foreground">
                    La organización no tiene categorías internas. El ticket se va a crear, pero no se
                    va a poder resolver hasta tipificarlo.{' '}
                    <Link
                      href="/settings/sla/categorias-internas"
                      className="text-primary hover:underline"
                    >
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
        </div>
      </div>

      {/* Cupo 1 con el interruptor apagado: el camino a Resumen y Horas del equipo. El cupo 2 no lo ve. */}
      <SoporteSectionTabs active="soporte" />

      {/* Tabs + search */}
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <TabsList className="w-full sm:w-auto overflow-x-auto">
            {visibleTabs.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="gap-1.5 text-xs">
                {tab.dotColor && <div className={cn('h-1.5 w-1.5 rounded-full', tab.dotColor)} />}
                {tab.label}
                <span className="ml-0.5 text-[10px] opacity-60">({counts[tab.value as keyof typeof counts]})</span>
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="flex items-center gap-2 sm:ml-auto flex-wrap">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar..."
                className="pl-9 h-9"
                value={filters.search}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>

            {/* Sort selector — visible solo en tab Resuelto */}
            {activeTab === 'RESOLVED' && (
              <Select
                value={
                  effectiveSort?.sortBy === 'overshoot'
                    ? 'overshoot_desc'
                    : 'resolvedAt_desc'
                }
                onValueChange={handleSortChange}
              >
                <SelectTrigger className="h-9 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="resolvedAt_desc">Mas recientes</SelectItem>
                  <SelectItem value="overshoot_desc">Peor overshoot</SelectItem>
                </SelectContent>
              </Select>
            )}

            {/* "Mas filtros" panel — siempre disponible, util sobre todo en RESOLVED */}
            <TicketsFacetsPanel
              filters={filters}
              onApply={(patch) => applyFilters(patch)}
              onClear={() => {
                applyFilters({
                  slaOutcome: [],
                  criticality: filters.criticality, // mantiene el toolbar basico
                  category: filters.category,
                  overshootBucket: null,
                  clientId: null,
                  projectId: null,
                  resolvedFrom: null,
                  resolvedTo: null,
                });
              }}
              activeCount={activeFacetsCount}
            />

            {/* Filtros toolbar basico (criticidad/tipo/cliente single-select) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn('gap-1 h-9 shrink-0', hasActiveFilters && 'border-primary text-primary')}
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Filtros</span>
                  {hasActiveFilters && (
                    <span className="rounded-full bg-primary text-primary-foreground w-4 h-4 text-[10px] flex items-center justify-center">
                      {(filterPriority ? 1 : 0) + (filterCategory ? 1 : 0) + (filterClient ? 1 : 0)}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Criticidad</DropdownMenuLabel>
                {CRITICALITY_VALUES.map((p) => (
                  <DropdownMenuCheckboxItem
                    key={p}
                    checked={filterPriority === p}
                    onCheckedChange={(checked) =>
                      applyFilters({ criticality: checked ? [p] : [] })
                    }
                  >
                    {CRITICALITY_LABEL[p]}
                  </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Tipo</DropdownMenuLabel>
                {(['SUPPORT_REQUEST', 'NEW_DEVELOPMENT'] as const).map((t) => (
                  <DropdownMenuCheckboxItem
                    key={t}
                    checked={filterCategory === t}
                    onCheckedChange={(checked) =>
                      applyFilters({ category: checked ? [t] : [] })
                    }
                  >
                    {categoryLabelMap[t] || t}
                  </DropdownMenuCheckboxItem>
                ))}
                {clients.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Cliente</DropdownMenuLabel>
                    {clients.slice(0, 10).map((c) => (
                      <DropdownMenuCheckboxItem
                        key={c.id}
                        checked={filterClient === c.id}
                        onCheckedChange={(checked) =>
                          applyFilters({ clientId: checked ? c.id : null })
                        }
                      >
                        {c.name}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </>
                )}
                {hasActiveFilters && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuCheckboxItem
                      checked={false}
                      onCheckedChange={() => resetFilters()}
                    >
                      Limpiar todos
                    </DropdownMenuCheckboxItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Boton Exportar CSV — visible solo en tab Resuelto */}
            {activeTab === 'RESOLVED' && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5"
                onClick={handleExportCsv}
                disabled={exporting}
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">{exporting ? 'Generando...' : 'Exportar CSV'}</span>
              </Button>
            )}

            {/* Menu "Mas" — para acceder a Todos */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-9 gap-1">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Vistas adicionales</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => handleTabChange('all')}>
                  Ver todos los tickets
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Banner para tab "Todos" */}
        {activeTab === 'all' && (
          <div className="mt-3 rounded-md bg-warning/10 border border-warning/30 px-3 py-2 text-xs text-warning">
            Vista completa — incluye tickets de todos los estados (cerrados y resueltos antiguos también).
          </div>
        )}

        {/* Lista */}
        <div className="mt-4">
          {filteredTickets.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-center">
              <TicketIcon className="mb-3 h-10 w-10 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                {filters.search || hasActiveFilters || activeFacetsCount > 0
                  ? 'No se encontraron tickets con esos filtros'
                  : activeTab === 'all'
                  ? 'No hay tickets de soporte aun'
                  : `No hay tickets ${tabConfig.find((t) => t.value === activeTab)?.label.toLowerCase() ?? ''}`}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTickets.map(renderTicketCard)}
              {/* Paginación numerada offset + selector de cantidad (feature #12 P3) */}
              <TicketsPagination
                page={page}
                totalPages={totalPages}
                total={total}
                limit={pageSize}
                onPageChange={handlePageChange}
                onPageSizeChange={setPageSize}
              />
            </div>
          )}
        </div>
      </Tabs>

      {/* Panel lateral */}
      <TicketSidePanel
        ticketId={panelTicketId}
        open={panelOpen}
        onOpenChange={closePanel}
        onTicketUpdated={() => {
          // Recarga la página ACTUAL (no salta a page 1).
          loadTickets(page);
          loadStats();
          // Capa 1 (#20): la mutación propia (cerrar/resolver/cambiar estado/
          // asignar via TicketActionBar) puede cambiar el conteo de abiertos →
          // refetch del badge "Soporte" del sidebar contra DB (debounced).
          if (orgId) useBadgeStore.getState().refetch('tickets', orgId);
        }}
      />
    </div>
  );
}
