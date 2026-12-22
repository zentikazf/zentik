'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { businessDayKey } from '@/lib/business-time';
import { CRITICALITY_LABEL, CRITICALITY_VALUES } from '@/lib/criticality';
import { detectPreset, formatDayKey, presetRange, type PeriodPreset } from '@/lib/support-period';
import {
  CATEGORY_LABEL,
  SLA_OUTCOME_LABEL,
  type SlaOutcome,
  type TicketCategoryType,
  type TicketsFilters,
} from '@/lib/tickets-filters';
import { clearFilterChips, filterChips, type FilterChip } from '@/lib/tickets-inbox';
import { cn } from '@/lib/utils';
import { useStaffMembers } from '@/hooks/use-staff-members';
import {
  OvershootFacet,
  ResolvedRangeFacet,
  SlaOutcomeFacet,
  useClientProjectOptions,
} from '@/components/tickets/tickets-facets-panel';

const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: 'all', label: 'Todo' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
  { value: 'prev-month', label: 'Mes anterior' },
  { value: 'range', label: 'Rango' },
];

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
const CRITICALITY_OPTIONS = CRITICALITY_VALUES.map((value) => ({ value, label: CRITICALITY_LABEL[value] }));
const CATEGORY_OPTIONS = options<TicketCategoryType>(CATEGORY_LABEL);
const SLA_OPTIONS = options<SlaOutcome>(SLA_OUTCOME_LABEL);

const EYEBROW = 'font-mono text-[11px] uppercase tracking-wide text-muted-foreground';
const LINK =
  'rounded-sm text-[13px] text-foreground underline underline-offset-[3px] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

interface InboxFiltersProps {
  filters: TicketsFilters;
  onApply: (patch: Partial<TicketsFilters>) => void;
  /** El buscador y el orden: van a la izquierda del ícono. */
  children: ReactNode;
}

/**
 * Filtros de la bandeja detrás de un ícono (S4): la insignia cuenta los filtros activos; el panel se despliega en
 * el lugar y cada cambio se aplica al instante. Cerrado y con filtros, la fila "Filtrando" muestra un chip por filtro.
 */
