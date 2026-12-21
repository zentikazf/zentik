// ─── Resumen de Soporte (T6, S6) — reglas puras ─────────────────────────────
//
// El estado del Resumen vive en su URL con los mismos nombres de parámetro que la bandeja (`tickets-filters`):
// así un enlace a la bandeja (FC5) es `serializeFilters` de esos filtros más los del número clicado. Acá también
// van los textos de los números (formato de Paraguay) y el "top 5 + otros". Sin React ni Next: las prueba
// `tests/support-summary.test.cjs`.

import { toBusinessDateTimeInput } from '@/lib/business-time';
import { addDaysKey, daysInRange, formatDayKey, presetRange, type PeriodPreset } from '@/lib/support-period';
import { counterFilterPatch, formatDuration, type CounterKey } from '@/lib/tickets-inbox';
import {
  BREACHED_OUTCOMES,
  buildBackendQuery,
  emptyFilters,
  parseFiltersFromSearchParams,
  serializeFilters,
  type SlaOutcome,
  type StatusTab,
  type TicketsFilters,
} from '@/lib/tickets-filters';
import type { TicketStatus } from '@/types/ticket.types';

/** Filtros del Resumen: el período de ingreso siempre tiene los dos bordes (el backend los exige). */
export type ResumenFilters = TicketsFilters & { createdFrom: string; createdTo: string };

/** Período por defecto del Resumen (supuesto del contrato T6). */
const DEFAULT_PRESET = '30d' satisfies PeriodPreset;

/** Opciones del select "Estado". Sin `status` en la URL es "Todos". */
const RESUMEN_STATUSES: StatusTab[] = ['all', 'OPEN', 'IN_PROGRESS', 'WAITING_CLIENT', 'RESOLVED', 'CLOSED'];

// ─── SLA del Resumen ────────────────────────────────────────────────────────

/** El select "SLA" del Resumen: Todos, Cumplido, Vencido (cualquier vencimiento) o Sin SLA. */
export type SlaChoice = 'all' | 'COMPLIED' | 'BREACHED' | 'NO_SLA';

const SLA_CHOICES: Record<Exclude<SlaChoice, 'all'>, SlaOutcome[]> = {
  COMPLIED: ['COMPLIED'],
  BREACHED: BREACHED_OUTCOMES,
  NO_SLA: ['NO_SLA'],
};

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((v) => b.includes(v));

/** Opción del select para estos desenlaces; `null` si no es ninguna (no se puede mostrar). */
export function slaChoice(outcomes: SlaOutcome[]): SlaChoice | null {
  if (outcomes.length === 0) return 'all';
  const keys = Object.keys(SLA_CHOICES) as Exclude<SlaChoice, 'all'>[];
  return keys.find((key) => sameSet(SLA_CHOICES[key], outcomes)) ?? null;
}

export function slaOutcomesOf(choice: SlaChoice): SlaOutcome[] {
  return choice === 'all' ? [] : SLA_CHOICES[choice];
}

// ─── Estado en la URL ───────────────────────────────────────────────────────

/**
 * Filtros del Resumen desde su URL. Solo quedan los que el Resumen muestra (Cliente, Proyecto, Asesor, Estado,
 * Criticidad, Tipo, SLA y el período): uno que no se ve no puede estar filtrando. Sin los dos bordes del período
 * son los últimos 30 días de `todayKey`.
 */
export function parseResumenParams(sp: URLSearchParams, todayKey: string): ResumenFilters {
  const read = parseFiltersFromSearchParams(sp);
  const status = RESUMEN_STATUSES.find((s) => s === sp.get('status')) ?? 'all';
  // presetRange solo da null con 'all'.
  const fallback = presetRange(DEFAULT_PRESET, todayKey) as { from: string; to: string };
  const hasPeriod = read.createdFrom !== null && read.createdTo !== null;
  return {
    ...emptyFilters(status),
    clientId: read.clientId,
    projectId: read.projectId,
    assigneeId: read.assigneeId,
    // Criticidad y Tipo son selects de una opción.
    criticality: read.criticality.length === 1 ? read.criticality : [],
    category: read.category.length === 1 ? read.category : [],
    slaOutcome: slaChoice(read.slaOutcome) ? read.slaOutcome : [],
    createdFrom: hasPeriod ? (read.createdFrom as string) : fallback.from,
    createdTo: hasPeriod ? (read.createdTo as string) : fallback.to,
  };
}

/** Query de la URL del Resumen. Al revés que la bandeja: sin `status` es "Todos" y Nuevo se escribe. */
export function resumenSearch(f: ResumenFilters): string {
  const params = serializeFilters(f);
  if (f.status === 'all') params.delete('status');
  else if (f.status === 'OPEN') params.set('status', 'OPEN');
  return params.toString();
}

