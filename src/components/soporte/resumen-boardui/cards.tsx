'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  RiAlarmWarningLine,
  RiCheckboxCircleLine,
  RiInboxLine,
  RiReplyLine,
  RiTicket2Line,
  RiTimeLine,
  RiTimerLine,
  RiUserAddLine,
  RiUserFollowLine,
  RiZzzLine,
} from '@remixicon/react';
import { Avatar } from '@/components/base/avatar/avatar';
import { Chip, type ChipColor } from '@/components/base/badges/chip';
import { StatusDot } from '@/components/base/badges/status-dot';
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from '@/components/base/table/table';
import { STATUS_LABEL } from '@/components/tickets/ticket-status-machine';
import { useCountUp } from '@/hooks/use-count-up';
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
import { getInitials } from '@/lib/utils';
import type { TicketsSummary } from '@/services/ticket.service';
import type { TicketCounters, TicketStatus } from '@/types/ticket.types';
import { cx } from '@/utils/cx';
import { assigneeHeadline, clientHeadline, type Headline } from './chart-view';

// Indicadores, franja por estado, "Por cliente" y "Por asesor" del Resumen con las piezas de BoardUI (tarjetas del
// dashboard, chips, puntos de estado y tabla). Cada número que lleva a la bandeja es un enlace con los filtros.

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring';
const CARD = 'rounded-2xl bg-background-secondary-default p-4';

/**
 * Tarjeta de gráfico como las del dashboard de BoardUI: un rótulo sobre la cifra (que sube contando), su chip y una
 * línea debajo; `aside` a la derecha (la leyenda o el aviso del clic). `animKey` cambia cuando la cifra pasa a ser
 * la de otro día o cliente, para que entre con el fundido.
 */
