'use client';

import { useState } from 'react';
import { Eye, EyeOff, FolderInput, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { childFolders, countContents, folderMoveTargets, visibleToClientIn } from '@/lib/document-folders';
import type { TeamFolder, useDocumentTree } from '@/hooks/use-document-tree';
import { FolderRow, contentsLabel } from './folder-browser';
import { FolderNameDialog, MoveToFolderDialog } from './folder-dialogs';

type Tree = Pick<
  ReturnType<typeof useDocumentTree<{ id: string; folderId?: string | null }>>,
  'folders' | 'documents' | 'setFolderVisibility' | 'renameFolder' | 'moveFolder' | 'deleteFolder'
>;

/**
 * Las subcarpetas de la carpeta abierta, con lo que el equipo puede hacer con cada una.
 * Va dentro de la lista (`divide-y`), antes de los documentos. Necesita un `TooltipProvider` arriba.
 */
export function TeamFolderRows({
  tree,
  currentId,
  onlyVisible,
  rootLabel,
  compact,
  onOpen,
}: {
  tree: Tree;
  currentId: string | null;
  onlyVisible: boolean;
  rootLabel: string;
  /** Mismo tamaño que las filas compactas de documentos (sección del cliente). */
  compact?: boolean;
  onOpen: (folderId: string) => void;
}) {
  const [renaming, setRenaming] = useState<TeamFolder | null>(null);
  const [moving, setMoving] = useState<TeamFolder | null>(null);
  const { folders, documents } = tree;

  const inFolder = childFolders(folders, currentId);
  const rows = onlyVisible ? visibleToClientIn(folders, currentId, inFolder) : inFolder;
  const icon = compact ? 'h-3.5 w-3.5' : 'h-4 w-4';

  const handleDelete = async (folder: TeamFolder) => {
    if (!confirm(`¿Eliminar la carpeta "${folder.name}"?`)) return;
    await tree.deleteFolder(folder.id);
  };

  return (
    <>
      {rows.map((folder) => {
        const count = countContents(folders, documents, folder.id);
        return (
          <FolderRow
            key={folder.id}
            name={folder.name}
            subtitle={contentsLabel(count)}
            muted={!folder.clientVisible}
            compact={compact}
            onOpen={() => onOpen(folder.id)}
            actions={
              <div className={cn('flex items-center', compact ? 'gap-1.5' : 'gap-2')}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={folder.clientVisible ? 'Ocultar carpeta al cliente' : 'Mostrar carpeta al cliente'}
                      onClick={() => tree.setFolderVisibility(folder.id, !folder.clientVisible)}
                      className={cn(
                        'flex items-center justify-center rounded-md border transition-colors',
                        compact ? 'h-7 w-7' : 'h-8 w-8',
                        folder.clientVisible
                          ? 'border-success/40 bg-success/10 text-success hover:bg-success/20'
                          : 'border-border bg-muted text-muted-foreground hover:bg-muted/80',
                      )}
                    >
                      {folder.clientVisible ? <Eye className={icon} /> : <EyeOff className={icon} />}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {folder.clientVisible
                      ? 'Visible para el cliente: ve lo que tenga marcado visible adentro'
                      : 'Oculta: el cliente no ve nada de lo que tiene adentro. Clic para mostrarla'}
                  </TooltipContent>
                </Tooltip>

                {/* Mismo ancho que el botón de descarga de los documentos, para que las columnas coincidan. */}
                <span className={compact ? 'w-7' : 'w-10'} aria-hidden />

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={compact ? 'h-7 w-7 p-0' : undefined}
                      aria-label={`Acciones de la carpeta ${folder.name}`}
                    >
                      <MoreVertical className={icon} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setRenaming(folder)}>
                      <Pencil className="mr-2 h-4 w-4" /> Renombrar
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setMoving(folder)}>
                      <FolderInput className="mr-2 h-4 w-4" /> Mover
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleDelete(folder)}
                      disabled={count > 0}
                      className="text-destructive"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      {count > 0 ? 'Eliminar (vaciala primero)' : 'Eliminar'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            }
          />
        );
      })}

      <FolderNameDialog
        open={!!renaming}
        title="Renombrar carpeta"
        initialName={renaming?.name ?? ''}
        submitLabel="Guardar"
        onOpenChange={(o) => !o && setRenaming(null)}
        onSubmit={(name) => tree.renameFolder(renaming!.id, name)}
      />

      <MoveToFolderDialog
        open={!!moving}
        title={moving ? `Mover la carpeta "${moving.name}"` : 'Mover carpeta'}
        rootLabel={`${rootLabel} (raíz)`}
        folders={folders}
        targets={moving ? folderMoveTargets(folders, moving.id) : []}
        currentFolderId={moving?.parentId ?? null}
        onOpenChange={(o) => !o && setMoving(null)}
        onSubmit={(parentId) => tree.moveFolder(moving!.id, parentId)}
      />
    </>
  );
}
