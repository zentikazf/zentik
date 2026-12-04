'use client';

import type { MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { cn } from '@/lib/utils';
import { formatDayKey } from '@/lib/support-period';
import { dayTitle, drill, formatCount, type ResumenFilters } from '@/lib/support-summary';
import type { TicketsSummary } from '@/services/ticket.service';

type Day = TicketsSummary['byDay'][number];

/** Margen de arriba del gráfico: la zona clicable de cada día empieza ahí. */
const PLOT_TOP = 8;

const dayLabel = (d: Day) =>
  `${formatDayKey(d.day)}: ingresados ${d.created}, resueltos ${d.resolved}, SLA vencido ${d.breached}. Ver en Soporte`;

/**
 * "Ingresos por día" (S6). Cada barra es un enlace de verdad (`<a>` del SVG, con teclado y "abrir en otra
 * pestaña") a la bandeja con ese día; toda la columna es clicable, no solo la barra. El punto rojo bajo el día
 * marca un SLA vencido.
 */
export function DailyChart({ days, filters }: { days: Day[]; filters: ResumenFilters }) {
  const router = useRouter();
  const byKey = new Map(days.map((d) => [d.day, d]));
  // Con muchos días, una etiqueta cada tanto; el punto rojo va en todos.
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
            height={30}
            tick={(p: { x: number; y: number; index: number; payload: { value: string } }) => (
              <DayTick x={p.x} y={p.y} day={byKey.get(p.payload.value)} showLabel={p.index % step === 0} />
            )}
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
              return (
                <a href={href} onClick={(e) => open(e, href)} aria-label={dayLabel(p.payload)} className="group cursor-pointer">
                  <rect x={p.x} y={PLOT_TOP} width={p.width} height={Math.max(0, p.y + p.height - PLOT_TOP)} fill="transparent" />
                  <rect
                    x={p.x}
                    y={p.y}
                    width={p.width}
                    height={p.height}
                    rx={3}
                    className={cn(
                      'fill-muted-foreground transition-colors group-hover:fill-foreground group-focus-visible:fill-foreground',
                      p.payload.created === 0 && 'opacity-50',
                    )}
                  />
                </a>
              );
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function DayTick({ x, y, day, showLabel }: { x: number; y: number; day: Day | undefined; showLabel: boolean }) {
  return (
    <g transform={`translate(${x},${y})`}>
      {day && day.breached > 0 && <circle cy={4} r={3} className="fill-destructive" />}
      {day && showLabel && (
        <text y={22} textAnchor="middle" fontSize={11} className="fill-muted-foreground">
          {day.day.slice(8, 10)}
        </text>
      )}
    </g>
  );
}

function DayTooltip({ active, payload }: TooltipProps<number, string>) {
  const day = payload?.[0]?.payload as Day | undefined;
  if (!active || !day) return null;
  return (
    <div className="grid min-w-40 gap-1 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <span className="font-mono text-[11px] font-semibold tracking-wide">{dayTitle(day.day)}</span>
      <TooltipLine label="Ingresados" value={day.created} />
      <TooltipLine label="Resueltos" value={day.resolved} />
      <TooltipLine label="SLA vencido" value={day.breached} className={day.breached > 0 ? 'text-destructive' : undefined} />
      {day.created > 0 && (
        <span className="mt-0.5 font-medium underline underline-offset-2">
          {day.created === 1 ? 'Verlo en Soporte' : `Ver los ${formatCount(day.created)} en Soporte`}
        </span>
      )}
    </div>
  );
}

function TooltipLine({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <span className={cn('flex items-center justify-between gap-4', className)}>
      {label}
      <b className="font-mono font-semibold tabular-nums">{formatCount(value)}</b>
    </span>
  );
}
