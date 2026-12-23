'use client';

import { useId, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { cn } from '@/lib/utils';
import { formatDayKey } from '@/lib/support-period';
import { dayTitle, daySegments, drill, formatCount, type ResumenFilters } from '@/lib/support-summary';
import type { TicketsSummary } from '@/services/ticket.service';

type Day = TicketsSummary['byDay'][number];
type SegmentKey = keyof ReturnType<typeof daySegments>;

/** Margen de arriba del gráfico: la zona clicable de cada día empieza ahí. */
const PLOT_TOP = 8;
/** Alto mínimo de una parte con tickets, y el hueco entre partes cuando el alto de la barra alcanza. */
const MIN_SEGMENT = 2;
const SEGMENT_GAP = 2;

/**
 * De abajo hacia arriba. Los vencidos llevan rayas además del rojo (en modo oscuro el rojo y el verde se confunden):
 * su relleno es el patrón, sin clase de color, porque la clase le ganaría al atributo `fill`.
 */
const SEGMENTS: { key: SegmentKey; label: string; className?: string }[] = [
  { key: 'breached', label: 'SLA vencido' },
  { key: 'resolved', label: 'Resueltos', className: 'fill-success' },
  { key: 'rest', label: 'Resto', className: 'fill-muted-foreground' },
];

export const dayLabel = (d: Day) => {
  const s = daySegments(d);
  return `${formatDayKey(d.day)}: ingresados ${d.created}, SLA vencido ${s.breached}, resueltos ${s.resolved}, resto ${s.rest}. Ver en Soporte`;
};

/**
 * Las partes con tickets, en píxeles: proporcionales a lo que aportan, ninguna por debajo de `MIN_SEGMENT`, con un
 * hueco entre ellas si entra. La parte más grande absorbe lo que el mínimo agrega, así la barra mide lo mismo.
 */
export function stackSegments(d: Day, top: number, height: number) {
  const counts = daySegments(d);
  const parts = SEGMENTS.filter((s) => counts[s.key] > 0);
  const gap = parts.length > 1 && height >= parts.length * (MIN_SEGMENT + SEGMENT_GAP) ? SEGMENT_GAP : 0;
  const room = height - gap * (parts.length - 1);
  const heights = parts.map((s) => Math.max(MIN_SEGMENT, (counts[s.key] / d.created) * room));
  const largest = heights.indexOf(Math.max(...heights));
  heights[largest] -= heights.reduce((a, b) => a + b, 0) - room;

  let y = top + height;
  return parts.map((s, i) => {
    y -= heights[i];
    const segment = { ...s, y, height: heights[i] };
    y -= gap;
    return segment;
  });
}

/**
 * "Ingresos por día" (S6). Cada barra es un enlace de verdad (`<a>` del SVG, con teclado y "abrir en otra
 * pestaña") a la bandeja con ese día; toda la columna es clicable, no solo la barra. La barra se parte en vencidos
 * (rojo con rayas), resueltos (verde) y el resto (gris), que suman lo ingresado ese día.
 */
export function DailyChart({ days, filters }: { days: Day[]; filters: ResumenFilters }) {
  const router = useRouter();
  const ids = useId().replace(/[^a-zA-Z0-9]/g, '');
  const hatchId = `hatch-${ids}`;
  // Con muchos días, una etiqueta cada tanto.
  const step = Math.ceil(days.length / 10);

  const open = (e: MouseEvent, href: string) => {
    // Con un modificador o la rueda, el navegador abre otra pestaña.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    router.push(href);
  };

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={days} margin={{ top: PLOT_TOP, right: 4, bottom: 0, left: -12 }}>
          <defs>
            <HatchPattern id={hatchId} />
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={36}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
          />
          <XAxis
            dataKey="day"
            interval={0}
            tickLine={false}
            axisLine={false}
            height={24}
            tick={(p: { x: number; y: number; index: number; payload: { value: string } }) =>
              p.index % step === 0 ? (
                <text x={p.x} y={p.y + 14} textAnchor="middle" fontSize={11} className="fill-muted-foreground">
                  {p.payload.value.slice(8, 10)}
                </text>
              ) : (
                <g />
              )
            }
          />
          <Tooltip cursor={{ fill: 'var(--muted)' }} isAnimationActive={false} content={DayTooltip} />
          <Bar
            dataKey="created"
            minPointSize={2}
            maxBarSize={40}
            isAnimationActive={false}
            shape={(props: unknown) => {
              const p = props as { x: number; y: number; width: number; height: number; payload: Day };
              const href = drill.day(filters, p.payload.day);
              const clipId = `bar-${ids}-${p.payload.day}`;
              return (
                <a href={href} onClick={(e) => open(e, href)} aria-label={dayLabel(p.payload)} className="group cursor-pointer">
                  <rect x={p.x} y={PLOT_TOP} width={p.width} height={Math.max(0, p.y + p.height - PLOT_TOP)} fill="transparent" />
                  {p.payload.created === 0 ? (
                    <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={1} className="fill-muted-foreground opacity-50" />
                  ) : (
                    <>
                      <clipPath id={clipId}>
                        <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={3} />
                      </clipPath>
                      <g
                        clipPath={`url(#${clipId})`}
                        className="transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80"
                      >
                        {stackSegments(p.payload, p.y, p.height).map((s) => (
                          <rect
                            key={s.key}
                            x={p.x}
                            y={s.y}
                            width={p.width}
                            height={s.height}
                            className={s.className}
                            fill={s.key === 'breached' ? `url(#${hatchId})` : undefined}
                          />
                        ))}
                      </g>
                    </>
                  )}
                </a>
              );
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Rojo con rayas a 45°, del color de la tarjeta: los vencidos se distinguen sin depender del color. */
function HatchPattern({ id }: { id: string }) {
  return (
    <pattern id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width={5} height={5} className="fill-destructive" />
      <line x1={0} y1={0} x2={0} y2={5} strokeWidth={2} className="stroke-card" strokeOpacity={0.55} />
    </pattern>
  );
}

/** La muestra de color de cada parte, para la leyenda y el tooltip. Los vencidos llevan las mismas rayas. */
export function SegmentSwatch({ segment, className }: { segment: SegmentKey; className?: string }) {
  return (
    <i
      aria-hidden
      className={cn(
        'inline-block h-2.5 w-2.5 shrink-0 rounded-sm',
        segment === 'breached' && 'bg-destructive bg-[repeating-linear-gradient(45deg,transparent_0_2px,var(--card)_2px_3px)]',
        segment === 'resolved' && 'bg-success',
        segment === 'rest' && 'bg-muted-foreground',
        className,
      )}
    />
  );
}

export const SEGMENT_LABELS = SEGMENTS.map(({ key, label }) => ({ key, label }));

function DayTooltip({ active, payload }: TooltipProps<number, string>) {
  const day = payload?.[0]?.payload as Day | undefined;
  if (!active || !day) return null;
  const counts = daySegments(day);
  return (
    <div className="grid min-w-44 gap-1 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <span className="font-mono text-[11px] font-semibold tracking-wide">{dayTitle(day.day)}</span>
      <TooltipLine label="Ingresados" value={day.created} />
      {SEGMENTS.map((s) => (
        <TooltipLine key={s.key} label={s.label} value={counts[s.key]} swatch={s.key} />
      ))}
      {day.created > 0 && (
        <span className="mt-0.5 font-medium underline underline-offset-2">
          {day.created === 1 ? 'Verlo en Soporte' : `Ver los ${formatCount(day.created)} en Soporte`}
        </span>
      )}
    </div>
  );
}

function TooltipLine({ label, value, swatch }: { label: string; value: number; swatch?: SegmentKey }) {
  return (
    <span className="flex items-center justify-between gap-4">
      <span className="inline-flex items-center gap-1.5">
        {swatch && <SegmentSwatch segment={swatch} />}
        {label}
      </span>
      <b className="font-mono font-semibold tabular-nums">{formatCount(value)}</b>
    </span>
  );
}
