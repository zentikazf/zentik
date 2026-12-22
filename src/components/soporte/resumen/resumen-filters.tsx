'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Download, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { businessDayKey } from '@/lib/business-time';
import { CRITICALITY_LABEL, CRITICALITY_VALUES, type Criticality } from '@/lib/criticality';
import { detectPreset, formatDayKey, periodLabel, presetRange, type PeriodPreset } from '@/lib/support-period';
import {
  rangeProblem,
  resultLabel,
  slaChoice,
  slaOutcomesOf,
  type ResumenFilters,
  type SlaChoice,
} from '@/lib/support-summary';
import type { StatusTab, TicketCategoryType } from '@/lib/tickets-filters';
import { STATUS_LABEL } from '@/components/tickets/ticket-status-machine';
import { useOrg } from '@/providers/org-provider';
import { useStaffMembers } from '@/hooks/use-staff-members';
import type { TicketsSummary } from '@/services/ticket.service';

// Período, selects y "Filtrando" del Resumen (S6). Todo cambio va a la URL del Resumen (`onApply`).

export type CsvKind = 'tickets' | 'daily';

interface Option {
  value: string;
  label: string;
}

const PERIODS: { value: Exclude<PeriodPreset, 'all'>; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
  { value: 'prev-month', label: 'Mes anterior' },
  { value: 'range', label: 'Rango' },
];

const STATUS_OPTIONS: Option[] = (['OPEN', 'IN_PROGRESS', 'WAITING_CLIENT', 'RESOLVED', 'CLOSED'] as const).map((s) => ({
  value: s,
  label: STATUS_LABEL[s],
}));
const CRITICALITY_OPTIONS: Option[] = CRITICALITY_VALUES.map((c) => ({ value: c, label: CRITICALITY_LABEL[c] }));
const TYPE_OPTIONS: Option[] = [
  { value: 'SUPPORT_REQUEST', label: 'Soporte' },
  { value: 'NEW_DEVELOPMENT', label: 'Desarrollo' },
];
const SLA_OPTIONS: Option[] = [
  { value: 'COMPLIED', label: 'Cumplido' },
  { value: 'BREACHED', label: 'Vencido' },
  { value: 'NO_SLA', label: 'Sin SLA' },
];

/** Las listas del backend llegan como arreglo o como `{ data }` (paginadas). */
const listOf = <T,>(data: T[] | { data?: T[] } | null | undefined): T[] =>
  Array.isArray(data) ? data : (data?.data ?? []);

/** Clientes, proyectos (del cliente elegido) y asesores del equipo, para los selects. */
export function useFilterOptions(clientId: string | null) {
  const { orgId } = useOrg();
  const [clients, setClients] = useState<Option[]>([]);
  // Proyectos con el pedido al que pertenecen: una respuesta de otro cliente (u otra org) no se ofrece.
  const [loadedProjects, setLoadedProjects] = useState<{ key: string; options: Option[] } | null>(null);
  const projectsKey = `${orgId}|${clientId ?? ''}`;
  // Asesores: el equipo sin los usuarios de los clientes, la misma lista que la bandeja.
  const staff = useStaffMembers();
  const advisors = useMemo(() => staff.map((m) => ({ value: m.user.id, label: m.user.name })), [staff]);

  useEffect(() => {
    if (!orgId) return;
    api
      .get<{ id: string; name: string }[] | { data?: { id: string; name: string }[] }>(`/organizations/${orgId}/clients?limit=200`)
      .then((res) => setClients(listOf(res.data).map((c) => ({ value: c.id, label: c.name }))))
      .catch(() => setClients([]));
  }, [orgId]);

  useEffect(() => {
    if (!orgId) return;
    // Si cambia el cliente antes de que llegue la respuesta, la vieja no pisa a la nueva (como useClientProjectOptions).
    let stale = false;
    api
      .get<{ id: string; name: string }[] | { data?: { id: string; name: string }[] }>(
        `/organizations/${orgId}/projects?${clientId ? `clientId=${encodeURIComponent(clientId)}` : 'limit=100'}`,
      )
      .then((res) => {
        if (!stale) setLoadedProjects({ key: projectsKey, options: listOf(res.data).map((p) => ({ value: p.id, label: p.name })) });
      })
      .catch(() => {
        if (!stale) setLoadedProjects({ key: projectsKey, options: [] });
      });
    return () => {
      stale = true;
    };
  }, [orgId, clientId, projectsKey]);

  const projects = useMemo(
    () => (loadedProjects?.key === projectsKey ? loadedProjects.options : []),
    [loadedProjects, projectsKey],
  );

  return { clients, projects, advisors };
}

