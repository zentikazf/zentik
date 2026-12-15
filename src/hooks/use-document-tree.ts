'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import type { FolderNode } from '@/lib/document-folders';

/** Una carpeta del árbol del equipo (DOC-R18): siempre trae su marca de visibilidad. */
export interface TeamFolder extends FolderNode {
  clientVisible: boolean;
}

export type DocumentTreeOwner = { kind: 'project' | 'client'; id: string };

const errorMessage = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/**
 * El árbol de documentos de un proyecto o de un cliente para el equipo, y sus cambios.
 *
 * Cada cambio devuelve `true` si salió bien y vuelve a cargar el árbol. Si el backend lo rechaza
 * (nombre repetido, más de 5 niveles, carpeta con contenido, sin permiso) muestra su mensaje.
 */
export function useDocumentTree<TDoc extends { id: string; folderId?: string | null }>(owner: DocumentTreeOwner) {
  const base = owner.kind === 'project' ? `/projects/${owner.id}` : `/clients/${owner.id}`;
  const [folders, setFolders] = useState<TeamFolder[]>([]);
  const [documents, setDocuments] = useState<TDoc[]>([]);
  const [loading, setLoading] = useState(true);
  // Si cambia el proyecto o el cliente, la respuesta del anterior que llega tarde se descarta.
  const currentBase = useRef(base);
  currentBase.current = base;

  const reload = useCallback(async () => {
    try {
      const res = await api.get<{ folders: TeamFolder[]; documents: TDoc[] }>(`${base}/document-tree`);
      if (currentBase.current !== base) return;
      setFolders(res.data?.folders ?? []);
      setDocuments(res.data?.documents ?? []);
    } catch (err) {
      if (currentBase.current !== base) return;
      toast.error('Error', errorMessage(err, 'Error al cargar documentos'));
    } finally {
      if (currentBase.current === base) setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    // Al cambiar de dueño no queda el árbol del anterior en pantalla, ni aunque falle la carga.
    setFolders([]);
    setDocuments([]);
    setLoading(true);
    reload();
  }, [reload]);

  const run = async (action: () => Promise<unknown>, success: string, fallback: string, detail?: string) => {
    try {
      await action();
      toast.success(success, detail);
      await reload();
      return true;
    } catch (err) {
      toast.error('Error', errorMessage(err, fallback));
      return false;
    }
  };

  return {
    folders,
    documents,
    setDocuments,
    loading,
    reload,
    /** DOC-R1, DOC-R2, DOC-R3: la carpeta nace oculta para el cliente. */
    createFolder: (name: string, parentId: string | null) =>
      run(
        () => api.post(`${base}/document-folders`, { name, parentId }),
        'Carpeta creada',
        'No se pudo crear la carpeta',
        'Está oculta para el cliente. Activá el ojito cuando quieras que la vea.',
      ),
    /** DOC-R11 */
    renameFolder: (folderId: string, name: string) =>
      run(() => api.patch(`/document-folders/${folderId}`, { name }), 'Carpeta renombrada', 'No se pudo renombrar'),
    /** DOC-R12 */
    moveFolder: (folderId: string, parentId: string | null) =>
      run(() => api.patch(`/document-folders/${folderId}`, { parentId }), 'Carpeta movida', 'No se pudo mover'),
    /** DOC-R17: cambia solo esta carpeta; lo de adentro conserva su marca. */
    setFolderVisibility: (folderId: string, clientVisible: boolean) =>
      run(
        () => api.patch(`/document-folders/${folderId}`, { clientVisible }),
        clientVisible ? 'Carpeta visible para el cliente' : 'Carpeta oculta para el cliente',
        'No se pudo cambiar la visibilidad',
        clientVisible ? 'Ve lo que tenga marcado visible adentro.' : 'No ve nada de lo que tiene adentro.',
      ),
    /** DOC-R23, DOC-R24 */
    deleteFolder: (folderId: string) =>
      run(() => api.delete(`/document-folders/${folderId}`), 'Carpeta eliminada', 'No se pudo eliminar la carpeta'),
    /** DOC-R15 */
    moveDocument: (documentId: string, folderId: string | null) =>
      run(() => api.patch(`/documents/${documentId}/folder`, { folderId }), 'Documento movido', 'No se pudo mover'),
  };
}
