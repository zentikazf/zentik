'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, File as FileIcon, Image as ImageIcon, Download, AlertCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { formatRelative } from '@/lib/utils';
import { formatFileSize, isUpdated } from '@/lib/document-utils';
import { childFolders, countContents, documentsIn, folderPath, type FolderNode } from '@/lib/document-folders';
import { FolderBreadcrumb, FolderRow, contentsLabel } from '@/components/documents/folder-browser';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface ClientDocument {
  id: string;
  name: string;
  description?: string | null;
  mimeType: string;
  size: number;
  uploadedAt: string;
  updatedAt: string;
  uploadedByName: string | null;
  deleted: boolean;
  /** DOC-R20: la carpeta del documento; sin carpeta está en la raíz (DOC-R16). */
  folderId?: string | null;
}

function getFileIcon(mimeType: string) {
  if (mimeType?.startsWith('image/')) return ImageIcon;
  if (mimeType?.includes('pdf') || mimeType?.includes('document')) return FileText;
  return FileIcon;
}

/**
 * Los documentos que el equipo comparte con el cliente, en sus carpetas (solo lectura).
 *
 * El backend ya manda solo la rama visible (DOC-R19, DOC-R20): las carpetas ocultas y todo lo que
 * tienen adentro no llegan. Si las carpetas no cargan, se listan igual los documentos de la raíz.
 */
export function PortalDocumentBrowser({
  documentsPath,
  foldersPath,
  downloadPath,
  subtitle,
  emptyTitle,
  emptyText,
}: {
  documentsPath: string;
  foldersPath: string;
  downloadPath: (id: string) => string;
  subtitle: string;
  emptyTitle: string;
  emptyText: string;
}) {
  const [docs, setDocs] = useState<ClientDocument[]>([]);
  const [folders, setFolders] = useState<FolderNode[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Al cambiar de proyecto, una respuesta que llega tarde no pisa la del proyecto nuevo.
    let current = true;
    setLoading(true);
    setCurrentFolderId(null);
    Promise.all([
      api
        .get<ClientDocument[]>(documentsPath)
        .then((res) => {
          if (current) setDocs(res.data || []);
        })
        .catch((err) => {
          if (!current) return;
          setDocs([]);
          toast.error('Error', err instanceof ApiError ? err.message : 'No se pudieron cargar los documentos');
        }),
      // Sin carpetas, los documentos que están en una quedan sin mostrar: nunca se ve de más.
      api
        .get<FolderNode[]>(foldersPath)
        .then((res) => {
          if (current) setFolders(res.data || []);
        })
        .catch((err) => {
          if (!current) return;
          setFolders([]);
          toast.error('Error', err instanceof ApiError ? err.message : 'No se pudieron cargar las carpetas');
        }),
    ]).finally(() => {
      if (current) setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [documentsPath, foldersPath]);

  const handleDownload = (id: string, deleted: boolean) => {
    if (deleted) return;
    window.open(`${API_URL}/api/v1${downloadPath(id)}`, '_blank');
  };

  // Si la carpeta abierta ya no está, se vuelve a la raíz.
  const openId = currentFolderId && folderPath(folders, currentFolderId).length > 0 ? currentFolderId : null;
  const foldersHere = childFolders(folders, openId);
  const docsHere = documentsIn(docs, openId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Documentos</h1>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full" />)}
        </div>
      ) : docs.length === 0 && folders.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <FileIcon className="mx-auto h-12 w-12 text-muted-foreground/50" />
          <h2 className="mt-4 text-lg font-medium">{emptyTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{emptyText}</p>
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          {folders.length > 0 && (
            <div className="border-b px-4 py-3">
              <FolderBreadcrumb
                folders={folders}
                currentId={openId}
                rootLabel="Documentos"
                onNavigate={setCurrentFolderId}
              />
            </div>
          )}
          {foldersHere.length === 0 && docsHere.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted-foreground">Esta carpeta está vacía</p>
          ) : (
            <div className="divide-y">
              {foldersHere.map((f) => (
                <FolderRow
                  key={f.id}
                  name={f.name}
                  subtitle={contentsLabel(countContents(folders, docs, f.id))}
                  onOpen={() => setCurrentFolderId(f.id)}
                />
              ))}
              {docsHere.map((d) => {
                const Icon = getFileIcon(d.mimeType);
                const updated = isUpdated(d.uploadedAt, d.updatedAt);
                return (
                  <div key={d.id} className={`flex items-center gap-3 p-4 ${d.deleted ? 'opacity-60' : ''}`}>
                    <Icon className="h-8 w-8 shrink-0 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-foreground truncate">{d.name}</p>
                        {updated && !d.deleted && (
                          <Badge className="bg-info/10 text-info border-transparent text-[10px]">Actualizado</Badge>
                        )}
                        {d.deleted && (
                          <Badge className="bg-muted text-muted-foreground text-[10px]">
                            <AlertCircle className="mr-1 h-3 w-3" /> Eliminado por el equipo
                          </Badge>
                        )}
                      </div>
                      {d.description && (
                        <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{d.description}</p>
                      )}
                      <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                        {formatFileSize(d.size)} · {d.uploadedByName ?? 'Equipo'} · {formatRelative(d.uploadedAt)}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownload(d.id, d.deleted)}
                      disabled={d.deleted}
                    >
                      <Download className="mr-2 h-4 w-4" /> Descargar
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
