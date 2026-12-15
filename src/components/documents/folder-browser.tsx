'use client';

import type { ReactNode } from 'react';
import { ChevronRight, EyeOff, Folder } from 'lucide-react';
import { cn } from '@/lib/utils';
import { folderPath, type FolderNode } from '@/lib/document-folders';

/** El camino desde la raíz hasta la carpeta abierta. Cada tramo, salvo el último, vuelve a esa carpeta. */
export function FolderBreadcrumb({
  folders,
  currentId,
  rootLabel,
  onNavigate,
}: {
  folders: FolderNode[];
  currentId: string | null;
  rootLabel: string;
  onNavigate: (folderId: string | null) => void;
}) {
  const crumbs = [{ id: null as string | null, name: rootLabel }, ...folderPath(folders, currentId)];
  return (
    <nav aria-label="Carpetas" className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <span key={c.id ?? 'root'} className="flex min-w-0 items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />}
            {last ? (
              <span aria-current="page" className="truncate font-medium text-foreground">
                {c.name}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate(c.id)}
                className="truncate rounded px-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {c.name}
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/** DOC-R19, para el equipo: la carpeta abierta (o una de arriba) está oculta, así que el cliente no ve nada de acá. */
export function HiddenBranchNotice() {
  return (
    <div className="flex items-start gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-xs text-warning">
      <EyeOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        El cliente no ve esta carpeta ni nada de lo que tiene adentro, porque está oculta (ella o una carpeta de arriba).
      </span>
    </div>
  );
}

/** "3 elementos", "1 elemento" o "Vacía". */
export function contentsLabel(count: number): string {
  if (count === 0) return 'Vacía';
  return count === 1 ? '1 elemento' : `${count} elementos`;
}

/** Una carpeta en la lista: abrirla es hacer clic en su nombre. `actions` va a la derecha. */
export function FolderRow({
  name,
  subtitle,
  muted,
  compact,
  onOpen,
  actions,
}: {
  name: string;
  subtitle: ReactNode;
  muted?: boolean;
  /** Filas más bajas, como la sección de documentos del cliente. */
  compact?: boolean;
  onOpen: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className={cn('flex items-center gap-3', compact ? 'p-3' : 'p-4')}>
      <button type="button" onClick={onOpen} className="group flex min-w-0 flex-1 items-center gap-3 text-left">
        <Folder
          className={cn(
            'shrink-0',
            compact ? 'h-7 w-7' : 'h-8 w-8',
            muted ? 'fill-muted text-muted-foreground' : 'fill-primary/15 text-primary',
          )}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground group-hover:underline">{name}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground/70">{subtitle}</p>
        </div>
      </button>
      {actions ?? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />}
    </div>
  );
}
