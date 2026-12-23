'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { businessDayKey } from '@/lib/business-time';
import { detectPreset } from '@/lib/support-period';
import {
  deltaLabel,
  drill,
  formatCount,
  formatMinutes,
  formatPercent,
  topClients,
  type ResumenFilters,
} from '@/lib/support-summary';
import { STATUS_LABEL } from '@/components/tickets/ticket-status-machine';
import { AssigneeAvatar, StatusIcon } from '@/components/soporte/soporte-atoms';
import type { TicketsSummary } from '@/services/ticket.service';
import type { TicketCounters, TicketStatus } from '@/types/ticket.types';

// Piezas del Resumen de Soporte (S6): indicadores, franja por estado, "Por cliente" y "Por asesor". Cada número
// que lleva a la bandeja es un enlace con los filtros del Resumen (FC5).

const FOCUS = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wide text-muted-foreground';
const CARD = 'rounded-xl border border-border bg-card';
/** Título de un indicador: siempre ocupa dos renglones, así los números de una fila quedan alineados aunque
 *  alguno ("Cerrados por inactividad") se parta. */
const KPI_LABEL = cn(EYEBROW, 'min-h-8 leading-4');

/** Número grande con las unidades chicas: "6h 40m", "94,5 %". */
function KpiValue({ text, className }: { text: string; className?: string }) {
  const parts = /\d/.test(text) ? text.split(/(\d[\d.,]*)/).filter(Boolean) : [text];
  return (
    <span className={cn('text-3xl font-semibold tabular-nums tracking-tight text-foreground', className)}>
      {parts.map((part, i) =>
        /^\d/.test(part) || parts.length === 1 ? (
          <span key={i}>{part}</span>
        ) : (
          <small key={i} className="text-base font-medium tracking-normal text-muted-foreground">
            {part}
          </small>
        ),
      )}
    </span>
  );
}

function Kpi({ label, value, foot, href }: { label: string; value: string; foot?: ReactNode; href?: string }) {
  const body = (
    <>
      <span className={KPI_LABEL}>{label}</span>
      <KpiValue text={value} />
      {foot && <span className="font-mono text-xs text-muted-foreground">{foot}</span>}
    </>
  );
  const cls = cn(CARD, 'grid content-start gap-2 p-4');
  if (!href) return <div className={cls}>{body}</div>;
  return (
    <Link href={href} className={cn(cls, FOCUS, 'transition-colors hover:bg-muted')}>
      {body}
    </Link>
  );
}

/**
 * Los indicadores del período, más Abiertos y Asignados de ahora (dueño, 2026-12-21), que no dependen de los
 * filtros del Resumen. `open`: `null` mientras cargan o si fallan ("—", sin enlace); `undefined` si el rol no
 * los ve (403), y entonces esas dos tarjetas no aparecen.
 */
