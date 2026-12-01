// ─── Hora de Paraguay (#77) ──────────────────────────────────────────────────
//
// El negocio trabaja en hora de Paraguay, como facturación y el SLA del backend. Todo cálculo de calendario
// del front pasa por acá con `America/Asuncion` explícito, nunca con el reloj del dispositivo: en Paraguay
// coinciden, pero en otro huso se corre la hora o la fecha.
//
// La zona sale de la tzdata (Intl) y no de un `-03:00` fijo, igual que en `hours-month.ts` e
// `invoice-period.ts`: Paraguay tuvo horario de verano hasta 2024, y las fechas viejas tienen que caer en
// su hora real.

const BUSINESS_TZ = 'America/Asuncion';

/**
 * Instante → 'YYYY-MM-DDTHH:mm' en hora de Paraguay: el valor de un `<input type="datetime-local">`.
 *
 * Se arma con `formatToParts` y no con `format()`, porque el orden y los separadores del texto dependen del
 * locale y de la versión de ICU. `hourCycle: 'h23'` evita el "24" que algunos motores dan a la medianoche.
 */
export function toBusinessDateTimeInput(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const p: Record<string, string> = {};
  for (const { type, value } of parts) p[type] = value;
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * 'YYYY-MM-DDTHH:mm' en hora de Paraguay (el valor del input) → ISO UTC. Es la inversa de
 * `toBusinessDateTimeInput`: editar una reunión y guardarla sin cambios la deja en el mismo instante.
 *
 * Lee la hora como si fuera UTC y le resta el desfase de Paraguay, como `asuncionInstant` en el backend. El
 * desfase se mide dos veces, la segunda en el instante ya corregido: con una sola medición, las horas que
 * siguieron a un cambio de horario (hasta 2024) volvían corridas una hora. La hora que se repetía al terminar
 * el horario de verano vuelve a su primera vez: el input no distingue las dos.
 */
export function fromBusinessDateTimeInput(value: string): string {
  const wall = Date.parse(`${value}Z`);
  const offsetAt = (t: number) => Date.parse(`${toBusinessDateTimeInput(new Date(t).toISOString())}Z`) - t;
  return new Date(wall - offsetAt(wall - offsetAt(wall))).toISOString();
}

/**
 * Instante → 'YYYY-MM-DD' del día de Paraguay: el valor de un `<input type="date">`. Sin argumento es "hoy" en
 * Paraguay (#76). Para "hoy" no sirve `new Date().toISOString().slice(0, 10)`: da el día UTC, que desde las
 * 21:00 de Paraguay ya es mañana.
 */
export function businessDayKey(date: Date = new Date()): string {
  return toBusinessDateTimeInput(date.toISOString()).slice(0, 10);
}

/**
 * Fecha sin hora ('YYYY-MM-DD…': `dueDate`, `Holiday.date`, el día de un burndown) → medianoche local de esa
 * fecha, para mostrarla con el formato de siempre (patrón de `formatWorkedOn`, `lib/utils.ts`). Leída como
 * instante con `new Date(...)`, la medianoche UTC en que llega cae a las 21:00 del día anterior en Paraguay.
 */
export function parseDateOnly(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00`);
}
