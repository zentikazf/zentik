'use client';

import { AlertCircle, Check, Hourglass, MinusCircle, Timer } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn, getInitials } from '@/lib/utils';
import { CRITICALITY_LABEL, type Criticality } from '@/lib/criticality';
import { ticketStatusLabel } from '@/components/tickets/ticket-status-machine';
import type { SlaChip } from '@/lib/tickets-inbox';
import type { TicketCloseReason, TicketStatus } from '@/types/ticket.types';

// Piezas chicas de la bandeja de Soporte (#80 fase 1). Aspecto con los tokens de shadcn de hoy; el color de
// los estados va solo en el ícono del chip (`fuentes/tokens-estados.md`), con su forma propia.

const STATUS_COLOR: Record<TicketStatus, string> = {
  OPEN: 'text-[#026c8c] dark:text-[#75cbec]',
  IN_PROGRESS: 'text-[#284ea7] dark:text-[#719def]',
  IN_REVIEW: 'text-[#6f3e9d] dark:text-[#bb92e9]',
  RESOLVED: 'text-[#00714d] dark:text-[#64c89c]',
  CLOSED: 'text-muted-foreground',
  WAITING_CLIENT: 'text-primary',
};

/**
 * Forma por estado: punto lleno, círculo a medias, aro con pausa (esperando al cliente), aro punteado, aro con
 * centro y aro tachado.
 */
export function StatusIcon({ status, className }: { status: TicketStatus; className?: string }) {
  const common = { width: 10, height: 10, viewBox: '0 0 10 10', 'aria-hidden': true as const };
  const cls = cn('shrink-0', STATUS_COLOR[status], className);
  switch (status) {
    case 'OPEN':
      return (
        <svg {...common} className={cls}>
          <circle cx="5" cy="5" r="4.5" fill="currentColor" />
        </svg>
      );
    case 'IN_PROGRESS':
      return (
        <svg {...common} className={cls}>
          <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5 1a4 4 0 0 1 0 8z" fill="currentColor" />
        </svg>
      );
    case 'WAITING_CLIENT':
      return (
        <svg {...common} className={cls}>
          <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M3.9 3.4v3.2M6.1 3.4v3.2" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case 'IN_REVIEW':
      return (
        <svg {...common} className={cls}>
          <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2 1.6" />
        </svg>
      );
    case 'RESOLVED':
      return (
        <svg {...common} className={cls}>
          <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="5" cy="5" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'CLOSED':
      return (
        <svg {...common} className={cls}>
          <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M2.4 7.6 7.6 2.4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
  }
}

/**
 * Chip del estado: ícono de color y la palabra en blanco y negro (Cancelado en gris). Con `closeReason`, el cierre
 * por inactividad dice "Cerrado por inactividad del cliente" (esperando-cliente).
 */
export function StatusChip({
  status,
  closeReason,
  className,
}: {
  status: TicketStatus;
  closeReason?: TicketCloseReason | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium',
        status === 'CLOSED' ? 'text-muted-foreground' : 'text-foreground',
        className,
      )}
    >
      <StatusIcon status={status} />
      {ticketStatusLabel({ status, closeReason })}
    </span>
  );
}

const CRITICALITY_LEVEL: Record<Criticality, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

/** Criticidad sin color: las barras dicen el nivel y Crítica va más fuerte. */
export function CriticalityBars({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return null;
  const level = CRITICALITY_LEVEL[value as Criticality];
  const label = CRITICALITY_LABEL[value as Criticality] ?? value;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 text-[11px]',
        value === 'CRITICAL' ? 'font-semibold text-foreground' : 'font-medium text-foreground',
        className,
      )}
    >
      {level && (
        <span className="inline-flex items-end gap-[2px]" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <i
              key={i}
              className={cn('block w-[3px] rounded-[1px]', i <= level ? 'bg-foreground' : 'bg-border')}
              style={{ height: 3 + i * 2 }}
            />
          ))}
        </span>
      )}
      {label}
    </span>
  );
}

/**
 * Rellenos suaves sobre los tokens de shadcn. `bg-warning/10` no se genera: los tokens son `oklch(...)` sin
 * `<alpha-value>` y Tailwind 3 no les aplica opacidad. El texto ámbar se oscurece hacia `foreground` para
 * leerse en claro.
 */
export const SOFT = {
  warning:
    'bg-[color-mix(in_oklab,var(--warning)_16%,transparent)] text-[color-mix(in_oklab,var(--warning)_62%,var(--foreground))] dark:text-warning',
  destructive: 'bg-[color-mix(in_oklab,var(--destructive)_12%,transparent)] text-destructive',
} as const;

const SLA_STYLE: Record<SlaChip['state'], { cls: string; Icon: typeof Timer } | null> = {
  none: null,
  ok: { cls: 'text-muted-foreground', Icon: Timer },
  risk: { cls: SOFT.warning, Icon: Hourglass },
  breach: { cls: SOFT.destructive, Icon: AlertCircle },
  met: { cls: 'text-muted-foreground', Icon: Check },
  missed: { cls: 'text-destructive', Icon: AlertCircle },
  nosla: { cls: 'text-muted-foreground', Icon: MinusCircle },
};

/** Chip de SLA (R2.7): ámbar en riesgo, rojo vencido, gris lo normal. */
export function SlaChipView({ chip, className }: { chip: SlaChip; className?: string }) {
  const style = SLA_STYLE[chip.state];
  if (!style) return null;
  const { cls, Icon } = style;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium leading-4',
        cls,
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {chip.label}
    </span>
  );
}

/** Avatar del asignado, o el aro punteado con "Sin asignar". */
export function AssigneeAvatar({
  user,
  showUnassignedLabel = true,
  className,
}: {
  user: { name: string; image?: string | null } | null | undefined;
  showUnassignedLabel?: boolean;
  className?: string;
}) {
  if (!user) {
    return (
      <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground', className)}>
        <span className="h-6 w-6 rounded-full border border-dashed border-muted-foreground" aria-hidden />
        {showUnassignedLabel && 'Sin asignar'}
      </span>
    );
  }
  return (
    <Avatar className={cn('h-7 w-7 shrink-0', className)} title={user.name}>
      <AvatarImage src={user.image || undefined} alt="" />
      <AvatarFallback className="bg-muted text-[10px] font-semibold text-foreground">
        {getInitials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}
