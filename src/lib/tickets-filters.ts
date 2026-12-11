// ─── Filtros de la bandeja /tickets — funciones puras ───────────────────────
//
// Salieron de `hooks/use-tickets-filters.ts` (#80 C), que las reexporta: el hook importa `next/navigation`
// y el runner de `tests/` no lo puede cargar. Sin React ni Next acá.

import { parseCriticalityCsv, type Criticality } from '@/lib/criticality';
import type { TicketStatus } from '@/types/ticket.types';

// ─── Tipos ────────────────────────────────────────────────────────────────

// #43: CLOSED («Cancelados») pasa a ser un tab válido (dejó de ser tombstone puro,
// ahora es un estado vivo). IN_REVIEW sigue en el set para poder filtrar los
// tickets históricos que quedaron en ese estado retirado.
// #80 D2: ACTIVE es la vista «Abiertos» (Nuevo + En curso), la de los contadores.
// esperando-cliente: WAITING_CLIENT tiene su pestaña; no entra en «Abiertos» porque los contadores del backend
// (`COUNTERS_STATUSES`) tampoco lo cuentan.
// esperando-cliente S10 3A: ACTIVE_OR_WAITING es «Abiertos» más los que esperan al cliente. Solo la abre el
// enlace "siguen abiertos" del Resumen, que cuenta los vencidos en espera (TKWAIT-R12).
export type StatusTab =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'RESOLVED'
  | 'CLOSED'
  | 'WAITING_CLIENT'
  | 'ACTIVE'
  | 'ACTIVE_OR_WAITING'
  | 'all';

/** #80 R6.2: sin asignar (sin tarea, o con tarea sin asignados) o asignado. */
export type AssignmentFilter = 'UNASSIGNED' | 'ASSIGNED';

export type TicketCategoryType = 'SUPPORT_REQUEST' | 'NEW_DEVELOPMENT';

export type SlaOutcome =
  | 'COMPLIED'
  | 'BREACHED_RESPONSE'
  | 'BREACHED_RESOLUTION'
  | 'BREACHED_BOTH'
  | 'NO_SLA';

export type OvershootBucket = 'LT_1H' | 'BETWEEN_1_4H' | 'BETWEEN_4_24H' | 'GT_24H';

export type SortBy = 'resolvedAt' | 'overshoot' | 'createdAt';
export type SortOrder = 'asc' | 'desc';

export interface TicketsFilters {
  status: StatusTab;
  search: string;
  clientId: string | null;
  projectId: string | null;
  categoryConfigId: string | null;
  assigneeId: string | null;
  assignment: AssignmentFilter | null;

  // Multi-select facets
  criticality: Criticality[];
  category: TicketCategoryType[];

  // Facets RESOLVED
  slaOutcome: SlaOutcome[];
  overshootBucket: OvershootBucket | null;
  // Período de ingreso (fecha de creación, días de Paraguay). Cualquier otro formato se lee como null.
  createdFrom: string | null; // YYYY-MM-DD
  createdTo: string | null;   // YYYY-MM-DD
  resolvedFrom: string | null; // YYYY-MM-DD
  resolvedTo: string | null;   // YYYY-MM-DD

  sortBy: SortBy | null;
  sortOrder: SortOrder | null;
}

// ─── Constantes ───────────────────────────────────────────────────────────

const VALID_TABS: StatusTab[] = [
  'OPEN',
  'IN_PROGRESS',
  'IN_REVIEW',
  'RESOLVED',
  'CLOSED',
  'WAITING_CLIENT',
  'ACTIVE',
  'ACTIVE_OR_WAITING',
  'all',
];
const VALID_ASSIGNMENTS: AssignmentFilter[] = ['UNASSIGNED', 'ASSIGNED'];

