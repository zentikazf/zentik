'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, Search, SearchX, TicketIcon, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { createDebouncer, emptyStateText, pageItems } from '@/lib/tickets-inbox';
import { DEFAULT_PAGE_SIZE_OPTIONS } from '@/components/tickets/tickets-pagination';
import type { StatusTab } from '@/lib/tickets-filters';
import type { TicketStats } from '@/types/ticket.types';

// ─── Pestañas (R2.3, R4.8) ────────────────────────────────────────────────

const TABS: { value: StatusTab; label: string }[] = [
  { value: 'ACTIVE', label: 'Abiertos' },
  { value: 'OPEN', label: 'Nuevo' },
  { value: 'IN_PROGRESS', label: 'En curso' },
  { value: 'IN_REVIEW', label: 'En revisión' },
  { value: 'RESOLVED', label: 'Resuelto' },
  { value: 'CLOSED', label: 'Cancelados' },
];

/**
 * Pestañas con su conteo de `/stats` (toda la org, sin filtros, como hoy). "Abiertos" (Nuevo + En curso) y
 * "En revisión" (tombstone) aparecen solo mientras están activas, o En revisión si todavía tiene tickets.
 */
export function InboxTabs({
  active,
  stats,
  onChange,
}: {
  active: StatusTab;
  stats: TicketStats | null;
  onChange: (tab: StatusTab) => void;
}) {
  const count = (tab: StatusTab): number | null => {
    if (!stats) return null;
    if (tab === 'ACTIVE') return stats.OPEN + stats.IN_PROGRESS;
    if (tab === 'all') return stats.TOTAL;
    return stats[tab];
  };
  const visible = TABS.filter((t) => {
    if (t.value === 'ACTIVE') return active === 'ACTIVE';
    if (t.value === 'IN_REVIEW') return (stats?.IN_REVIEW ?? 0) > 0 || active === 'IN_REVIEW';
    return true;
  });
  return (
    <div
      role="tablist"
      aria-label="Estados"
      className="flex w-full items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1"
    >
      {visible.map((t) => {
        const selected = t.value === active;
        const n = count(t.value);
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(t.value)}
            className={cn(
              'inline-flex flex-1 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              selected ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
            {n !== null && <span className="text-[11px] font-normal text-muted-foreground">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ─── Buscador (R2.4) ──────────────────────────────────────────────────────

/** Buscador "Buscar por título o número". Aplica 300 ms después de la última tecla. */
export function InboxSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const pendingRef = useRef(value);
  // Lo último que mandamos: el eco de la URL no pisa lo que se sigue escribiendo.
  const sentRef = useRef(value);
  const [debouncer] = useState(() =>
    createDebouncer(() => {
      sentRef.current = pendingRef.current;
      onChangeRef.current(pendingRef.current);
    }, 300),
  );

  // La URL manda cuando cambia desde afuera: "Limpiar filtros", un enlace o volver atrás.
  useEffect(() => {
    if (value === sentRef.current) return;
    sentRef.current = value;
    pendingRef.current = value;
    setDraft(value);
    debouncer.cancel();
  }, [value, debouncer]);
  useEffect(() => () => debouncer.cancel(), [debouncer]);

  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label="Buscar por título o número"
        placeholder="Buscar por título o número"
        className="h-9 pl-9"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          pendingRef.current = e.target.value;
          debouncer.trigger();
        }}
      />
    </div>
  );
}

// ─── Estado vacío (R2.8) ──────────────────────────────────────────────────

export function InboxEmpty({
  tab,
  hasFilters,
  onClear,
}: {
  tab: StatusTab;
  hasFilters: boolean;
  onClear: () => void;
}) {
  const { title, hint } = emptyStateText(tab, hasFilters);
  const Icon = hasFilters ? SearchX : TicketIcon;
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Icon className="h-5 w-5 text-muted-foreground" aria-hidden />
      </span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      {hasFilters && (
        <Button variant="secondary" size="sm" className="mt-4 h-8 gap-1.5" onClick={onClear}>
          <X className="h-3.5 w-3.5" /> Limpiar filtros
        </Button>
      )}
    </div>
  );
}

// ─── "Nuevos tickets" ─────────────────────────────────────────────────────

/** Un alta o cierre por socket no mueve la página: el usuario decide refrescar. */
export function NewTicketsButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="flex justify-center pb-2">
      <Button
        variant="secondary"
        size="sm"
        className="h-8 gap-1.5 rounded-full"
        onClick={onClick}
        title="Hay tickets nuevos — actualizar lista"
      >
        <ArrowUp className="h-3.5 w-3.5" /> Nuevos tickets
      </Button>
    </div>
  );
}

// ─── Pie (R2.9) ───────────────────────────────────────────────────────────

/** "1–15 de 42", la paginación y la cantidad por página (10, 15, 20 o 50). */
export function InboxFooter({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  if (total === 0) return null;
  const current = Math.min(Math.max(1, page), Math.max(1, totalPages));
  const from = (current - 1) * limit + 1;
  const to = Math.min(current * limit, total);
  const items = pageItems(totalPages, current);
  const goTo = (target: number) => {
    const clamped = Math.min(Math.max(1, target), Math.max(1, totalPages));
    if (clamped !== current) onPageChange(clamped);
  };
  return (
    // En celular la lista ocupa todo el ancho: el botón flotante del asistente no tapa el selector.
    <footer className="flex shrink-0 items-center gap-2 border-t border-border py-2.5 pl-4 pr-20 lg:pr-4">
      <span className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
        {from}–{to} de {total}
      </span>
      <nav aria-label="Páginas" className="ml-auto flex items-center gap-0.5">
        {items.length > 0 && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => goTo(current - 1)}
            disabled={current <= 1}
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        )}
        {items.map((item, i) =>
          item === 'ellipsis' ? (
            <span key={`e${i}`} className="px-1 text-xs text-muted-foreground" aria-hidden>
              …
            </span>
          ) : (
            <Button
              key={item}
              variant={item === current ? 'secondary' : 'ghost'}
              size="icon"
              className="h-8 w-8 text-xs"
              onClick={() => goTo(item)}
              aria-label={`Página ${item}`}
              aria-current={item === current ? 'page' : undefined}
            >
              {item}
            </Button>
          ),
        )}
        {items.length > 0 && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => goTo(current + 1)}
            disabled={current >= totalPages}
            aria-label="Página siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        )}
      </nav>
      <Select value={String(limit)} onValueChange={(v) => onPageSizeChange(Number(v))}>
        <SelectTrigger className="h-8 w-[68px] shrink-0 text-xs sm:w-[132px]" aria-label={`Tickets por página: ${limit}`}>
          <SelectValue>
            {limit}
            <span className="hidden sm:inline"> por página</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {DEFAULT_PAGE_SIZE_OPTIONS.map((opt) => (
            <SelectItem key={opt} value={String(opt)}>
              {opt} por página
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </footer>
  );
}
