// ─── Bandeja de Soporte (#80) — reglas puras ────────────────────────────────
//
// Contadores ↔ filtros, chip y tarjeta de SLA, hora de la fila, textos vacíos, validación de "Nuevo ticket",
// "Kanban: X" y la espera de los eventos en vivo. Sin React ni Next: las prueba `tests/tickets-inbox.test.cjs`.

import { businessDayKey, toBusinessDateTimeInput } from '@/lib/business-time';
import { buildBackendQuery, type StatusTab, type TicketsFilters } from '@/lib/tickets-filters';
import { KANBAN_STATUS_LABEL } from '@/components/tickets/ticket-status-machine';
import type { KanbanTaskStatus, TicketStatus } from '@/types/ticket.types';

// ─── Contadores ↔ filtros (R4.4–R4.7, D1–D3) ──────────────────────────────

export type CounterKey =
  | { kind: 'total' }
  | { kind: 'unassigned' }
  | { kind: 'assigned' }
  | { kind: 'client'; id: string }
  | { kind: 'assignee'; id: string };

/**
 * ¿El contador está elegido? Solo en la vista «Abiertos» (ACTIVE): fuera de ella, el clic lleva a esa vista
 * con su filtro (R4.6).
 */
export function isCounterActive(current: TicketsFilters, key: CounterKey): boolean {
  if (current.status !== 'ACTIVE') return false;
  switch (key.kind) {
    case 'total':
      return !current.assignment && !current.assigneeId;
    case 'unassigned':
      return current.assignment === 'UNASSIGNED';
    case 'assigned':
      return current.assignment === 'ASSIGNED';
    case 'client':
      return current.clientId === key.id;
    case 'assignee':
      return current.assigneeId === key.id;
  }
}

/**
 * Lo que cambia en los filtros al hacer clic en un contador (R4.6): pasa a la vista «Abiertos» y aplica el
 * filtro del contador. Asignación y asesor se excluyen. Un segundo clic en el elegido lo quita; «Abiertos» no
 * tiene filtro propio, así que su segundo clic deja todo igual. El orden es solo de Resuelto: se limpia.
 */
export function counterFilterPatch(current: TicketsFilters, key: CounterKey): Partial<TicketsFilters> {
  const active = isCounterActive(current, key);
  const view: Partial<TicketsFilters> = { status: 'ACTIVE', sortBy: null, sortOrder: null };
  switch (key.kind) {
    case 'total':
      return { ...view, assignment: null, assigneeId: null };
    case 'unassigned':
    case 'assigned':
      return active
        ? { ...view, assignment: null }
        : { ...view, assignment: key.kind === 'unassigned' ? 'UNASSIGNED' : 'ASSIGNED', assigneeId: null };
    case 'client':
      return { ...view, clientId: active ? null : key.id };
    case 'assignee':
      return active ? { ...view, assigneeId: null } : { ...view, assigneeId: key.id, assignment: null };
  }
}

/**
 * Lo que cambia al elegir una pestaña. El orden es por pestaña (como hoy). Fuera de «Abiertos», la asignación y el
 * asesor de los contadores se limpian (B3): en otra pestaña el contador no se marca y el filtro quedaría invisible.
 */
export function tabChangePatch(tab: StatusTab): Partial<TicketsFilters> {
  const patch: Partial<TicketsFilters> = { status: tab, sortBy: null, sortOrder: null };
  if (tab !== 'ACTIVE') Object.assign(patch, { assignment: null, assigneeId: null });
  return patch;
}

/**
 * Parámetros de `GET …/tickets/counters` (R4.4, R4.10): los mismos filtros que la lista, sin estado ni orden.
 * El backend ignora esos y aplica "cada grupo ignora su propio filtro" (D3).
 */
export function countersQuery(filters: TicketsFilters): Record<string, string | number | undefined> {
  const { status, sortBy, sortOrder, ...rest } = buildBackendQuery(filters);
  return rest;
}