export function ResumenKpis({
  summary,
  filters,
  open,
}: {
  summary: TicketsSummary;
  filters: ResumenFilters;
  open: TicketCounters | null | undefined;
}) {
  const t = summary.totals;
  const preset = detectPreset(filters.createdFrom, filters.createdTo, businessDayKey());
  const delta = deltaLabel(t, preset, filters.createdFrom);
  return (
    <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
      <Kpi label="Ingresados" value={formatCount(t.created)} foot={delta} href={drill.created(filters)} />
      <Kpi
        label="Resueltos"
        value={formatCount(t.resolved)}
        foot={`${formatPercent(t.created > 0 ? (t.resolved / t.created) * 100 : 0)} del período`}
        href={drill.resolved(filters) ?? undefined}
      />
      <Kpi label="Primera respuesta" value={formatMinutes(t.firstResponseMedianMinutes)} foot="mediana" />
      <Kpi label="Resolución" value={formatMinutes(t.resolutionMedianMinutes)} foot="mediana" />
      <Kpi
        label="En plazo"
        value={t.withSla > 0 ? formatPercent((t.onTime / t.withSla) * 100, 1) : '—'}
        foot={`${formatCount(t.onTime)} de ${formatCount(t.withSla)} con SLA`}
      />
      {/* Dos enlaces: los vencidos del período y los que siguen abiertos. */}
      <div className={cn(CARD, 'grid content-start gap-2 p-4')}>
        <span className={KPI_LABEL}>Vencidos</span>
        {t.breached > 0 ? (
          <Link
            href={drill.breached(filters)}
            aria-label={`Vencidos: ${formatCount(t.breached)}. Ver en Soporte`}
            className={cn('justify-self-start rounded-md hover:underline', FOCUS)}
          >
            <KpiValue text={formatCount(t.breached)} className="text-destructive" />
          </Link>
        ) : (
          <KpiValue text="0" />
        )}
        <span className="font-mono text-xs text-muted-foreground">
          {t.breachedOpen > 0 ? (
            <Link href={drill.breachedOpen(filters)} className={cn('rounded-sm underline-offset-2 hover:underline', FOCUS)}>
              {formatCount(t.breachedOpen)} {t.breachedOpen === 1 ? 'sigue abierto' : 'siguen abiertos'} · ver en Soporte
            </Link>
          ) : (
            '0 siguen abiertos'
          )}
        </span>
      </div>
      {open !== undefined && (
        <Kpi
          label="Abiertos"
          value={open ? formatCount(open.total) : '—'}
          foot="ahora · nuevos y en curso"
          href={open ? drill.openCounter({ kind: 'total' }) : undefined}
        />
      )}
      {/* En 0 no enlaza: con un asesor o un estado cerrado elegido, la bandeja listaría tickets que no contó. */}
      <Kpi
        label="Falta por asignar"
        value={formatCount(t.unassignedOpen)}
        foot="abiertos sin responsable"
        href={t.unassignedOpen > 0 ? drill.unassignedOpen(filters) : undefined}
      />
      {open !== undefined && (
        <Kpi
          label="Asignados"
          value={open ? formatCount(open.assigned) : '—'}
          foot="ahora · con responsable"
          href={open ? drill.openCounter({ kind: 'assigned' }) : undefined}
        />
      )}
      {/* esperando-cliente (TKWAIT-R11): fuera de "En plazo" y "Vencidos". Sin enlace: la bandeja no filtra por
          motivo de cierre, y "Cancelados" lista también las otras cancelaciones. */}
      <Kpi
        label="Cerrados por inactividad"
        value={formatCount(t.closedByInactivity)}
        foot="el cliente no respondió · fuera del SLA"
      />
    </section>
  );
}

const STRIP: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING_CLIENT', 'RESOLVED', 'CLOSED'];

/**
 * Nuevo / En curso / Esperando al cliente / Resuelto / Cancelado del período; "En revisión" solo si quedó alguno
 * histórico.
 */
