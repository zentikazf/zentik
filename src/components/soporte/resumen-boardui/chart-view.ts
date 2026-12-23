import type { PeriodPreset } from '@/lib/support-period';
import { daySegments, dayTitle, deltaLabel, formatCount, formatPercent } from '@/lib/support-summary';
import type { TicketsSummary } from '@/services/ticket.service';

// The headlines of the BoardUI chart cards of the Resumen (a label over a figure, a chip and a line under it) and
// the day axis of "Ingresos por día".

export interface Headline {
  label: string;
  value: number;
  chip: string | null;
  sub: string;
}

type Day = TicketsSummary['byDay'][number];

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** With many days, one label every few: about ten along the axis. */
export const axisStep = (count: number) => Math.max(1, Math.ceil(count / 10));

/** "19 nov" on the first label and where the month changes, then only the day ("22"); `null` between labels. */
export function axisLabel(days: Day[], index: number, step: number): string | null {
  if (index % step !== 0) return null;
  const [, month, day] = days[index].day.split('-');
  const sameMonth = index > 0 && days[index - step].day.slice(5, 7) === month;
  return sameMonth ? String(Number(day)) : `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}

/**
 * The period total with its change against the previous period, like BoardUI's chart cards; while a day is hovered
 * or focused, that day and its three parts instead.
 */
export function chartHeadline(
  t: { created: number; previousCreated: number },
  preset: PeriodPreset,
  from: string,
  day: Day | null,
): Headline {
  if (day) {
    const s = daySegments(day);
    return {
      label: dayTitle(day.day),
      value: day.created,
      chip: null,
      sub: `SLA vencido ${formatCount(s.breached)} · Resueltos ${formatCount(s.resolved)} · Resto ${formatCount(s.rest)}`,
    };
  }
  // deltaLabel: "+150 % vs período anterior", or the month with "Mes anterior".
  const [chip, vs = 'período anterior'] = deltaLabel(t, preset, from)?.split(' vs ') ?? [null];
  return {
    label: 'Ingresos por día',
    value: t.created,
    chip,
    sub: `${formatCount(t.previousCreated)} en ${vs === 'período anterior' ? 'el período anterior' : vs}`,
  };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** "Por cliente": how many clients had tickets; while a row is hovered or focused, that client and its share. */
export function clientHeadline(byClient: { count: number }[], row: { name: string; count: number } | null): Headline {
  if (!row) {
    const n = byClient.length;
    return { label: 'Por cliente', value: n, chip: null, sub: `${plural(n, 'cliente', 'clientes')} con tickets en el período` };
  }
  const total = byClient.reduce((sum, r) => sum + r.count, 0);
  return {
    label: row.name,
    value: row.count,
    chip: total > 0 ? formatPercent((row.count / total) * 100) : null,
    sub: `de ${formatCount(total)} ${plural(total, 'ticket', 'tickets')} del período`,
  };
}

/** "Por asesor": how many advisers had tickets, and the unassigned ones if any. */
export function assigneeHeadline(byAssignee: { userId: string | null; count: number }[]): Headline {
  const n = byAssignee.filter((r) => r.userId).length;
  const unassigned = byAssignee.find((r) => !r.userId)?.count ?? 0;
  const sub = `${plural(n, 'asesor', 'asesores')} con tickets`;
  return { label: 'Por asesor', value: n, chip: null, sub: unassigned > 0 ? `${sub} · ${formatCount(unassigned)} sin asignar` : sub };
}
