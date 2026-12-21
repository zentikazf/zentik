'use client';

import { Building2, ChevronDown, Headset } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn, getInitials } from '@/lib/utils';
import { isCounterActive, type CounterKey } from '@/lib/tickets-inbox';
import type { TicketsFilters } from '@/lib/tickets-filters';
import type { TicketCounters } from '@/types/ticket.types';

interface InboxCountersProps {
  /** `null` mientras carga. */
  counters: TicketCounters | null;
  filters: TicketsFilters;
  /** Búsqueda o facetas activas: el bloque dice "con filtros" (D1). */
  filtered: boolean;
  onSelect: (key: CounterKey) => void;
}

/**
 * Contadores de tickets abiertos (R4, D1): Abiertos, Sin asignar y Asignados, y los desplegables Por cliente y
 * Por asesor. Viven en el Resumen desde el 2026-12-21 (antes, en la bandeja): `onSelect` decide qué hace el clic.
 * Un contador activo en `filters` queda marcado (`aria-pressed`).
 */
export function InboxCounters({ counters, filters, filtered, onSelect }: InboxCountersProps) {
  const stats: { key: CounterKey; label: string; value: number | undefined }[] = [
    { key: { kind: 'total' }, label: 'Abiertos', value: counters?.total },
    { key: { kind: 'unassigned' }, label: 'Sin asignar', value: counters?.unassigned },
    { key: { kind: 'assigned' }, label: 'Asignados', value: counters?.assigned },
  ];
  const selectedClient = counters?.byClient.find((c) => isCounterActive(filters, { kind: 'client', id: c.clientId }));
  const selectedAssignee = counters?.byAssignee.find((a) =>
    isCounterActive(filters, { kind: 'assignee', id: a.userId }),
  );

  return (
    <div>
      {filtered && (
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">Con filtros</p>
      )}
      <div
        role="group"
        aria-label="Tickets abiertos: Nuevo y En curso"
        aria-busy={!counters}
        className="flex flex-col gap-1 rounded-xl border border-border bg-card p-1 sm:flex-row"
      >
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-0.5">
          {stats.map(({ key, label, value }) => {
            const pressed = isCounterActive(filters, key);
            return (
              <button
                key={key.kind}
                type="button"
                aria-pressed={pressed}
                disabled={!counters}
                onClick={() => onSelect(key)}
                className={cn(
                  'grid min-w-0 gap-0.5 rounded-lg px-3 py-2 text-left transition-colors',
                  'hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  // Sin fondo explícito, el navegador viejo de la tele pinta el gris nativo del botón.
                  pressed ? 'bg-muted ring-1 ring-inset ring-border' : 'bg-transparent',
                )}
              >
                {value === undefined ? (
                  <span className="h-[26px] w-8 animate-pulse rounded-md bg-muted" aria-hidden />
                ) : (
                  <span className="text-[22px] font-semibold leading-[26px] tabular-nums tracking-tight text-foreground">
                    {value}
                  </span>
                )}
                <span className={cn('truncate text-xs', pressed ? 'text-foreground' : 'text-muted-foreground')}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-0.5 border-t border-border pt-1 sm:w-[168px] sm:shrink-0 sm:grid-cols-1 sm:border-l sm:border-t-0 sm:pl-1 sm:pt-0">
          <CounterMenu
            icon={Building2}
            label="Por cliente"
            heading="Por cliente"
            disabled={!counters}
            selectedName={selectedClient?.name}
            empty="Ningún cliente con tickets abiertos."
            items={(counters?.byClient ?? []).map((c) => ({
              key: { kind: 'client', id: c.clientId },
              name: c.name,
              count: c.count,
            }))}
            filters={filters}
            onSelect={onSelect}
          />
          <CounterMenu
            icon={Headset}
            label="Por asesor"
            heading="Por asesor"
            disabled={!counters}
            selectedName={selectedAssignee?.name}
            empty="Nadie tiene tickets abiertos asignados."
            note="Un ticket con dos asesores cuenta para los dos."
            items={(counters?.byAssignee ?? []).map((a) => ({
              key: { kind: 'assignee', id: a.userId },
              name: a.name,
              count: a.count,
              image: a.image,
            }))}
            filters={filters}
            onSelect={onSelect}
          />
        </div>
      </div>
    </div>
  );
}

interface CounterMenuItem {
  key: CounterKey;
  name: string;
  count: number;
  image?: string | null;
}

function CounterMenu({
  icon: Icon,
  label,
  heading,
  disabled,
  selectedName,
  empty,
  note,
  items,
  filters,
  onSelect,
}: {
  icon: typeof Building2;
  label: string;
  heading: string;
  disabled: boolean;
  selectedName: string | undefined;
  empty: string;
  note?: string;
  items: CounterMenuItem[];
  filters: TicketsFilters;
  onSelect: (key: CounterKey) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={selectedName ? `${label}: ${selectedName}` : label}
        className={cn(
          'flex h-[30px] min-w-0 items-center gap-2 rounded-md px-2.5 text-[13px] font-medium transition-colors',
          'hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          'data-[state=open]:bg-muted data-[state=open]:text-foreground',
          selectedName ? 'bg-muted text-foreground' : 'bg-transparent text-muted-foreground',
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{selectedName ?? label}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="flex items-center justify-between font-mono text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          <span>{heading}</span>
          <span>Abiertos</span>
        </DropdownMenuLabel>
        {items.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">{empty}</p>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            {items.map((item) => (
              <DropdownMenuCheckboxItem
                key={item.key.kind === 'client' || item.key.kind === 'assignee' ? item.key.id : item.key.kind}
                checked={isCounterActive(filters, item.key)}
                onCheckedChange={() => onSelect(item.key)}
                className="gap-2.5 py-2"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[10px] font-semibold text-foreground">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    getInitials(item.name)
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="font-mono text-[13px] tabular-nums text-muted-foreground">{item.count}</span>
              </DropdownMenuCheckboxItem>
            ))}
          </div>
        )}
        {note && (
          <>
            <DropdownMenuSeparator />
            <p className="px-2 py-1.5 text-xs text-muted-foreground">{note}</p>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
