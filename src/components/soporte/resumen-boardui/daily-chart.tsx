'use client';

import { useId, useState, type MouseEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { dayLabel, stackSegments } from '@/components/soporte/resumen/resumen-chart';
import { businessDayKey } from '@/lib/business-time';
import { detectPreset } from '@/lib/support-period';
import { drill, type ResumenFilters } from '@/lib/support-summary';
import type { TicketsSummary } from '@/services/ticket.service';
import { cx } from '@/utils/cx';
import { Card } from './cards';
import { axisLabel, axisStep, chartHeadline } from './chart-view';

type Day = TicketsSummary['byDay'][number];
type SegmentKey = 'breached' | 'resolved' | 'rest';

/** Margen de arriba del gráfico: la zona clicable de cada día empieza ahí. */
const PLOT_TOP = 8;

// Probados contra el fondo de la tarjeta (#f5f5f5 y #171717) para daltonismo; los vencidos llevan además rayas.
// El relleno de los vencidos es el patrón: una clase de color le ganaría al atributo `fill`.
const FILL: Record<SegmentKey, string | undefined> = {
  breached: undefined,
  resolved: 'fill-emerald-600 dark:fill-emerald-400',
  rest: 'fill-neutral-300 dark:fill-neutral-700',
};

const LEGEND: { key: SegmentKey; label: string; dot: string }[] = [
  {
    key: 'breached',
    label: 'SLA vencido',
    dot: 'bg-rose-500 bg-[repeating-linear-gradient(45deg,transparent_0_2px,var(--color-background-secondary-default)_2px_3px)]',
  },
  { key: 'resolved', label: 'Resueltos', dot: 'bg-emerald-600 dark:bg-emerald-400' },
  { key: 'rest', label: 'Resto', dot: 'bg-neutral-300 dark:bg-neutral-700' },
];

/** Rectángulo con las esquinas de arriba redondeadas: la barra apoya plana en la base. */
function topRounded(x: number, y: number, w: number, h: number, r = 4) {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h}V${y + rr}A${rr},${rr} 0 0 1 ${x + rr},${y}H${x + w - rr}A${rr},${rr} 0 0 1 ${x + w},${y + rr}V${y + h}Z`;
}

/**
 * "Ingresos por día" como las tarjetas de gráfico de BoardUI: arriba el total del período con su cambio y la
 * leyenda; al pasar o enfocar un día, ese día y sus tres partes. Cada barra sigue siendo un enlace a la bandeja con
 * ese día, y toda la columna es clicable. `children` va debajo del gráfico (la franja por estado).
 */
export function DailyCard({ summary, filters, children }: { summary: TicketsSummary; filters: ResumenFilters; children?: ReactNode }) {
  const router = useRouter();
  const ids = useId().replace(/[^a-zA-Z0-9]/g, '');
  const hatchId = `hatch-${ids}`;
  const days = summary.byDay;
  const step = axisStep(days.length);
  const [active, setActive] = useState<number | null>(null);
  const day = active !== null && active < days.length ? days[active] : null;
  const preset = detectPreset(filters.createdFrom, filters.createdTo, businessDayKey());
  const head = chartHeadline(summary.totals, preset, filters.createdFrom, day);

  const open = (e: MouseEvent, href: string) => {
    // Con un modificador o la rueda, el navegador abre otra pestaña.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    router.push(href);
  };

  return (
    <Card
      id="resumen-por-dia"
      head={head}
      animKey={day?.day ?? 'total'}
      aside={
        <div className="flex shrink-0 flex-col gap-1 sm:items-end">
          <ul className="flex flex-wrap items-center gap-4 text-body-2-medium text-text-secondary">
            {LEGEND.map((s) => (
              // Margen y no `gap`: la tele no separa el texto suelto.
              <li key={s.key} className="flex items-center">
                <span aria-hidden className={cx('me-1.5 size-2.5 shrink-0 rounded-full', s.dot)} />
                {s.label}
              </li>
            ))}
          </ul>
          <span className="text-caption-1-medium text-text-tertiary">Clic en un día para verlo en Soporte</span>
        </div>
      }
    >
      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={days}
            margin={{ top: PLOT_TOP, right: 6, bottom: 0, left: 0 }}
            barCategoryGap="18%"
            onMouseMove={(state) => {
              const index = Number(state?.activeTooltipIndex);
              setActive(state?.isTooltipActive && Number.isFinite(index) ? index : null);
            }}
            onMouseLeave={() => setActive(null)}
          >
            <defs>
              <HatchPattern id={hatchId} />
            </defs>
            <YAxis
              allowDecimals={false}
              tickCount={4}
              width={32}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: 'var(--color-text-tertiary)' }}
            />
            <XAxis
              dataKey="day"
              interval={0}
              tickLine={false}
              axisLine={false}
              height={28}
              tick={(p: { x: number; y: number; index: number }) => {
                const label = axisLabel(days, p.index, step);
                return label ? (
                  <text x={p.x} y={p.y + 16} textAnchor="middle" fontSize={12} fill="var(--color-text-tertiary)">
                    {label}
                  </text>
                ) : (
                  <g />
                );
              }}
            />
            {/* Sin globo: el encabezado muestra el día, como en BoardUI. */}
            <Tooltip content={() => null} cursor={{ fill: 'var(--color-chart-track)', opacity: 0.5 }} isAnimationActive={false} />
            <Bar
              dataKey="created"
              minPointSize={2}
              maxBarSize={32}
              isAnimationActive={false}
              shape={(props: unknown) => {
                const p = props as { x: number; y: number; width: number; height: number; index: number; payload: Day };
                const href = drill.day(filters, p.payload.day);
                const clipId = `bar-${ids}-${p.payload.day}`;
                return (
                  <a
                    href={href}
                    onClick={(e) => open(e, href)}
                    onFocus={() => setActive(p.index)}
                    onBlur={() => setActive(null)}
                    aria-label={dayLabel(p.payload)}
                    className="group cursor-pointer outline-none"
                  >
                    <rect
                      x={p.x}
                      y={PLOT_TOP}
                      width={p.width}
                      height={Math.max(0, p.y + p.height - PLOT_TOP)}
                      className="fill-transparent group-focus-visible:fill-chart-track"
                    />
                    {p.payload.created === 0 ? (
                      <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={1} className="fill-chart-track" />
                    ) : (
                      <>
                        <clipPath id={clipId}>
                          <path d={topRounded(p.x, p.y, p.width, p.height)} />
                        </clipPath>
                        <g clipPath={`url(#${clipId})`}>
                          {stackSegments(p.payload, p.y, p.height).map((s) => (
                            <rect
                              key={s.key}
                              x={p.x}
                              y={s.y}
                              width={p.width}
                              height={s.height}
                              className={FILL[s.key]}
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
      {children}
    </Card>
  );
}

/** Rosa con rayas a 45° del color de la tarjeta: los vencidos se distinguen sin depender del color. */
function HatchPattern({ id }: { id: string }) {
  return (
    <pattern id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width={5} height={5} className="fill-rose-500" />
      <line x1={0} y1={0} x2={0} y2={5} strokeWidth={2} className="stroke-background-secondary-default" strokeOpacity={0.55} />
    </pattern>
  );
}