/** #80 D2: lo que pide la vista «Abiertos» al backend (`status` acepta varios valores, R6.1). */
export const ACTIVE_STATUSES = 'OPEN,IN_PROGRESS';
/** esperando-cliente S10 3A: «Abiertos» más los que esperan al cliente. */
export const ACTIVE_OR_WAITING_STATUSES = 'OPEN,IN_PROGRESS,WAITING_CLIENT';
// Las criticidades válidas NO se listan acá: el parseo (y el descarte de valores
// desconocidos) vive en `parseCriticalityCsv` — fuente única (#42 Fase 3, paso A).
const VALID_CATEGORIES: TicketCategoryType[] = ['SUPPORT_REQUEST', 'NEW_DEVELOPMENT'];
const VALID_SLA_OUTCOMES: SlaOutcome[] = [
  'COMPLIED',
  'BREACHED_RESPONSE',
  'BREACHED_RESOLUTION',
  'BREACHED_BOTH',
  'NO_SLA',
];
/** Los tres vencimientos: "Vencido" en el SLA del Resumen y en el chip de la bandeja. */
export const BREACHED_OUTCOMES: SlaOutcome[] = ['BREACHED_RESPONSE', 'BREACHED_RESOLUTION', 'BREACHED_BOTH'];
const VALID_OVERSHOOT_BUCKETS: OvershootBucket[] = ['LT_1H', 'BETWEEN_1_4H', 'BETWEEN_4_24H', 'GT_24H'];

// Textos de las facetas: los usan el diálogo "Mas filtros", el panel de la bandeja y sus chips (S4).
export const CATEGORY_LABEL: Record<TicketCategoryType, string> = {
  SUPPORT_REQUEST: 'Soporte',
  NEW_DEVELOPMENT: 'Desarrollo',
};
export const SLA_OUTCOME_LABEL: Record<SlaOutcome, string> = {
  COMPLIED: 'Cumplido',
  BREACHED_RESPONSE: 'Breach Respuesta',
  BREACHED_RESOLUTION: 'Breach Resolucion',
  BREACHED_BOTH: 'Breach Ambos',
  NO_SLA: 'Sin SLA',
};
export const OVERSHOOT_LABEL: Record<OvershootBucket, string> = {
  LT_1H: '<1h',
  BETWEEN_1_4H: '1-4h',
  BETWEEN_4_24H: '4-24h',
  GT_24H: '>24h',
};
const VALID_SORT_BY: SortBy[] = ['resolvedAt', 'overshoot', 'createdAt'];
const VALID_SORT_ORDER: SortOrder[] = ['asc', 'desc'];

// ─── Helpers ──────────────────────────────────────────────────────────────

function parseEnum<T extends string>(value: string | null, allowed: T[]): T | null {
  if (!value) return null;
  return (allowed as string[]).includes(value) ? (value as T) : null;
}

function parseEnumArray<T extends string>(value: string | null, allowed: T[]): T[] {
  if (!value) return [];
  return value
    .split(',')
    .map((v) => v.trim())
    .filter((v): v is T => (allowed as string[]).includes(v));
}

/** 'YYYY-MM-DD' de un día que existe; cualquier otra cosa → null. */
function parseDayKey(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

/**
 * Source of truth: URL. Esto parsea el SearchParams y produce filters
 * tolerantes a basura (valores no permitidos se descartan).
 */
export function parseFiltersFromSearchParams(sp: URLSearchParams): TicketsFilters {
  const rawStatus = sp.get('status');
  // #43: CLOSED («Cancelados») es un tab válido; un status desconocido cae a OPEN.
  const status: StatusTab =
    rawStatus && VALID_TABS.includes(rawStatus as StatusTab)
      ? (rawStatus as StatusTab)
      : 'OPEN';

  return {
    status,
    search: sp.get('search') ?? '',
    clientId: sp.get('clientId'),
    projectId: sp.get('projectId'),
    categoryConfigId: sp.get('categoryConfigId'),
    assigneeId: sp.get('assigneeId'),
    assignment: parseEnum(sp.get('assignment'), VALID_ASSIGNMENTS),
    criticality: parseCriticalityCsv(sp.get('criticality')),
    category: parseEnumArray(sp.get('category'), VALID_CATEGORIES),
    slaOutcome: parseEnumArray(sp.get('slaOutcome'), VALID_SLA_OUTCOMES),
    overshootBucket: parseEnum(sp.get('overshootBucket'), VALID_OVERSHOOT_BUCKETS),
    createdFrom: parseDayKey(sp.get('createdFrom')),
    createdTo: parseDayKey(sp.get('createdTo')),
    resolvedFrom: sp.get('resolvedFrom'),
    resolvedTo: sp.get('resolvedTo'),
    sortBy: parseEnum(sp.get('sortBy'), VALID_SORT_BY),
    sortOrder: parseEnum(sp.get('sortOrder'), VALID_SORT_ORDER),
  };
}

/**
 * Serializa los filtros a URLSearchParams. Omite valores vacios / default
 * para mantener la URL limpia.
 */
export function serializeFilters(filters: Partial<TicketsFilters>): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.status && filters.status !== 'OPEN') params.set('status', filters.status);
  if (filters.search) params.set('search', filters.search);
  if (filters.clientId) params.set('clientId', filters.clientId);
  if (filters.projectId) params.set('projectId', filters.projectId);
  if (filters.categoryConfigId) params.set('categoryConfigId', filters.categoryConfigId);
  if (filters.assigneeId) params.set('assigneeId', filters.assigneeId);
  if (filters.assignment) params.set('assignment', filters.assignment);
  if (filters.criticality && filters.criticality.length > 0) {
    params.set('criticality', filters.criticality.join(','));
  }
  if (filters.category && filters.category.length > 0) {
    params.set('category', filters.category.join(','));
  }
  if (filters.slaOutcome && filters.slaOutcome.length > 0) {
    params.set('slaOutcome', filters.slaOutcome.join(','));
  }
  if (filters.overshootBucket) params.set('overshootBucket', filters.overshootBucket);
  if (filters.createdFrom) params.set('createdFrom', filters.createdFrom);
  if (filters.createdTo) params.set('createdTo', filters.createdTo);
  if (filters.resolvedFrom) params.set('resolvedFrom', filters.resolvedFrom);
  if (filters.resolvedTo) params.set('resolvedTo', filters.resolvedTo);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.sortOrder) params.set('sortOrder', filters.sortOrder);

  return params;
}