export function InboxFilters({ filters, onApply, children }: InboxFiltersProps) {
  const [open, setOpen] = useState(false);
  // "Rango" queda elegido aunque las fechas todavía no estén (o coincidan con un atajo).
  const [rangeChosen, setRangeChosen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(
    () => filters.slaOutcome.length > 1 || !!filters.overshootBucket || !!filters.resolvedFrom || !!filters.resolvedTo,
  );
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const badgeId = useId();
  const periodId = useId();
  const moreId = useId();

  // Con el panel cerrado también: los chips de un enlace del Resumen llegan con ids y muestran el nombre.
  const { clients, projects } = useClientProjectOptions(open || !!filters.clientId, filters.clientId);
  // Asesores: el equipo sin los usuarios de los clientes, la misma lista que el Resumen.
  const members = useStaffMembers(open || !!filters.assigneeId);

  const chips = filterChips(filters, {
    client: clients.find((c) => c.id === filters.clientId)?.name,
    project: projects.find((p) => p.id === filters.projectId)?.name,
    assignee: members.find((m) => m.user.id === filters.assigneeId)?.user.name,
  });

  const today = businessDayKey();
  const detected = detectPreset(filters.createdFrom, filters.createdTo, today);
  // "Hoy" (del Resumen) no es un atajo de la bandeja: se ve como rango.
  const preset: PeriodPreset = rangeChosen || detected === 'today' ? 'range' : detected;

  const choosePeriod = (value: PeriodPreset) => {
    setRangeChosen(value === 'range');
    if (value === 'range') return;
    const { from, to } = presetRange(value, today);
    onApply({ createdFrom: from, createdTo: to });
  };

  const clearAll = () => {
    setRangeChosen(false);
    onApply(clearFilterChips(filters));
  };

  // El chip desaparece: el foco vuelve al ícono para no perderse.
  const removeChip = (chip: FilterChip) => {
    if ('createdFrom' in chip.remove) setRangeChosen(false);
    onApply(chip.remove);
    toggleRef.current?.focus();
  };

  return (
    <>
      <div className="flex items-center gap-2">
        {children}
        <Button
          ref={toggleRef}
          type="button"
          variant="outline"
          size="icon"
          aria-label="Filtros"
          aria-expanded={open}
          aria-controls={panelId}
          aria-describedby={chips.length > 0 ? badgeId : undefined}
          onClick={() => setOpen((o) => !o)}
          className={cn('relative h-9 w-9 shrink-0 rounded-full', open && 'bg-muted')}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          {chips.length > 0 && (
            <span
              id={badgeId}
              className="absolute -right-1.5 -top-1.5 inline-grid h-5 min-w-[20px] place-items-center rounded-full bg-primary px-1 font-mono text-[11px] font-semibold leading-none text-primary-foreground"
            >
              {chips.length}
              <span className="sr-only"> filtros activos</span>
            </span>
          )}
        </Button>
      </div>

      {/* Sin utilidades de `display`: si no, le ganan al atributo `hidden`. */}
      <section
        id={panelId}
        aria-label="Filtros de Soporte"
        hidden={!open}
        className="max-h-[60dvh] space-y-3 overflow-y-auto rounded-xl border border-border bg-card p-3.5"
      >
        <div className="flex min-h-5 items-center gap-2">
          <p className={EYEBROW}>Filtros</p>
          {/* Solo con algo que limpiar. */}
          {chips.length > 0 && (
            <button type="button" onClick={clearAll} className={cn(LINK, 'ml-auto')}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="space-y-2">
          <p id={periodId} className="text-xs text-muted-foreground">
            Período de ingreso
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-labelledby={periodId}
              className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-muted p-0.5"
            >
              {PERIODS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={preset === p.value}
                  onClick={() => choosePeriod(p.value)}
                  className={cn(
                    'inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors',
                    'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                    preset === p.value ? 'bg-background text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {preset === 'range' ? (
              <div className="flex items-center gap-1.5">
                <Input
                  type="date"
                  aria-label="Ingreso desde"
                  value={filters.createdFrom ?? ''}
                  max={filters.createdTo ?? undefined}
                  onChange={(e) => onApply({ createdFrom: e.target.value || null })}
                  className="h-8 w-[140px] text-xs"
                />
                <span className="text-muted-foreground" aria-hidden>
                  –
                </span>
                <Input
                  type="date"
                  aria-label="Ingreso hasta"
                  value={filters.createdTo ?? ''}
                  min={filters.createdFrom ?? undefined}
                  onChange={(e) => onApply({ createdTo: e.target.value || null })}
                  className="h-8 w-[140px] text-xs"
                />
              </div>
            ) : (
              filters.createdFrom &&
              filters.createdTo && (
                <span className="font-mono text-xs text-muted-foreground">
                  {formatDayKey(filters.createdFrom)} – {formatDayKey(filters.createdTo)}
                </span>
              )
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <FacetSelect
            label="Cliente"
            allLabel="Todos"
            manyLabel="seleccionados"
            options={clients.map((c) => ({ value: c.id, label: c.name }))}
            selected={filters.clientId ? [filters.clientId] : []}
            // Otro cliente deja el proyecto vacío, como en "Mas filtros".
            onChange={([clientId]) => onApply({ clientId: clientId ?? null, projectId: null })}
          />
          <FacetSelect
            label="Proyecto"
            allLabel="Todos"
            manyLabel="seleccionados"
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
            selected={filters.projectId ? [filters.projectId] : []}
            onChange={([projectId]) => onApply({ projectId: projectId ?? null })}
            disabled={!filters.clientId}
          />
          <FacetSelect
            label="Asesor"
            allLabel="Todos"
            manyLabel="seleccionados"
            options={members.map((m) => ({ value: m.user.id, label: m.user.name }))}
            selected={filters.assigneeId ? [filters.assigneeId] : []}
            // Asesor y asignación se excluyen, como en los contadores (R4.6).
            onChange={([assigneeId]) =>
              onApply(assigneeId ? { assigneeId, assignment: null } : { assigneeId: null })
            }
          />
          <FacetSelect
            label="Criticidad"
            allLabel="Todas"
            manyLabel="seleccionadas"
            options={CRITICALITY_OPTIONS}
            selected={filters.criticality}
            onChange={(criticality) => onApply({ criticality })}
          />
          <FacetSelect
            label="Tipo"
            allLabel="Todos"
            manyLabel="seleccionados"
            options={CATEGORY_OPTIONS}
            selected={filters.category}
            onChange={(category) => onApply({ category })}
          />
          <FacetSelect
            label="SLA"
            allLabel="Todos"
            manyLabel="seleccionados"
            options={SLA_OPTIONS}
            selected={filters.slaOutcome}
            onChange={(slaOutcome) => onApply({ slaOutcome })}
          />
        </div>

        <div className="border-t border-border pt-2.5">
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls={moreId}
            onClick={() => setMoreOpen((o) => !o)}
            className="inline-flex flex-wrap items-center gap-x-1.5 rounded-sm text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight className={cn('h-3.5 w-3.5 transition-transform', moreOpen && 'rotate-90')} aria-hidden />
            Más filtros:
            <span className="text-foreground">Resultado SLA · Overshoot · Fecha de resolución</span>
          </button>
          <div id={moreId} hidden={!moreOpen} className="mt-3 space-y-4">
            <SlaOutcomeFacet value={filters.slaOutcome} onChange={(slaOutcome) => onApply({ slaOutcome })} />
            <OvershootFacet
              value={filters.overshootBucket}
              onChange={(overshootBucket) => onApply({ overshootBucket })}
            />
            <ResolvedRangeFacet from={filters.resolvedFrom} to={filters.resolvedTo} onChange={onApply} />
          </div>
        </div>
      </section>

      {!open && chips.length > 0 && (
        <div role="group" aria-label="Filtros activos" className="flex flex-wrap items-center gap-2">
          <span className={EYEBROW}>Filtrando</span>
          {chips.map((chip) => (
            <span
              key={chip.name}
              className="inline-flex h-7 min-w-0 max-w-full items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-xs font-medium text-foreground"
            >
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                aria-label={`Quitar filtro ${chip.name}`}
                onClick={() => removeChip(chip)}
                className="inline-grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          <button type="button" onClick={clearAll} className={LINK}>
            Limpiar
          </button>
        </div>
      )}
    </>
  );
}

const ALL = '__all';

/**
 * Selector de una faceta: "Todos" la vacía y elegir una opción deja solo esa. Con varias elegidas (desde
 * "Resultado SLA" o un enlace) muestra cuántas.
 */
function FacetSelect<T extends string>({
  label,
  allLabel,
  manyLabel,
  options,
  selected,
  onChange,
  disabled,
}: {
  label: string;
  allLabel: string;
  manyLabel: string;
  options: { value: T; label: string }[];
  selected: T[];
  onChange: (values: T[]) => void;
  disabled?: boolean;
}) {
  const display =
    selected.length === 0
      ? allLabel
      : selected.length === 1
        ? (options.find((o) => o.value === selected[0])?.label ?? '…')
        : `${selected.length} ${manyLabel}`;
  // Con varias elegidas no hay una opción marcada: el valor vacío muestra el texto de `placeholder`.
  const value = selected.length === 0 ? ALL : selected.length === 1 ? selected[0] : '';
  return (
    <Select value={value} onValueChange={(v) => onChange(v === ALL ? [] : [v as T])} disabled={disabled}>
      <SelectTrigger
        aria-label={`${label}: ${display}`}
        className={cn('h-9 gap-2 text-[13px]', selected.length > 0 && 'border-foreground bg-muted')}
      >
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className="min-w-0 flex-1 truncate text-left font-medium">
          <SelectValue placeholder={display}>{display}</SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