/**
 * Qué hacer cuando falla `GET …/tickets/counters` (#80 B2). Un 403 no cambia (portal o rol Cliente, R4.11): el bloque
 * se esconde para siempre. Cualquier otro error (caída, redeploy, red) es pasajero: se esconde mientras falle y se
 * vuelve a pedir (R4.9).
 */
export function countersFailure(statusCode: number | undefined): 'forbidden' | 'retry' {
  return statusCode === 403 ? 'forbidden' : 'retry';
}

/** ¿Hay búsqueda o algún filtro en la lista? Decide el texto del estado vacío (R2.8). */
export function hasListFilters(f: TicketsFilters): boolean {
  return countersFiltered(f) || !!f.clientId || !!f.assigneeId || !!f.assignment;
}

/**
 * ¿Los contadores dicen «con filtros»? (D1) La búsqueda y las facetas sí. Cliente, asesor y asignación solo fuera de
 * la vista «Abiertos»: ahí son las elecciones de los mismos contadores y se ven marcadas; en otra pestaña (por ejemplo
 * "Ver listado" del dashboard con un cliente) no se ven en ningún lado (B3).
 */
export function countersFiltered(f: TicketsFilters): boolean {
  return (
    (f.status !== 'ACTIVE' && (!!f.clientId || !!f.assigneeId || !!f.assignment)) ||
    !!f.search ||
    !!f.projectId ||
    !!f.categoryConfigId ||
    f.criticality.length > 0 ||
    f.category.length > 0 ||
    f.slaOutcome.length > 0 ||
    !!f.overshootBucket ||
    !!f.resolvedFrom ||
    !!f.resolvedTo
  );
}

// ─── Duraciones ───────────────────────────────────────────────────────────