/**
 * Construye un objeto plano de query params listo para mandar al backend.
 * Filtra los nulls/vacios. Util para el ticketService.list().
 */
export function buildBackendQuery(filters: TicketsFilters): Record<string, string | number | undefined> {
  const out: Record<string, string | number | undefined> = {};

  if (filters.status === 'ACTIVE') {
    out.status = ACTIVE_STATUSES;
  } else if (filters.status === 'ACTIVE_OR_WAITING') {
    out.status = ACTIVE_OR_WAITING_STATUSES;
  } else if (filters.status !== 'all') {
    out.status = filters.status as TicketStatus;
  }
  if (filters.search) out.search = filters.search;
  if (filters.clientId) out.clientId = filters.clientId;
  if (filters.projectId) out.projectId = filters.projectId;
  if (filters.categoryConfigId) out.categoryConfigId = filters.categoryConfigId;
  if (filters.assigneeId) out.assigneeId = filters.assigneeId;
  // Vacío no viaja: el backend responde 400 a `assignment=` (O4).
  if (filters.assignment) out.assignment = filters.assignment;
  if (filters.criticality.length > 0) out.criticality = filters.criticality.join(',');
  if (filters.category.length > 0) out.category = filters.category.join(',');
  if (filters.slaOutcome.length > 0) out.slaOutcome = filters.slaOutcome.join(',');
  if (filters.overshootBucket) out.overshootBucket = filters.overshootBucket;
  if (filters.createdFrom) out.createdFrom = filters.createdFrom;
  if (filters.createdTo) out.createdTo = filters.createdTo;
  if (filters.resolvedFrom) out.resolvedFrom = filters.resolvedFrom;
  if (filters.resolvedTo) out.resolvedTo = filters.resolvedTo;
  if (filters.sortBy) out.sortBy = filters.sortBy;
  if (filters.sortOrder) out.sortOrder = filters.sortOrder;

  return out;
}

/**
 * Los filtros sin el período de ingreso. La bandeja vieja (interruptor apagado) no lo muestra ni lo limpia: lo saca
 * de sus pedidos para que un enlace del Resumen no la deje filtrando a escondidas.
 */
export function withoutCreatedPeriod(filters: TicketsFilters): TicketsFilters {
  return { ...filters, createdFrom: null, createdTo: null };
}

/**
 * Lo que guarda la cookie de las dos bandejas: los filtros sin el período de ingreso. "7 días" se guardaría como
 * fechas fijas y, al volver días después, la bandeja escondería los tickets que entraron desde entonces. El período
 * sigue en la URL mientras dure la visita.
 */
export function cookieQuery(filters: TicketsFilters): string {
  return serializeFilters(withoutCreatedPeriod(filters)).toString();
}

/**
 * Filtros vacíos en la pestaña `status`. «Limpiar filtros» de la bandeja nueva deja la pestaña activa
 * (#80 D15): `resetFilters` del hook vuelve a Nuevo, y desde Resuelto eso confunde.
 */
export function emptyFilters(status: StatusTab): TicketsFilters {
  return parseFiltersFromSearchParams(serializeFilters({ status }));
}
