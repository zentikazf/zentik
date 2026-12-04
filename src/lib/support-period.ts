// ─── Período de la sección Soporte — funciones puras ─────────────────────
//
// El Resumen y el "Período de ingreso" de la bandeja (S4, S6). Todo trabaja con claves de día 'YYYY-MM-DD' de
// Paraguay y aritmética UTC de solo fecha: sin hora, no hay corrimiento por zona ni por horario de verano.
// "Hoy" es siempre un parámetro (los llamadores pasan `businessDayKey()`), así esto se prueba sin reloj.

export type PeriodPreset = 'all' | 'today' | '7d' | '30d' | 'prev-month' | 'range';

const DAY_MS = 86_400_000;

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** 'YYYY-MM-DD' corrido `days` días (negativo para atrás). */
export function addDaysKey(dayKey: string, days: number): string {
  return new Date(Date.parse(`${dayKey}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Días del período contando los dos bordes: hoy..hoy es 1. */
export function daysInRange(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/**
 * Bordes de un atajo. "Rango" no tiene bordes propios (los elige el usuario): el tipo obliga al llamador a
 * resolverlo antes.
 */
export function presetRange(
  preset: Exclude<PeriodPreset, 'range'>,
  todayKey: string,
): { from: string | null; to: string | null } {
  switch (preset) {
    case 'all':
      return { from: null, to: null };
    case 'today':
      return { from: todayKey, to: todayKey };
    case '7d':
      return { from: addDaysKey(todayKey, -6), to: todayKey };
    case '30d':
      return { from: addDaysKey(todayKey, -29), to: todayKey };
    case 'prev-month': {
      // El día antes del 1 de este mes es el último del anterior.
      const to = addDaysKey(`${todayKey.slice(0, 7)}-01`, -1);
      return { from: `${to.slice(0, 7)}-01`, to };
    }
  }
}

const PRESETS: Exclude<PeriodPreset, 'range'>[] = ['all', 'today', '7d', '30d', 'prev-month'];

/** El atajo que da exactamente estos bordes hoy; cualquier otro período es 'range'. */
export function detectPreset(from: string | null, to: string | null, todayKey: string): PeriodPreset {
  return (
    PRESETS.find((preset) => {
      const range = presetRange(preset, todayKey);
      return range.from === from && range.to === to;
    }) ?? 'range'
  );
}

/** '2026-11-16' → '16.11.2026'. */
export function formatDayKey(dayKey: string): string {
  const [year, month, day] = dayKey.split('-');
  return `${day}.${month}.${year}`;
}

/**
 * Texto del período: 'Noviembre 2026' si es un mes entero, '16.11.2026' si es un día, '01.11.2026 – 15.11.2026',
 * 'Desde …' / 'Hasta …' con un solo borde y null sin período.
 */
export function periodLabel(from: string | null, to: string | null): string | null {
  if (from && to) {
    if (from === to) return formatDayKey(from);
    const wholeMonth =
      from.endsWith('-01') && from.slice(0, 7) === to.slice(0, 7) && addDaysKey(to, 1).endsWith('-01');
    if (wholeMonth) return `${MONTHS[Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`;
    return `${formatDayKey(from)} – ${formatDayKey(to)}`;
  }
  if (from) return `Desde ${formatDayKey(from)}`;
  if (to) return `Hasta ${formatDayKey(to)}`;
  return null;
}