export function Card({
  id,
  head,
  animKey = 'total',
  aside,
  children,
}: {
  id: string;
  head: Headline;
  animKey?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const display = useCountUp(head.value);
  return (
    <section aria-labelledby={id} className={cx(CARD, 'flex min-w-0 flex-col gap-4')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="truncate text-body-medium text-text-secondary">
            {head.label}
          </h2>
          <div className="flex items-center gap-2">
            <p key={animKey} className="animate-number-fade text-title-1-medium whitespace-nowrap tabular-nums text-text-primary">
              {formatCount(display)}
            </p>
            {head.chip && <Chip color="neutral">{head.chip}</Chip>}
          </div>
          <p className="text-body-2-medium tabular-nums text-text-tertiary">{head.sub}</p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

const HINT = <span className="shrink-0 text-caption-1-medium text-text-tertiary">Clic para verlos en Soporte</span>;

type Icon = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;

function Stat({
  icon: StatIcon,
  label,
  value,
  foot,
  href,
  tone,
}: {
  icon: Icon;
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  href?: string;
  tone?: string;
}) {
  const body = (
    <>
      <span className="flex items-center self-start rounded-md bg-stat-card-icon-background p-1.5">
        <StatIcon className="size-5 shrink-0 text-foreground-icon-primary" aria-hidden />
      </span>
      <span className="flex w-full flex-col gap-0.5">
        {/* Dos renglones: así los números de una fila quedan alineados aunque un título se parta. */}
        <span className="min-h-10 text-body-medium text-text-secondary">{label}</span>
        <span className={cx('text-title-1-medium whitespace-nowrap tabular-nums text-text-primary', tone)}>{value}</span>
        {foot && <span className="text-caption-1-medium text-text-secondary">{foot}</span>}
      </span>
    </>
  );
  const cls = cx(CARD, 'flex min-w-0 flex-col items-start gap-3');
  if (!href) return <div className={cls}>{body}</div>;
  return (
    <Link href={href} className={cx(cls, FOCUS, 'transition-colors hover:bg-background-secondary-hover')}>
      {body}
    </Link>
  );
}

/** `open`: `null` mientras cargan o si fallan ("—", sin enlace); `undefined` si el rol no los ve. */
export function Stats({ summary, filters, open }: { summary: TicketsSummary; filters: ResumenFilters; open: TicketCounters | null | undefined }) {
  const t = summary.totals;
  const delta = deltaLabel(t, detectPreset(filters.createdFrom, filters.createdTo, businessDayKey()), filters.createdFrom);
  const stillOpen = `${formatCount(t.breachedOpen)} ${t.breachedOpen === 1 ? 'sigue abierto' : 'siguen abiertos'}`;
  return (
    <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
      <Stat icon={RiTicket2Line} label="Ingresados" value={formatCount(t.created)} foot={delta} href={drill.created(filters)} />
      <Stat
        icon={RiCheckboxCircleLine}
        label="Resueltos"
        value={formatCount(t.resolved)}
        foot={`${formatPercent(t.created > 0 ? (t.resolved / t.created) * 100 : 0)} del período`}
        href={drill.resolved(filters) ?? undefined}
      />
      <Stat icon={RiReplyLine} label="Primera respuesta" value={formatMinutes(t.firstResponseMedianMinutes)} foot="mediana" />
      <Stat icon={RiTimeLine} label="Resolución" value={formatMinutes(t.resolutionMedianMinutes)} foot="mediana" />
      <Stat
        icon={RiTimerLine}
        label="En plazo"
        value={t.withSla > 0 ? formatPercent((t.onTime / t.withSla) * 100, 1) : '—'}
        foot={`${formatCount(t.onTime)} de ${formatCount(t.withSla)} con SLA`}
      />
      {/* Dos enlaces: los vencidos del período y los que siguen abiertos. */}
      <Stat
        icon={RiAlarmWarningLine}
        label="Vencidos"
        value={
          t.breached > 0 ? (
            <Link
              href={drill.breached(filters)}
              aria-label={`Vencidos: ${formatCount(t.breached)}. Ver en Soporte`}
              className={cx('rounded-md text-text-error-primary hover:underline', FOCUS)}
            >
              {formatCount(t.breached)}
            </Link>
          ) : (
            '0'
          )
        }
        foot={
          t.breachedOpen > 0 ? (
            <Link href={drill.breachedOpen(filters)} className={cx('rounded-sm hover:underline', FOCUS)}>
              {stillOpen} · ver en Soporte
            </Link>
          ) : (
            '0 siguen abiertos'
          )
        }
      />
      {open !== undefined && (
        <Stat
          icon={RiInboxLine}
          label="Abiertos"
          value={open ? formatCount(open.total) : '—'}
          foot="ahora · nuevos y en curso"
          href={open ? drill.openCounter({ kind: 'total' }) : undefined}
        />
      )}
      <Stat
        icon={RiUserAddLine}
        label="Falta por asignar"
        value={formatCount(t.unassignedOpen)}
        foot="abiertos sin responsable"
        href={t.unassignedOpen > 0 ? drill.unassignedOpen(filters) : undefined}
      />
      {open !== undefined && (
        <Stat
          icon={RiUserFollowLine}
          label="Asignados"
          value={open ? formatCount(open.assigned) : '—'}
          foot="ahora · con responsable"
          href={open ? drill.openCounter({ kind: 'assigned' }) : undefined}
        />
      )}
      {/* Fuera de "En plazo" y "Vencidos"; sin enlace: la bandeja no filtra por motivo de cierre. */}
      <Stat
        icon={RiZzzLine}
        label="Cerrados por inactividad"
        value={formatCount(t.closedByInactivity)}
        foot="el cliente no respondió · fuera del SLA"
      />
    </section>
  );
}

const STATUS_COLOR: Record<TicketStatus, ChipColor> = {
  OPEN: 'cyan',
  IN_PROGRESS: 'blue',
  WAITING_CLIENT: 'yellow',
  IN_REVIEW: 'purple',
  RESOLVED: 'lime',
  CLOSED: 'neutral',
};

/** El período por estado; "En revisión" solo si quedó alguno histórico. */
export function StatusStrip({ byStatus, filters }: { byStatus: TicketsSummary['byStatus']; filters: ResumenFilters }) {
  const statuses: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING_CLIENT'];
  if (byStatus.IN_REVIEW > 0) statuses.push('IN_REVIEW');
  statuses.push('RESOLVED', 'CLOSED');
  return (
    <ul aria-label="Por estado" className="flex flex-wrap gap-2 border-t border-separator-border pt-3">
      {statuses.map((status) => {
        const href = drill.status(filters, status);
        const chip = (
          // Margen y no `gap`: la tele no separa el texto suelto.
          <Chip color={STATUS_COLOR[status]}>
            {STATUS_LABEL[status]}
            <span className="ms-1.5 tabular-nums">{formatCount(byStatus[status])}</span>
          </Chip>
        );
        return (
          <li key={status}>
            {/* Sin enlace cuando el Estado elegido es otro: ese número es 0 y la bandeja mostraría otros tickets. */}
            {href ? (
              <Link href={href} className={cx('inline-flex rounded-md hover:underline', FOCUS)}>
                {chip}
              </Link>
            ) : (
              chip
            )}
          </li>
        );
      })}
    </ul>
  );
}

// El nombre ocupa una proporción de la fila: con un ancho fijo, en pantallas angostas la barra queda sin largo.
const BAR_ROW = 'grid h-10 grid-cols-[minmax(0,40%)_minmax(0,1fr)_3rem] items-center gap-3 rounded-lg px-2 text-body-medium text-text-primary';

function Track({ pct, others }: { pct: number; others?: boolean }) {
  return (
    <span className="h-2 overflow-hidden rounded-full bg-chart-track" aria-hidden>
      <span className={cx('block h-full rounded-full', others ? 'bg-chart-neutral' : 'bg-chart-6')} style={{ width: `${pct}%` }} />
    </span>
  );
}

const OTHERS = 'otros';

/** "Por cliente": los 5 con más tickets y "Otros <n> clientes". Al pasar o enfocar una fila, arriba va ese cliente. */
export function ByClient({ byClient, filters }: { byClient: TicketsSummary['byClient']; filters: ResumenFilters }) {
  const { rows, others } = topClients(byClient);
  const [active, setActive] = useState<string | null>(null);
  const othersName = others ? `Otros ${formatCount(others.clients)} clientes` : '';
  const hovered =
    active === OTHERS && others ? { name: othersName, count: others.count } : (rows.find((r) => r.clientId === active) ?? null);
  // La salida va en la lista y no en cada fila: entre dos filas la cifra no vuelve al total.
  const enter = (id: string) => ({ onMouseEnter: () => setActive(id), onFocus: () => setActive(id), onBlur: () => setActive(null) });
  return (
    <Card id="resumen-por-cliente" head={clientHeadline(byClient, hovered)} animKey={active ?? 'total'} aside={HINT}>
      <ul className="flex flex-col gap-1" onMouseLeave={() => setActive(null)}>
        {rows.map((row) => (
          <li key={row.clientId}>
            <Link
              href={drill.client(filters, row.clientId)}
              {...enter(row.clientId)}
              className={cx(BAR_ROW, 'transition-colors hover:bg-background-secondary-hover', FOCUS)}
            >
              <span className="truncate">{row.name}</span>
              <Track pct={row.pct} />
              <span className="text-right tabular-nums">{formatCount(row.count)}</span>
            </Link>
          </li>
        ))}
        {others && (
          // No hay un filtro "los demás clientes": esta fila no lleva a la bandeja.
          <li className={BAR_ROW} onMouseEnter={() => setActive(OTHERS)}>
            <span className="truncate text-text-secondary">{othersName}</span>
            <Track pct={others.pct} others />
            <span className="text-right tabular-nums">{formatCount(others.count)}</span>
          </li>
        )}
      </ul>
    </Card>
  );
}

/** "Por asesor": tickets, mediana de primera respuesta y % en plazo; "Sin asignar" al final. */
export function ByAssignee({ byAssignee, filters }: { byAssignee: TicketsSummary['byAssignee']; filters: ResumenFilters }) {
  const router = useRouter();
  return (
    <Card id="resumen-por-asesor" head={assigneeHeadline(byAssignee)} aside={HINT}>
      <Table size="sm" aria-labelledby="resumen-por-asesor">
        <TableHeader>
          <TableColumn isRowHeader>Asesor</TableColumn>
          <TableColumn className="text-right">Tickets</TableColumn>
          <TableColumn className="text-right">1.ª resp.</TableColumn>
          <TableColumn className="text-right">En plazo</TableColumn>
        </TableHeader>
        <TableBody>
          {byAssignee.map((row) => {
            const href = drill.assignee(filters, row.userId);
            const name = row.userId ? (row.name ?? '—') : 'Sin asignar';
            return (
              <TableRow key={row.userId ?? 'sin-asignar'} id={row.userId ?? 'sin-asignar'} onAction={() => router.push(href)} className="cursor-pointer">
                <TableCell>
                  <Link href={href} className={cx('flex min-w-0 items-center gap-2 rounded-md', FOCUS)}>
                    <Avatar size="sm" src={row.image ?? undefined} initials={row.userId ? getInitials(row.name ?? '') : '–'} />
                    <span className={cx('truncate', !row.userId && 'text-text-secondary')}>{name}</span>
                  </Link>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatCount(row.count)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMinutes(row.firstResponseMedianMinutes)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.onTimePct === null ? (
                    '—'
                  ) : (
                    <span className="inline-flex items-center">
                      <StatusDot color={row.onTimePct >= 90 ? 'green' : 'yellow'} halo={false} className="me-1" />
                      {formatPercent(row.onTimePct)}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