/** Lo que se le pide a `GET …/tickets/summary`: los filtros de la lista sin orden ni página, con el período. */
export function summaryQuery(f: ResumenFilters) {
  return {
    ...buildBackendQuery({ ...f, sortBy: null, sortOrder: null }),
    createdFrom: f.createdFrom,
    createdTo: f.createdTo,
  };
}

const toSearch = (query: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])),
  ).toString();

/** "Exportar CSV › Tickets del período": el CSV de la bandeja con los mismos filtros del Resumen. */
export function ticketsCsvPath(orgId: string, f: ResumenFilters): string {
  return `/organizations/${orgId}/tickets/export-csv?${toSearch(summaryQuery(f))}`;
}

/** "Exportar CSV › Ingresos por cliente y día": el reporte de #76, solo con el período. */
export function dailyCsvPath(orgId: string, f: ResumenFilters): string {
  return `/organizations/${orgId}/reports/tickets-daily/export?${new URLSearchParams({ from: f.createdFrom, to: f.createdTo })}`;
}

/** Por qué un "Rango" no se puede pedir todavía; `null` si se puede. Los mismos límites que el backend. */
export function rangeProblem(from: string, to: string): string | null {
  if (!from || !to) return 'Elegí las dos fechas del rango.';
  if (from > to) return '«Desde» no puede ser posterior a «Hasta».';
  if (daysInRange(from, to) > 366) return 'El rango puede tener hasta 366 días.';
  return null;
}

// ─── Enlaces a la bandeja (FC5) ─────────────────────────────────────────────

/**
 * `/tickets?` con los filtros del Resumen (Estado incluido: "Todos" es `status=all`) más los del número clicado,
 * para que la bandeja muestre los mismos tickets que contó el Resumen.
 */
function drillHref(f: ResumenFilters, patch: Partial<TicketsFilters> = {}): string {
  return `/tickets?${serializeFilters({ ...f, ...patch })}`;
}

/**
 * Enlace a un estado. `null` si el Estado elegido es otro: el Resumen contó 0 y la bandeja listaría tickets que no
 * contó. Sin enlace, el número se muestra como texto.
 */
function statusHref(f: ResumenFilters, status: TicketStatus): string | null {
  return f.status === 'all' || f.status === status ? drillHref(f, { status }) : null;
}

export const drill = {
  created: (f: ResumenFilters) => drillHref(f),
  resolved: (f: ResumenFilters) => statusHref(f, 'RESOLVED'),
  breached: (f: ResumenFilters) => drillHref(f, { slaOutcome: BREACHED_OUTCOMES }),
  /**
   * "<n> siguen abiertos": con un Estado elegido, ese estado (el Resumen contó solo esos); con "Todos", la vista
   * «Abiertos y en espera» (Nuevo + En curso + Esperando al cliente), porque el backend también cuenta los vencidos
   * en espera (TKWAIT-R12; decisión del dueño, esperando-cliente S10 3A). Supuesto aceptado (decisión A): con
   * "Todos" el backend también cuenta los En revisión vencidos, que la vista no lista; En revisión es un estado
   * retirado (#43) y solo quedan tickets viejos.
   */
  breachedOpen: (f: ResumenFilters) =>
    drillHref(f, { status: f.status === 'all' ? 'ACTIVE_OR_WAITING' : f.status, slaOutcome: BREACHED_OUTCOMES }),
  /** "Falta por asignar": abiertos sin responsable. El estado, con el mismo criterio que `breachedOpen`. */
  unassignedOpen: (f: ResumenFilters) =>
    drillHref(f, { status: f.status === 'all' ? 'ACTIVE_OR_WAITING' : f.status, assigneeId: null, assignment: 'UNASSIGNED' }),
  day: (f: ResumenFilters, day: string) => drillHref(f, { createdFrom: day, createdTo: day }),
  status: statusHref,
  client: (f: ResumenFilters, clientId: string) => drillHref(f, { clientId }),
  /** `null` es "Sin asignar". */
  assignee: (f: ResumenFilters, userId: string | null) =>
    drillHref(f, userId ? { assigneeId: userId } : { assigneeId: null, assignment: 'UNASSIGNED' }),
  /**
   * Un contador de abiertos ahora: la vista «Abiertos» de Soporte con su filtro. Sin los filtros del Resumen, que
   * esos contadores no aplican (dueño, 2026-12-21: 2A).
   */
  openCounter: (key: CounterKey) => {
    const none = emptyFilters('all');
    return `/tickets?${serializeFilters({ ...none, ...counterFilterPatch(none, key) })}`;
  },
};