function FilterSelect({
  label,
  value,
  options,
  allLabel = 'Todos',
  onChange,
}: {
  label: string;
  value: string | null;
  options: Option[];
  allLabel?: string;
  onChange: (value: string | null) => void;
}) {
  return (
    <Select value={value ?? 'all'} onValueChange={(v) => onChange(v === 'all' ? null : v)}>
      <SelectTrigger
        className={cn(
          'h-9 w-auto min-w-32 max-w-64 gap-2 rounded-lg text-[13px]',
          value !== null && 'border-foreground',
        )}
      >
        <span className="text-muted-foreground">{label}</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const labelOf = (options: Option[], value: string | null) => options.find((o) => o.value === value)?.label ?? '…';

interface ResumenFiltersBarProps {
  filters: ResumenFilters;
  onApply: (patch: Partial<ResumenFilters>) => void;
  totals: TicketsSummary['totals'] | null;
  exporting: boolean;
  onExport: (kind: CsvKind) => void;
}

export function ResumenFiltersBar({ filters, onApply, totals, exporting, onExport }: ResumenFiltersBarProps) {
  const { clients, projects, advisors } = useFilterOptions(filters.clientId);
  const { createdFrom: from, createdTo: to } = filters;

  // "Rango" se elige aunque las fechas coincidan con un atajo; un período a mano ya llega como rango.
  const detected = detectPreset(from, to, businessDayKey());
  const [rangeOpen, setRangeOpen] = useState(detected === 'range');
  const preset: PeriodPreset = rangeOpen || detected === 'range' ? 'range' : detected;

  // Las fechas del rango se aplican recién cuando forman un período válido.
  const [draft, setDraft] = useState({ from, to });
  useEffect(() => setDraft({ from, to }), [from, to]);
  const problem = preset === 'range' ? rangeProblem(draft.from, draft.to) : null;

  const changeDraft = (next: { from: string; to: string }) => {
    setDraft(next);
    if (!rangeProblem(next.from, next.to)) onApply({ createdFrom: next.from, createdTo: next.to });
  };

  const choosePreset = (value: Exclude<PeriodPreset, 'all'>) => {
    if (value === 'range') {
      setRangeOpen(true);
      return;
    }
    setRangeOpen(false);
    // Fuera de 'all', los atajos siempre tienen los dos bordes.
    const range = presetRange(value, businessDayKey()) as { from: string; to: string };
    onApply({ createdFrom: range.from, createdTo: range.to });
  };

  const sla = slaChoice(filters.slaOutcome);
  // Un chip por filtro activo, con lo que deja al quitarlo.
  const chips: { key: string; label: string; clear: Partial<ResumenFilters> }[] = [];
  if (filters.clientId) chips.push({ key: 'Cliente', label: labelOf(clients, filters.clientId), clear: { clientId: null, projectId: null } });
  if (filters.projectId) chips.push({ key: 'Proyecto', label: labelOf(projects, filters.projectId), clear: { projectId: null } });
  if (filters.assigneeId) chips.push({ key: 'Asesor', label: labelOf(advisors, filters.assigneeId), clear: { assigneeId: null } });
  if (filters.status !== 'all') chips.push({ key: 'Estado', label: labelOf(STATUS_OPTIONS, filters.status), clear: { status: 'all' } });
  if (filters.criticality.length > 0) {
    chips.push({ key: 'Criticidad', label: labelOf(CRITICALITY_OPTIONS, filters.criticality[0]), clear: { criticality: [] } });
  }
  if (filters.category.length > 0) chips.push({ key: 'Tipo', label: labelOf(TYPE_OPTIONS, filters.category[0]), clear: { category: [] } });
  if (sla && sla !== 'all') chips.push({ key: 'SLA', label: labelOf(SLA_OPTIONS, sla), clear: { slaOutcome: [] } });

  // "Limpiar filtros" deja el período: sin él no hay Resumen.
  const clearAll = () =>
    onApply({ clientId: null, projectId: null, assigneeId: null, status: 'all', criticality: [], category: [], slaOutcome: [] });

  return (
    <section aria-label="Filtros" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Período" className="inline-flex items-center gap-0.5 rounded-full border border-border bg-muted p-0.5">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={preset === p.value}
              onClick={() => choosePreset(p.value)}
              className={cn(
                'whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-medium transition-colors',
                'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
                // `bg-transparent` explícito: navegadores viejos (la tele) descartan el reset de botones de Tailwind.
                preset === p.value ? 'bg-background text-foreground' : 'bg-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === 'range' ? (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="resumen-desde" className="text-xs text-muted-foreground">
              Desde
            </label>
            <Input
              id="resumen-desde"
              type="date"
              value={draft.from}
              max={draft.to || undefined}
              onChange={(e) => changeDraft({ ...draft, from: e.target.value })}
              aria-describedby={problem ? 'resumen-rango-problema' : undefined}
              className="h-8 w-36 text-xs"
            />
            <label htmlFor="resumen-hasta" className="text-xs text-muted-foreground">
              Hasta
            </label>
            <Input
              id="resumen-hasta"
              type="date"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(e) => changeDraft({ ...draft, to: e.target.value })}
              aria-describedby={problem ? 'resumen-rango-problema' : undefined}
              className="h-8 w-36 text-xs"
            />
            <span id="resumen-rango-problema" aria-live="polite" className="text-xs text-destructive">
              {problem}
            </span>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-mono text-[13px] text-muted-foreground">
            <CalendarDays className="h-4 w-4" aria-hidden />
            {from === to ? formatDayKey(from) : `${formatDayKey(from)} – ${formatDayKey(to)}`}
          </span>
        )}

        <div className="ml-auto flex items-center gap-3">
          {totals && <span className="whitespace-nowrap font-mono text-[13px] text-muted-foreground">{resultLabel(totals)}</span>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={exporting}>
                {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {exporting ? 'Generando...' : 'Exportar CSV'}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={() => onExport('tickets')}>Tickets del período</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onExport('daily')}>Ingresos por cliente y día</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="Cliente"
          value={filters.clientId}
          options={clients}
          onChange={(clientId) => onApply({ clientId, projectId: null })}
        />
        <FilterSelect label="Proyecto" value={filters.projectId} options={projects} onChange={(projectId) => onApply({ projectId })} />
        <FilterSelect label="Asesor" value={filters.assigneeId} options={advisors} onChange={(assigneeId) => onApply({ assigneeId })} />
        <FilterSelect
          label="Estado"
          value={filters.status === 'all' ? null : filters.status}
          options={STATUS_OPTIONS}
          onChange={(status) => onApply({ status: (status ?? 'all') as StatusTab })}
        />
        <FilterSelect
          label="Criticidad"
          value={filters.criticality[0] ?? null}
          options={CRITICALITY_OPTIONS}
          allLabel="Todas"
          onChange={(c) => onApply({ criticality: c ? [c as Criticality] : [] })}
        />
        <FilterSelect
          label="Tipo"
          value={filters.category[0] ?? null}
          options={TYPE_OPTIONS}
          onChange={(c) => onApply({ category: c ? [c as TicketCategoryType] : [] })}
        />
        <FilterSelect
          label="SLA"
          value={sla && sla !== 'all' ? sla : null}
          options={SLA_OPTIONS}
          onChange={(choice) => onApply({ slaOutcome: slaOutcomesOf((choice ?? 'all') as SlaChoice) })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Filtrando</span>
        <span className="inline-flex h-7 items-center rounded-full bg-muted px-3 text-xs font-medium text-foreground">
          {periodLabel(from, to)}
        </span>
        {chips.map((chip) => (
          <span
            key={chip.key}
            className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-xs font-medium text-foreground"
          >
            {chip.key}: {chip.label}
            <button
              type="button"
              aria-label={`Quitar filtro ${chip.key}`}
              onClick={() => onApply(chip.clear)}
              className="grid h-5 w-5 place-items-center rounded-full bg-transparent text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        ))}
        {chips.length > 0 && (
          <button
            type="button"
            onClick={clearAll}
            className="rounded-sm bg-transparent text-xs font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            Limpiar filtros
          </button>
        )}
      </div>
    </section>
  );
}