export function StatusStrip({ byStatus, filters }: { byStatus: TicketsSummary['byStatus']; filters: ResumenFilters }) {
  const statuses: TicketStatus[] =
    byStatus.IN_REVIEW > 0 ? ['OPEN', 'IN_PROGRESS', 'WAITING_CLIENT', 'IN_REVIEW', 'RESOLVED', 'CLOSED'] : STRIP;
  return (
    <ul aria-label="Por estado" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-3">
      {statuses.map((status) => {
        const href = drill.status(filters, status);
        const body = (
          <>
            <StatusIcon status={status} />
            {STATUS_LABEL[status]}
            <span className="font-mono tabular-nums text-muted-foreground">{formatCount(byStatus[status])}</span>
          </>
        );
        return (
          <li key={status}>
            {/* Sin enlace cuando el Estado elegido es otro: ese número es 0 y la bandeja mostraría otros tickets. */}
            {href ? (
              <Link
                href={href}
                className={cn('inline-flex items-center gap-1.5 rounded-md text-[13px] text-foreground underline-offset-2 hover:underline', FOCUS)}
              >
                {body}
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[13px] text-foreground">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function CardHead({ id, title, hint, children }: { id: string; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 id={id} className="text-sm font-semibold text-foreground">
        {title}
      </h2>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      {children}
    </div>
  );
}

// El nombre ocupa una proporción de la fila: con un ancho fijo, a 1024 px la barra quedaba casi sin largo.
const BAR_ROW = 'grid h-10 grid-cols-[minmax(0,40%)_minmax(0,1fr)_3rem] items-center gap-3 rounded-lg px-2.5 text-[13px]';

function Track({ pct, strong }: { pct: number; strong?: boolean }) {
  return (
    <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
      <span
        className={cn('block h-full rounded-full', strong ? 'bg-muted-foreground group-hover:bg-foreground' : 'bg-border')}
        style={{ width: `${pct}%` }}
      />
    </span>
  );
}

/** "Por cliente": los 5 con más tickets y "Otros <n> clientes". */
export function ByClient({ byClient, filters }: { byClient: TicketsSummary['byClient']; filters: ResumenFilters }) {
  const { rows, others } = topClients(byClient);
  return (
    <section aria-labelledby="resumen-por-cliente" className={cn(CARD, 'p-4')}>
      <CardHead id="resumen-por-cliente" title="Por cliente" hint="Clic para verlos en Soporte" />
      <ul className="grid gap-1">
        {rows.map((row) => (
          <li key={row.clientId}>
            <Link href={drill.client(filters, row.clientId)} className={cn(BAR_ROW, 'group transition-colors hover:bg-muted', FOCUS)}>
              <span className="truncate">{row.name}</span>
              <Track pct={row.pct} strong />
              <span className="text-right font-mono tabular-nums">{formatCount(row.count)}</span>
            </Link>
          </li>
        ))}
        {others && (
          // No hay un filtro "los demás clientes": esta fila no lleva a la bandeja.
          <li className={BAR_ROW}>
            <span className="truncate text-muted-foreground">Otros {formatCount(others.clients)} clientes</span>
            <Track pct={others.pct} />
            <span className="text-right font-mono tabular-nums">{formatCount(others.count)}</span>
          </li>
        )}
      </ul>
    </section>
  );
}

const NUM = 'px-2.5 py-2.5 text-right font-mono tabular-nums';

/** "Por asesor": tickets, mediana de primera respuesta y % en plazo de cada uno; "Sin asignar" al final. */
export function ByAssignee({ byAssignee, filters }: { byAssignee: TicketsSummary['byAssignee']; filters: ResumenFilters }) {
  return (
    <section aria-labelledby="resumen-por-asesor" className={cn(CARD, 'p-4')}>
      <CardHead id="resumen-por-asesor" title="Por asesor" hint="Clic para verlos en Soporte" />
      <table className="w-full text-[13px]">
        <thead>
          <tr className={cn(EYEBROW, 'whitespace-nowrap')}>
            <th scope="col" className="px-2.5 py-2 text-left font-medium">Asesor</th>
            <th scope="col" className="px-2.5 py-2 text-right font-medium">Tickets</th>
            <th scope="col" className="px-2.5 py-2 text-right font-medium">1.ª resp.</th>
            <th scope="col" className="px-2.5 py-2 text-right font-medium">En plazo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {byAssignee.map((row) => (
            // Toda la fila es el enlace: el `after` del nombre la cubre.
            <tr key={row.userId ?? 'sin-asignar'} className="relative transition-colors hover:bg-muted">
              <td className="px-2.5 py-2">
                <Link
                  href={drill.assignee(filters, row.userId)}
                  className="flex min-w-0 items-center gap-2 after:absolute after:inset-0 after:rounded-md focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-ring"
                >
                  <AssigneeAvatar
                    user={row.userId ? { name: row.name ?? '', image: row.image } : null}
                    showUnassignedLabel={false}
                    className="h-6 w-6"
                  />
                  <span className={cn('truncate', !row.userId && 'text-muted-foreground')}>
                    {row.userId ? row.name ?? '—' : 'Sin asignar'}
                  </span>
                </Link>
              </td>
              <td className={NUM}>{formatCount(row.count)}</td>
              <td className={cn(NUM, row.firstResponseMedianMinutes === null && 'text-muted-foreground')}>
                {formatMinutes(row.firstResponseMedianMinutes)}
              </td>
              <td className={cn(NUM, row.onTimePct === null && 'text-muted-foreground')}>
                {row.onTimePct === null ? '—' : formatPercent(row.onTimePct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
