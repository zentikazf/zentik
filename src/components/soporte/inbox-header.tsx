'use client';

import { useState } from 'react';
import { Download, List, Loader2, MoreHorizontal, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { NewTicketDialog } from '@/components/tickets/new-ticket-dialog';
import { useOnnixSync } from '@/components/tickets/onnix-sync-button';
import { SoporteSectionHeader } from './soporte-section-header';
import type { ConnectionStatus } from '@/hooks/use-tickets-socket';
import type { TicketDetail } from '@/types/ticket.types';

interface InboxHeaderProps {
  wsStatus: ConnectionStatus;
  shouldFallbackPoll: boolean;
  isResolvedTab: boolean;
  exporting: boolean;
  onExportCsv: () => void;
  onShowAll: () => void;
  onCreated: (ticket: TicketDetail) => void | Promise<void>;
}

/**
 * Encabezado de la bandeja (R2.2): "Soporte", el indicador de conexión con sus tres estados, "Más acciones"
 * (Sincronizar a Onnix si el rol lo permite, Exportar CSV en Resuelto y Ver todos los tickets) y "Nuevo
 * ticket" como acción principal. Es el encabezado de la sección: en el cupo 1 lleva las pestañas debajo.
 */
export function InboxHeader({
  wsStatus,
  shouldFallbackPoll,
  isResolvedTab,
  exporting,
  onExportCsv,
  onShowAll,
  onCreated,
}: InboxHeaderProps) {
  const [showCreate, setShowCreate] = useState(false);
  const onnix = useOnnixSync();

  return (
    <SoporteSectionHeader
      active="soporte"
      meta={<ConnectionIndicator status={wsStatus} shouldFallbackPoll={shouldFallbackPoll} />}
      actions={
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Más acciones de la bandeja">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {onnix.canSync && (
                <DropdownMenuItem onSelect={() => onnix.handleSync()} disabled={onnix.loading}>
                  <RefreshCw className={cn('mr-2 h-4 w-4', onnix.loading && 'animate-spin')} />
                  {onnix.loading ? 'Sincronizando...' : 'Sincronizar a Onnix'}
                </DropdownMenuItem>
              )}
              {isResolvedTab && (
                <DropdownMenuItem onSelect={() => onExportCsv()} disabled={exporting}>
                  {exporting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="mr-2 h-4 w-4" />
                  )}
                  {exporting ? 'Generando...' : 'Exportar CSV'}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => onShowAll()}>
                <List className="mr-2 h-4 w-4" />
                Ver todos los tickets
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <NewTicketDialog
            open={showCreate}
            onOpenChange={setShowCreate}
            onCreated={onCreated}
            trigger={
              <Button size="sm" className="h-9 gap-1.5">
                <Plus className="h-4 w-4" /> Nuevo ticket
              </Button>
            }
          />
        </>
      }
    />
  );
}

/** "En vivo", "Reconectando..." o "Modo respaldo" (recarga cada 60 s si el socket lleva más de 30 s caído). */
function ConnectionIndicator({ status, shouldFallbackPoll }: { status: ConnectionStatus; shouldFallbackPoll: boolean }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
        <span className="h-2 w-2 rounded-full bg-success" aria-hidden /> En vivo
      </span>
    );
  }
  if (status === 'disconnected') {
    return (
      <span
        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wide text-warning"
        title={shouldFallbackPoll ? 'Actualizando cada 60s' : 'Reconectando...'}
      >
        <span className="h-2 w-2 rounded-full bg-warning" aria-hidden />
        {shouldFallbackPoll ? 'Modo respaldo' : 'Reconectando...'}
      </span>
    );
  }
  return null;
}