/** Minutos → "36m", "1h 40m", "3h 07m", "5h", "1d 2h" o "2d", como en el mockup. */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${hours}h`;
  return `${mins}m`;
}

const ms = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
};
const minutesBetween = (from: number, to: number) => (to - from) / 60000;

// ─── Chip de SLA de la fila (R2.7, D17) ───────────────────────────────────

export interface SlaFields {
  status: TicketStatus;
  createdAt: string;
  responseDeadline?: string | null;
  resolutionDeadline?: string | null;
  firstResponseAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  slaResponseBreached?: boolean;
  slaResolutionBreached?: boolean;
}

/**
 * `none`: sin chip. `ok`, `risk` y `breach`: abiertos. `met`, `missed` y `nosla`: Resuelto
 * ("Cumplido", "Breach +X" y "Sin SLA").
 */
export type SlaChipState = 'none' | 'ok' | 'risk' | 'breach' | 'met' | 'missed' | 'nosla';

export interface SlaChip {
  state: SlaChipState;
  label: string;
  /** Plazo al que se refiere el chip de un abierto. */
  which: 'response' | 'resolution' | null;
}

/** El 80 % del plazo, el mismo umbral del aviso del cron (`sla-cron.service.ts`). */
const RISK_RATIO = 0.8;

const WHICH_LABEL = { response: 'Respuesta', resolution: 'Resolución' } as const;

/**
 * Chip de SLA (R2.7).
 * - Nuevo y En curso: el plazo vigente es el de respuesta mientras no haya primera respuesta (o, sin plazo de
 *   respuesta, el de resolución); después, el de resolución. Vencido si el cron lo marcó o si el plazo vigente
 *   ya pasó; en riesgo desde el 80 % consumido, medido desde la creación como el cron; si no, lo que falta.
 * - Resuelto: el resultado, con la misma regla de `SlaBadge` (`ticket-resolved-badges.tsx`).
 * - Cancelado y En revisión: solo si quedó vencido, sin seguir contando.
 *
 * `long` es la cabecera del ticket, que aclara el plazo ("Resolución vence en 28m", 4A).
 */
export function slaChip(t: SlaFields, now: Date, opts: { long?: boolean } = {}): SlaChip {
  const flagged = !!t.slaResponseBreached || !!t.slaResolutionBreached;

  if (t.status === 'RESOLVED') {
    const response = ms(t.responseDeadline);
    const resolution = ms(t.resolutionDeadline);
    if (response === null && resolution === null) return { state: 'nosla', label: 'Sin SLA', which: null };
    if (!flagged) return { state: 'met', label: 'Cumplido', which: null };
    const closed = ms(t.closedAt);
    const deadline = resolution ?? response;
    const over = closed !== null && deadline !== null ? minutesBetween(deadline, closed) : 0;
    return { state: 'missed', label: over >= 1 ? `Breach +${formatDuration(over)}` : 'Breach', which: null };
  }

  if (t.status !== 'OPEN' && t.status !== 'IN_PROGRESS') {
    return flagged ? { state: 'breach', label: 'Vencido', which: null } : { state: 'none', label: '', which: null };
  }

  const nowMs = now.getTime();
  const responseDeadline = ms(t.responseDeadline);
  const which: 'response' | 'resolution' =
    !t.firstResponseAt && responseDeadline !== null ? 'response' : 'resolution';
  const deadline = which === 'response' ? responseDeadline : ms(t.resolutionDeadline);
  const prefix = opts.long ? `${WHICH_LABEL[which]} ` : '';
  const late = (over: number, source: 'response' | 'resolution'): SlaChip => {
    const text = over >= 1 ? `+${formatDuration(over)}` : '';
    const label = opts.long
      ? `${WHICH_LABEL[source]} vencida ${text}`.trim()
      : `Vencido ${text}`.trim();
    return { state: 'breach', label, which: source };
  };

  if (deadline !== null && nowMs >= deadline) return late(minutesBetween(deadline, nowMs), which);

  if (flagged) {
    // Lo marcó el cron, pero el plazo vigente no pasó: la respuesta llegó tarde.
    const firstResponse = ms(t.firstResponseAt);
    if (t.slaResponseBreached && responseDeadline !== null) {
      return late(minutesBetween(responseDeadline, firstResponse ?? nowMs), 'response');
    }
    return late(0, which);
  }

  if (deadline === null) return { state: 'none', label: '', which: null };

  const created = ms(t.createdAt) ?? nowMs;
  const remaining = minutesBetween(nowMs, deadline);
  const consumed = (nowMs - created) / (deadline - created);
  if (consumed >= RISK_RATIO) {
    return { state: 'risk', label: `${prefix}${opts.long ? 'vence' : 'Vence'} en ${formatDuration(remaining)}`, which };
  }
  return {
    state: 'ok',
    label: opts.long ? `${prefix}vence en ${formatDuration(remaining)}` : formatDuration(remaining),
    which,
  };
}

// ─── Tarjeta SLA del ticket (R3.6) ────────────────────────────────────────

export interface SlaLine {
  /** `none`: el ticket se cerró sin que ocurriera, antes del plazo. */
  state: 'met' | 'ok' | 'risk' | 'breach' | 'none';
  label: string;
  /** Consumo del plazo, de 0 a 1, para la barra. */
  progress: number;
  deadline: string;
  /** Hora real de la primera respuesta o de la resolución. */
  doneAt: string | null;
}

function slaLine(
  t: SlaFields,
  now: Date,
  deadlineIso: string | null | undefined,
  doneAtIso: string | null | undefined,
  flagged: boolean,
  notDone: string,
): SlaLine | null {
  const deadline = ms(deadlineIso);
  if (deadline === null || !deadlineIso) return null;
  const created = ms(t.createdAt) ?? deadline;
  const done = ms(doneAtIso);
  // Resuelto, cancelado o en revisión: deja de contar al cerrar.
  const frozenAt = t.status === 'OPEN' || t.status === 'IN_PROGRESS' ? null : ms(t.resolvedAt) ?? ms(t.closedAt);
  const end = done ?? frozenAt ?? now.getTime();
  const span = deadline - created;
  const progress = span > 0 ? Math.min(1, Math.max(0, (end - created) / span)) : 1;
  const base = { progress, deadline: deadlineIso, doneAt: done !== null ? doneAtIso ?? null : null };
  const over = minutesBetween(deadline, end);
  const late = (): SlaLine => ({ ...base, state: 'breach', label: over >= 1 ? `Vencida +${formatDuration(over)}` : 'Vencida' });

  if (done !== null) {
    return done <= deadline && !flagged
      ? { ...base, state: 'met', label: `Cumplida en ${formatDuration(minutesBetween(created, done))}` }
      : late();
  }
  if (end >= deadline || flagged) return late();
  if (frozenAt !== null) return { ...base, state: 'none', label: notDone };
  return {
    ...base,
    state: progress >= RISK_RATIO ? 'risk' : 'ok',
    label: `Vence en ${formatDuration(minutesBetween(end, deadline))}`,
  };
}

/** Las dos líneas de la tarjeta SLA (R3.6). Sin plazo, la línea es `null`; sin ninguna, "Sin SLA". */
export function slaDeadlineCard(t: SlaFields, now: Date): { response: SlaLine | null; resolution: SlaLine | null } {
  return {
    response: slaLine(t, now, t.responseDeadline, t.firstResponseAt, !!t.slaResponseBreached, 'Sin respuesta'),
    resolution: slaLine(t, now, t.resolutionDeadline, t.resolvedAt, !!t.slaResolutionBreached, 'Sin resolver'),
  };
}

// ─── Hora de la fila (R2.6, D16) ──────────────────────────────────────────

const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** 'YYYY-MM-DD' del día anterior, sin pasar por la zona del dispositivo. */
function previousDayKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Hora de la fila en hora de Paraguay: "HH:mm" hoy, "ayer" o "29 nov". */
export function rowTime(createdAtIso: string, now: Date): string {
  const local = toBusinessDateTimeInput(createdAtIso); // 'YYYY-MM-DDTHH:mm' de Paraguay
  const day = local.slice(0, 10);
  const today = businessDayKey(now);
  if (day === today) return local.slice(11, 16);
  if (day === previousDayKey(today)) return 'ayer';
  return `${Number(day.slice(8, 10))} ${MONTHS_SHORT[Number(day.slice(5, 7)) - 1]}`;
}

// ─── Estado vacío (R2.8) ──────────────────────────────────────────────────

const EMPTY_BY_TAB: Record<StatusTab, string> = {
  OPEN: 'No hay tickets nuevos',
  IN_PROGRESS: 'No hay tickets en curso',
  IN_REVIEW: 'No hay tickets en revisión',
  RESOLVED: 'No hay tickets resueltos',
  CLOSED: 'No hay tickets cancelados',
  ACTIVE: 'No hay tickets abiertos',
  all: 'No hay tickets de soporte aún',
};

export function emptyStateText(tab: StatusTab, hasFilters: boolean): { title: string; hint: string | null } {
  if (hasFilters) {
    return { title: 'Ningún ticket coincide con los filtros.', hint: 'Limpiá los filtros para ver todos.' };
  }
  return { title: EMPTY_BY_TAB[tab], hint: null };
}

// ─── "Nuevo ticket" (R0.2, D12) ───────────────────────────────────────────

export interface NewTicketDraft {
  clientId: string;
  projectId: string;
  title: string;
  ticketTypeId: string;
  categoryConfigId: string;
}

/**
 * Las reglas del alta por staff de la bandeja de hoy, con los mismos textos. El tipo se exige solo si el
 * proyecto tiene tipos, y la categoría interna solo si la org tiene: con la lista vacía, exigirlos dejaría el
 * alta bloqueada sin salida (#48 T11).
 */
export function validateNewTicketDraft(
  draft: NewTicketDraft,
  ctx: { hasTypes: boolean; hasCategories: boolean },
): { ok: true } | { ok: false; title: string; message: string } {
  if (!draft.clientId || !draft.projectId || !draft.title.trim()) {
    return { ok: false, title: 'Error', message: 'Completa todos los campos requeridos' };
  }
  if (ctx.hasTypes && !draft.ticketTypeId) {
    return {
      ok: false,
      title: 'Falta el tipo',
      message: 'Elegí el tipo de solicitud para que el ticket se pueda resolver',
    };
  }
  if (ctx.hasCategories && !draft.categoryConfigId) {
    return {
      ok: false,
      title: 'Falta la categoría interna',
      message: 'Sin categoría interna el ticket no se va a poder resolver (candado de tipificación)',
    };
  }
  return { ok: true };
}

// ─── "Kanban: X" (2A) ─────────────────────────────────────────────────────

/**
 * Columnas del kanban que corresponden a cada estado del ticket. Es el mapeo de `ticket.service.ts` del
 * backend en los dos sentidos: `mapTicketStatusToTaskStatus` (ticket → tarea) y `syncTicketFromTaskMove`
 * (BACKLOG y TODO → Nuevo, IN_PROGRESS → En curso, DONE → Resuelto).
 */
const KANBAN_MATCHES: Record<TicketStatus, KanbanTaskStatus[]> = {
  OPEN: ['BACKLOG', 'TODO'],
  IN_PROGRESS: ['IN_PROGRESS'],
  IN_REVIEW: ['IN_REVIEW'],
  RESOLVED: ['IN_REVIEW', 'DONE'],
  CLOSED: ['DONE'],
};

/** "Kanban: X" solo cuando la columna no corresponde al estado del ticket (2A); si no, `null`. */
export function kanbanLabel(
  status: TicketStatus,
  mappedStatus: KanbanTaskStatus | null | undefined,
): string | null {
  if (!mappedStatus || KANBAN_MATCHES[status].includes(mappedStatus)) return null;
  return KANBAN_STATUS_LABEL[mappedStatus] ?? mappedStatus;
}

// ─── Horario hábil (R3.6) ─────────────────────────────────────────────────

const DAY_NAMES = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

export interface BusinessHoursConfig {
  businessHoursStart: string;
  businessHoursEnd: string;
  businessDays: string; // '1,2,3,4,5' (1 = lunes)
}

/** "lunes a viernes, 08:30 a 17:30" o "lunes, miércoles y viernes, 08:30 a 17:30". */
export function businessHoursLabel(bh: BusinessHoursConfig | null | undefined): string | null {
  if (!bh?.businessHoursStart || !bh.businessHoursEnd) return null;
  const days = bh.businessDays
    .split(',')
    .map(Number)
    .filter((d) => d >= 1 && d <= 7)
    .sort((a, b) => a - b);
  if (days.length === 0) return null;
  const contiguous = days.length >= 3 && days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  const names = days.map((d) => DAY_NAMES[d]);
  const daysText = contiguous
    ? `${names[0]} a ${names[names.length - 1]}`
    : names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `${daysText}, ${bh.businessHoursStart} a ${bh.businessHoursEnd}`;
}

// ─── Pie de la bandeja ────────────────────────────────────────────────────

/** Páginas del pie: todas hasta 7; con más, la primera, la última y las vecinas, con elipsis. */
export function pageItems(totalPages: number, current: number): (number | 'ellipsis')[] {
  if (totalPages <= 1) return [];
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const items: (number | 'ellipsis')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);
  if (left > 2) items.push('ellipsis');
  for (let p = left; p <= right; p++) items.push(p);
  if (right < totalPages - 1) items.push('ellipsis');
  items.push(totalPages);
  return items;
}

// ─── Espera de los eventos en vivo (R4.9, O1) ─────────────────────────────

/** Junta una ráfaga en una sola llamada: corre `fn` `waitMs` después del último `trigger`. */
export function createDebouncer(fn: () => void, waitMs: number): { trigger: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    trigger: () => {
      cancel();
      timer = setTimeout(() => {
        timer = null;
        fn();
      }, waitMs);
    },
    cancel,
  };
}