// ─── Textos de los números ──────────────────────────────────────────────────

const COUNT = new Intl.NumberFormat('es-PY');
const SIGNED = new Intl.NumberFormat('es-PY', { signDisplay: 'exceptZero' });
const MONTH = new Intl.DateTimeFormat('es-PY', { month: 'long', timeZone: 'UTC' });
const WEEKDAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];

/** 1204 → "1.204". */
export function formatCount(n: number): string {
  return COUNT.format(n);
}

/** Un porcentaje (0–100) → "94,5 %": coma decimal y espacio duro antes del signo. */
export function formatPercent(pct: number, maxDecimals = 0): string {
  return `${new Intl.NumberFormat('es-PY', { maximumFractionDigits: maxDecimals }).format(pct)} %`;
}

/** Mediana en minutos → "18m", "6h 40m", "2d 5h" (el formato de la bandeja); sin dato, "—". */
export function formatMinutes(minutes: number | null): string {
  return minutes === null ? '—' : formatDuration(minutes);
}

/**
 * Comparación de "Ingresados" con los mismos días justo antes: "+12 % vs octubre" con "Mes anterior", si no
 * "vs período anterior". Sin ingresos antes no hay porcentaje: `null`.
 */
export function deltaLabel(
  t: { created: number; previousCreated: number },
  preset: PeriodPreset,
  from: string,
): string | null {
  if (t.previousCreated === 0) return null;
  const pct = Math.round(((t.created - t.previousCreated) / t.previousCreated) * 100);
  // Con "Mes anterior", `from` es el día 1: el día antes es del mes con el que se compara.
  const vs = preset === 'prev-month' ? MONTH.format(new Date(`${addDaysKey(from, -1)}T00:00:00Z`)) : 'período anterior';
  return `${SIGNED.format(pct)} % vs ${vs}`;
}

/** "128 tickets · 1.204 mensajes". */
export function resultLabel(t: { created: number; messages: number }): string {
  return `${formatCount(t.created)} ${t.created === 1 ? 'ticket' : 'tickets'} · ${formatCount(t.messages)} ${
    t.messages === 1 ? 'mensaje' : 'mensajes'
  }`;
}

/** "Actualizado 03.12 14:49" en hora de Paraguay. */
export function updatedLabel(at: Date): string {
  const v = toBusinessDateTimeInput(at.toISOString()); // 'YYYY-MM-DDTHH:mm'
  return `Actualizado ${v.slice(8, 10)}.${v.slice(5, 7)} ${v.slice(11)}`;
}

/** '2026-11-16' → 'LUN 16.11.2026'. */
export function dayTitle(day: string): string {
  return `${WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]} ${formatDayKey(day)}`;
}

// ─── Por día ────────────────────────────────────────────────────────────────

interface DayCounts {
  created: number;
  breached: number;
  /** Resueltos sin SLA vencido. Falta si el backend es anterior al campo: entonces lo no vencido va al resto. */
  resolvedNotBreached?: number;
}

/**
 * Las tres partes de la barra de un día en "Ingresos por día": vencidos, resueltos sin vencer y el resto (abiertos,
 * en curso, esperando o cerrados). No se pisan: un resuelto tarde es vencido. Suman lo ingresado ese día.
 */
export function daySegments(d: DayCounts): { breached: number; resolved: number; rest: number } {
  const breached = d.breached;
  const resolved = d.resolvedNotBreached ?? 0;
  return { breached, resolved, rest: Math.max(0, d.created - breached - resolved) };
}

// ─── Por cliente ────────────────────────────────────────────────────────────

interface ClientCount {
  clientId: string;
  name: string;
  count: number;
}

/**
 * Los `limit` clientes con más tickets y "Otros <n> clientes" con la suma del resto. Si el resto es uno solo, se
 * muestra con su nombre. `pct` es el largo de la barra, relativo a la más larga (Otros incluida).
 */
export function topClients(byClient: ClientCount[], limit = 5) {
  const shown = byClient.length <= limit + 1 ? byClient : byClient.slice(0, limit);
  const rest = byClient.slice(shown.length);
  const othersCount = rest.reduce((sum, r) => sum + r.count, 0);
  const max = Math.max(1, othersCount, ...shown.map((r) => r.count));
  const pct = (count: number) => Math.round((count / max) * 100);
  return {
    rows: shown.map((r) => ({ ...r, pct: pct(r.count) })),
    others: rest.length > 0 ? { clients: rest.length, count: othersCount, pct: pct(othersCount) } : null,
  };
}
