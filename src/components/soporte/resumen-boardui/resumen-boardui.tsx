'use client';

import { useEffect, useState } from 'react';
import { RiAddLine, RiBarChartLine, RiRefreshLine } from '@remixicon/react';
import { Button } from '@/components/base/buttons/button';
import { Skeleton } from '@/components/base/skeleton/skeleton';
import { SoporteSectionHeader } from '@/components/soporte/soporte-section-header';
import { NewTicketDialog } from '@/components/tickets/new-ticket-dialog';
import { updatedLabel } from '@/lib/support-summary';
import { flexGapUnsupported, markTvStyles } from '@/lib/tv-compat';
import { cx } from '@/utils/cx';
import { ByAssignee, ByClient, Stats, StatusStrip } from './cards';
import { DailyCard } from './daily-chart';
import { FiltersBar } from './filters';
import { useResumen } from './use-resumen';

/** Soporte › Resumen con los componentes de BoardUI: los mismos datos, filtros y enlaces que el Resumen actual. */
export function ResumenBoardui() {
  const { filters, applyFilters, summary, loading, error, updatedAt, reload, open, afterCreate, exporting, exportCsv } = useResumen();
  const [showCreate, setShowCreate] = useState(false);
  const [noFlexGap, setNoFlexGap] = useState(false);
  useEffect(() => setNoFlexGap(flexGapUnsupported()), []);
  // En la tele, la hoja propia (src/styles/resumen-tv.css) reemplaza a Tailwind mientras la página está abierta.
  useEffect(() => markTvStyles(document.documentElement, CSS), []);

  return (
    // `space-y` y no `gap` en la raíz: las reglas `.no-flex-gap` de globals.css solo llegan a sus descendientes.
    <div className={cx('space-y-4', noFlexGap && 'no-flex-gap')}>
      <SoporteSectionHeader
        active="resumen"
        meta={updatedAt && <span className="text-caption-1-medium text-text-secondary">{updatedLabel(updatedAt)}</span>}
        actions={
          <NewTicketDialog
            open={showCreate}
            onOpenChange={setShowCreate}
            onCreated={afterCreate}
            trigger={
              <Button size="small" leadingIcon={RiAddLine}>
                Nuevo ticket
              </Button>
            }
          />
        }
      />

      <FiltersBar filters={filters} onApply={applyFilters} totals={summary?.totals ?? null} exporting={exporting} onExport={exportCsv} />

      {loading && !summary ? (
        <Loading />
      ) : error ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl bg-background-secondary-default py-16 text-center">
          <RiBarChartLine className="size-10 text-foreground-icon-tertiary" aria-hidden />
          <p className="text-body-medium text-text-error-primary">{error}</p>
          <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={reload}>
            Reintentar
          </Button>
        </div>
      ) : !summary ? null : summary.totals.created === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-background-secondary-default py-16 text-center">
          <RiBarChartLine className="size-10 text-foreground-icon-tertiary" aria-hidden />
          <p className="text-body-medium text-text-secondary">No ingresaron tickets en este período.</p>
        </div>
      ) : (
        // Mientras llega el período nuevo queda el anterior, atenuado.
        <div aria-busy={loading} className={cx('flex flex-col gap-4 transition-opacity', loading && 'opacity-60')}>
          <Stats summary={summary} filters={filters} open={open} />
          <DailyCard summary={summary} filters={filters}>
            <StatusStrip byStatus={summary.byStatus} filters={filters} />
          </DailyCard>
          <div className="grid gap-4 xl:grid-cols-2">
            <ByClient byClient={summary.byClient} filters={filters} />
            <ByAssignee byAssignee={summary.byAssignee} filters={filters} />
          </div>
        </div>
      )}
    </div>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}
