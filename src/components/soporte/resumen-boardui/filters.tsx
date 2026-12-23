'use client';

import { useEffect, useState, type Key } from 'react';
import { RiCalendarLine, RiCloseLine, RiDownloadLine } from '@remixicon/react';
import { Button } from '@/components/base/buttons/button';
import { Chip } from '@/components/base/badges/chip';
import { Dropdown, DropdownItem, DropdownPopover, DropdownTrigger } from '@/components/base/dropdown/dropdown';
import { InputBase } from '@/components/base/input/input';
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control';
import { Select, SelectItem } from '@/components/base/select/select';
import { useFilterOptions } from '@/components/soporte/resumen/resumen-filters';
import { STATUS_LABEL } from '@/components/tickets/ticket-status-machine';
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
import type { TicketsSummary } from '@/services/ticket.service';
import type { CsvKind } from './use-resumen';

// Los filtros del Resumen (mismas reglas que `resumen-filters.tsx`) con los componentes de BoardUI.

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
  const items: Option[] = [{ value: 'all', label: allLabel }, ...options];
  return (
    // El `div`: React Aria pone un `<template>` delante del select, y los márgenes de `.no-flex-gap` lo contarían.
    <div>
      <Select
        aria-label={label}
        className="max-w-64"
        popoverClassName="max-w-80"
        selectedKey={value ?? 'all'}
        onSelectionChange={(key: Key | null) => onChange(key === null || key === 'all' ? null : String(key))}
        // Un solo hijo: el `gap` del disparador no existe en la tele.
        renderValue={({ selectedText }) => (
          <span className="truncate">
            <span className="text-text-secondary">{label} </span>
            {selectedText || '…'}
          </span>
        )}
      >
        {items.map((o) => (
          <SelectItem key={o.value} id={o.value} textValue={o.label}>
            {o.label}
          </SelectItem>
        ))}
      </Select>
    </div>
  );
}

const labelOf = (options: Option[], value: string | null) => options.find((o) => o.value === value)?.label ?? '…';

export function FiltersBar({
  filters,
  onApply,
  totals,
  exporting,
  onExport,
}: {
  filters: ResumenFilters;
  onApply: (patch: Partial<ResumenFilters>) => void;
  totals: TicketsSummary['totals'] | null;
  exporting: boolean;
  onExport: (kind: CsvKind) => void;
}) {
  const { clients, projects, advisors } = useFilterOptions(filters.clientId);
  const { createdFrom: from, createdTo: to } = filters;
  const [exportOpen, setExportOpen] = useState(false);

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
    const range = presetRange(value, businessDayKey()) as { from: string; to: string };
    onApply({ createdFrom: range.from, createdTo: range.to });
  };

  const sla = slaChoice(filters.slaOutcome);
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
    <section aria-label="Filtros" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          aria-label="Período"
          selectedKeys={[preset]}
          onSelectionChange={(keys) => choosePreset([...keys][0] as Exclude<PeriodPreset, 'all'>)}
        >
          {PERIODS.map((p) => (
            <SegmentedControlItem key={p.value} id={p.value}>
              {p.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>

        {preset === 'range' ? (
          <div className="flex flex-wrap items-center gap-2">
            {(['from', 'to'] as const).map((side) => (
              <label key={side} className="flex items-center gap-2 text-body-medium text-text-secondary">
                <span>{side === 'from' ? 'Desde' : 'Hasta'}</span>
                <InputBase
                  size="small"
                  type="date"
                  value={draft[side]}
                  min={side === 'to' ? draft.from || undefined : undefined}
                  max={side === 'from' ? draft.to || undefined : undefined}
                  onChange={(e) => changeDraft({ ...draft, [side]: e.target.value })}
                  aria-describedby={problem ? 'resumen-rango-problema' : undefined}
                  fieldClassName="w-40"
                />
              </label>
            ))}
            <span id="resumen-rango-problema" aria-live="polite" className="text-body-medium text-text-error-primary">
              {problem}
            </span>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-body-medium text-text-secondary tabular-nums">
            <RiCalendarLine className="size-4" aria-hidden />
            {from === to ? formatDayKey(from) : `${formatDayKey(from)} – ${formatDayKey(to)}`}
          </span>
        )}

        <div className="ml-auto flex items-center gap-3">
          {totals && <span className="whitespace-nowrap text-body-medium text-text-secondary tabular-nums">{resultLabel(totals)}</span>}
          <Dropdown isOpen={exportOpen} onOpenChange={setExportOpen}>
            <DropdownTrigger
              isDisabled={exporting}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-button-default bg-background-primary-default px-2 text-body-medium text-text-primary shadow-xs hover:bg-background-primary-hover"
            >
              <RiDownloadLine className="size-4" aria-hidden />
              {exporting ? 'Generando...' : 'Exportar CSV'}
            </DropdownTrigger>
            <DropdownPopover aria-label="Exportar CSV" placement="bottom end" variant="compact">
              {(
                [
                  ['tickets', 'Tickets del período'],
                  ['daily', 'Ingresos por cliente y día'],
                ] as const
              ).map(([kind, label]) => (
                <DropdownItem
                  key={kind}
                  onSelect={() => {
                    setExportOpen(false);
                    onExport(kind);
                  }}
                >
                  {label}
                </DropdownItem>
              ))}
            </DropdownPopover>
          </Dropdown>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Cliente" value={filters.clientId} options={clients} onChange={(clientId) => onApply({ clientId, projectId: null })} />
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
        <span className="text-caption-1-semibold uppercase text-text-secondary">Filtrando</span>
        <Chip color="soft">{periodLabel(from, to)}</Chip>
        {chips.map((chip) => (
          <Chip key={chip.key} color="soft" className="pe-1">
            {chip.key}: {chip.label}
            <button
              type="button"
              aria-label={`Quitar filtro ${chip.key}`}
              onClick={() => onApply(chip.clear)}
              className="ms-1 inline-flex size-4 items-center justify-center rounded-full bg-transparent text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <RiCloseLine className="size-3.5" aria-hidden />
            </button>
          </Chip>
        ))}
        {chips.length > 0 && (
          <Button variant="secondary" size="xs" onClick={clearAll}>
            Limpiar filtros
          </Button>
        )}
      </div>
    </section>
  );
}
