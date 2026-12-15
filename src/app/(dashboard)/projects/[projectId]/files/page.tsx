'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  File as FileIcon,
  Image as ImageIcon,
  FileText,
  Download,
  Trash2,
  Eye,
  EyeOff,
  Pencil,
  MoreVertical,
  CheckCircle2,
  Plus,
  FolderPlus,
  FolderInput,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { formatRelative, formatDate, cn } from '@/lib/utils';
import { formatFileSize, isUpdated } from '@/lib/document-utils';
import { useDocumentTree } from '@/hooks/use-document-tree';
import {
  canCreateFolderIn,
  childFolders,
  documentsIn,
  folderPath,
  folderPathLabel,
  isHiddenBranch,
  visibleToClientIn,
  MAX_FOLDER_DEPTH,
} from '@/lib/document-folders';
import { FolderBreadcrumb, HiddenBranchNotice } from '@/components/documents/folder-browser';
import { FolderNameDialog, MoveToFolderDialog } from '@/components/documents/folder-dialogs';
import { TeamFolderRows } from '@/components/documents/team-folder-rows';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface DocumentItem {
  id: string;
  name: string;
  description?: string | null;
  originalName: string;
  mimeType: string;
  size: number;
  projectId?: string | null;
  taskId?: string | null;
  folderId?: string | null;
  clientVisible?: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  uploadedBy?: { id: string; name: string };
  task?: { id: string; title: string } | null;
  downloadEvents?: Array<{
    id: string;
    downloadedAt: string;
    user: { id: string; name: string };
  }>;
  _count?: { downloadEvents: number };
}

function getFileIcon(mimeType: string) {
  if (mimeType?.startsWith('image/')) return ImageIcon;
  if (mimeType?.includes('pdf') || mimeType?.includes('document')) return FileText;
  return FileIcon;
}

export default function FilesPage() {
  const { projectId } = useParams<{ projectId: string }>();
  // DOC-R18: el árbol completo (carpetas y documentos), sin el límite de 20 filas del listado viejo.
  const tree = useDocumentTree<DocumentItem>({ kind: 'project', id: projectId });
  const { folders, documents: files, setDocuments: setFiles, loading, reload: loadFiles } = tree;
  const [onlyVisible, setOnlyVisible] = useState(false);

  // Carpetas: la abierta (null = raíz), y los diálogos de crear carpeta y de mover un documento.
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [movingDoc, setMovingDoc] = useState<DocumentItem | null>(null);

  // Upload state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit state
  const [editTarget, setEditTarget] = useState<DocumentItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editing, setEditing] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  // Si la carpeta abierta ya no está (otro la borró), se vuelve a la raíz.
  useEffect(() => {
    if (!loading && currentFolderId && folderPath(folders, currentFolderId).length === 0) setCurrentFolderId(null);
  }, [loading, folders, currentFolderId]);

  const resetUpload = () => {
    setUploadFile(null);
    setUploadTitle('');
    setUploadDescription('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUpload = async () => {
    if (!uploadFile) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      const params = new URLSearchParams();
      if (uploadTitle.trim()) params.set('title', uploadTitle.trim());
      if (uploadDescription.trim()) params.set('description', uploadDescription.trim());
      // DOC-R14: se sube a la carpeta abierta; sin carpeta va a la raíz, como antes (DOC-R27).
      if (currentFolderId) params.set('folderId', currentFolderId);
      const qs = params.toString() ? `?${params}` : '';

      const res = await fetch(
        `${API_URL}/api/v1/projects/${projectId}/documents${qs}`,
        {
          method: 'POST',
          credentials: 'include',
          body: formData,
        },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error?.message || data?.message || 'Error al subir');
      }
      toast.success('Documento subido', 'Quedó privado. Activá el ojito cuando esté listo para compartir.');
      setUploadOpen(false);
      resetUpload();
      loadFiles();
    } catch (err) {
      toast.error('Error', err instanceof Error ? err.message : 'No se pudo subir el documento');
    } finally {
      setUploading(false);
    }
  };

  const toggleVisibility = async (fileId: string, current: boolean) => {
    try {
      await api.patch(`/documents/${fileId}/visibility`, { clientVisible: !current });
      toast.success(!current ? 'Visible para el cliente' : 'Oculto del cliente');
      setFiles((prev) => prev.map((f) => (f.id === fileId ? { ...f, clientVisible: !current } : f)));
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'No se pudo cambiar visibilidad');
    }
  };

  const handleDelete = async (fileId: string, name: string) => {
    if (!confirm(`¿Eliminar el documento "${name}"? El cliente verá un aviso de "Eliminado".`)) return;
    try {
      await api.delete(`/documents/${fileId}`);
      toast.success('Documento eliminado');
      loadFiles();
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'No se pudo eliminar');
    }
  };

  const handleDownload = (fileId: string) => {
    window.open(`${API_URL}/api/v1/documents/${fileId}/download`, '_blank');
  };

  const openEdit = (doc: DocumentItem) => {
    setEditTarget(doc);
    setEditTitle(doc.name);
    setEditDescription(doc.description ?? '');
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
  };

  const closeEdit = () => {
    setEditTarget(null);
    setEditTitle('');
    setEditDescription('');
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
  };

  const handleEditSubmit = async () => {
    if (!editTarget) return;
    setEditing(true);
    try {
      const formData = new FormData();
      if (editFile) formData.append('file', editFile);
      if (editTitle.trim()) formData.append('name', editTitle.trim());
      // Permitir limpiar la descripción enviando string vacío
      formData.append('description', editDescription.trim());

      const res = await fetch(`${API_URL}/api/v1/documents/${editTarget.id}/edit`, {
        method: 'PATCH',
        credentials: 'include',
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error?.message || data?.message || 'Error al editar');
      }
      toast.success('Documento actualizado');
      closeEdit();
      loadFiles();
    } catch (err) {
      toast.error('Error', err instanceof Error ? err.message : 'No se pudo editar');
    } finally {
      setEditing(false);
    }
  };

  // La carpeta abierta: primero sus subcarpetas (TeamFolderRows), después sus documentos.
  // DOC-R16: un documento sin carpeta está en la raíz. El árbol ya trae solo documentos del proyecto.
  const docsInFolder = documentsIn(files, currentFolderId);
  const foldersInFolder = childFolders(folders, currentFolderId);
  const docsHere = onlyVisible ? visibleToClientIn(folders, currentFolderId, docsInFolder) : docsInFolder;
  const foldersHere = onlyVisible ? visibleToClientIn(folders, currentFolderId, foldersInFolder) : foldersInFolder;
  const currentHidden = isHiddenBranch(folders, currentFolderId);
  const canCreateHere = canCreateFolderIn(folders, currentFolderId);
  const placeLabel = currentFolderId ? folderPathLabel(folders, currentFolderId) : 'la raíz de Documentos';
  const emptyMessage =
    files.length === 0 && folders.length === 0
      ? 'Subí el primer documento del proyecto o creá una carpeta'
      : onlyVisible
        ? 'No hay nada visible para el cliente acá'
        : 'Esta carpeta está vacía';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Documentos</h1>
          <p className="text-sm text-muted-foreground">
            Organizalos en carpetas y compartilos con el cliente desde su portal. Documentos y carpetas nacen privados — activá el ojito cuando estén listos.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setCreateFolderOpen(true)}
            disabled={!canCreateHere}
            title={canCreateHere ? undefined : `Se permiten hasta ${MAX_FOLDER_DEPTH} niveles de carpetas`}
          >
            <FolderPlus className="mr-2 h-4 w-4" /> Nueva carpeta
          </Button>
          <Button onClick={() => setUploadOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Subir documento
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
        <div className="flex items-center gap-2">
          <Switch checked={onlyVisible} onCheckedChange={setOnlyVisible} id="only-visible" />
          <Label htmlFor="only-visible" className="text-sm cursor-pointer">Solo visibles al cliente</Label>
        </div>
      </div>

      {/* Lista: el camino de carpetas arriba, después subcarpetas y documentos de la carpeta abierta */}
      <div className="rounded-xl border bg-card">
        <div className="border-b px-4 py-3">
          <FolderBreadcrumb
            folders={folders}
            currentId={currentFolderId}
            rootLabel="Documentos"
            onNavigate={setCurrentFolderId}
          />
        </div>
        {currentHidden && <HiddenBranchNotice />}
        {loading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : foldersHere.length === 0 && docsHere.length === 0 ? (
          <div className="p-12 text-center">
            <FileIcon className="mx-auto h-10 w-10 text-muted-foreground/50" />
            <p className="mt-3 text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
        ) : (
          <TooltipProvider delayDuration={200}>
            <div className="divide-y">
              <TeamFolderRows
                tree={tree}
                currentId={currentFolderId}
                onlyVisible={onlyVisible}
                rootLabel="Documentos"
                onOpen={setCurrentFolderId}
              />
              {docsHere.map((f) => {
                const Icon = getFileIcon(f.mimeType);
                const downloads = f._count?.downloadEvents ?? 0;
                const isDeleted = !!f.deletedAt;
                const updated = isUpdated(f.createdAt, f.updatedAt);
                return (
                  <div key={f.id} className={cn('flex items-center gap-3 p-4', isDeleted && 'opacity-50')}>
                    <Icon className="h-8 w-8 shrink-0 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-foreground truncate">{f.name}</p>
                        {updated && !isDeleted && (
                          <Badge className="bg-info/10 text-info border-transparent text-[10px]">Actualizado</Badge>
                        )}
                        {isDeleted && <Badge variant="destructive" className="text-[10px]">Eliminado</Badge>}
                      </div>
                      {f.description && (
                        <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{f.description}</p>
                      )}
                      <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                        {formatFileSize(f.size)} · {f.uploadedBy?.name ?? 'Anon'} · {formatRelative(f.createdAt)}
                      </p>
                      {downloads > 0 && f.downloadEvents && f.downloadEvents.length > 0 && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="mt-1 inline-flex items-center gap-1 cursor-help">
                              <CheckCircle2 className="h-3 w-3 text-success" />
                              <span className="text-[11px] text-success">
                                {downloads === 1
                                  ? `Descargado por ${f.downloadEvents[0].user.name}`
                                  : `Descargado ${downloads} veces`}
                              </span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            <div className="space-y-1 text-xs">
                              {f.downloadEvents.slice(0, 5).map((ev) => (
                                <div key={ev.id}>
                                  <strong>{ev.user.name}</strong> — {formatDate(ev.downloadedAt)}
                                </div>
                              ))}
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => toggleVisibility(f.id, !!f.clientVisible)}
                            disabled={isDeleted}
                            className={cn(
                              'flex h-8 w-8 items-center justify-center rounded-md border transition-colors',
                              f.clientVisible
                                ? 'border-success/40 bg-success/10 text-success hover:bg-success/20'
                                : 'border-border bg-muted text-muted-foreground hover:bg-muted/80',
                              isDeleted && 'cursor-not-allowed',
                            )}
                          >
                            {f.clientVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          {!f.clientVisible
                            ? 'Oculto del cliente — clic para compartir'
                            : currentHidden
                              ? 'Marcado visible, pero el cliente no lo ve: la carpeta está oculta'
                              : 'Visible para el cliente'}
                        </TooltipContent>
                      </Tooltip>

                      <Button variant="ghost" size="sm" onClick={() => handleDownload(f.id)} disabled={isDeleted}>
                        <Download className="h-4 w-4" />
                      </Button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" disabled={isDeleted}>
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEdit(f)}>
                            <Pencil className="mr-2 h-4 w-4" /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setMovingDoc(f)}>
                            <FolderInput className="mr-2 h-4 w-4" /> Mover a carpeta
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDelete(f.id, f.name)}
                            className="text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" /> Eliminar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>
          </TooltipProvider>
        )}
      </div>

      {/* Modal subir documento */}
      <Dialog open={uploadOpen} onOpenChange={(o) => { setUploadOpen(o); if (!o) resetUpload(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Subir documento</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Archivo *</Label>
              <Input
                ref={fileInputRef}
                type="file"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setUploadFile(f);
                  if (f && !uploadTitle.trim()) setUploadTitle(f.name);
                }}
              />
              {uploadFile && (
                <p className="text-xs text-muted-foreground">
                  {uploadFile.name} · {formatFileSize(uploadFile.size)}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Título</Label>
              <Input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Nombre visible del documento"
              />
            </div>
            <div className="space-y-2">
              <Label>Descripción (opcional)</Label>
              <Textarea
                value={uploadDescription}
                onChange={(e) => setUploadDescription(e.target.value)}
                placeholder="Subtítulo o nota corta sobre el documento..."
                rows={3}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Se sube a {placeLabel}, como privado. Activá el ojito en la lista cuando esté listo para compartir con el cliente.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setUploadOpen(false); resetUpload(); }}>Cancelar</Button>
            <Button onClick={handleUpload} disabled={!uploadFile || uploading}>
              {uploading ? 'Subiendo...' : 'Subir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal editar documento */}
      <Dialog open={!!editTarget} onOpenChange={(o) => { if (!o) closeEdit(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar documento</DialogTitle>
          </DialogHeader>
          {editTarget && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Reemplazar archivo (opcional)</Label>
                <Input
                  ref={editFileInputRef}
                  type="file"
                  onChange={(e) => setEditFile(e.target.files?.[0] || null)}
                />
                <p className="text-[11px] text-muted-foreground">
                  Actual: {editTarget.originalName} · {formatFileSize(editTarget.size)}.
                  Si subís un nuevo archivo, reemplaza al actual.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Título</Label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Nombre visible"
                />
              </div>
              <div className="space-y-2">
                <Label>Descripción</Label>
                <Textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Subtítulo o nota corta..."
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={closeEdit} disabled={editing}>Cancelar</Button>
            <Button onClick={handleEditSubmit} disabled={editing}>
              {editing ? 'Guardando...' : 'Guardar cambios'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DOC-R1, DOC-R3: la carpeta se crea en la abierta, oculta para el cliente */}
      <FolderNameDialog
        open={createFolderOpen}
        title="Nueva carpeta"
        description={`Se crea en ${placeLabel}, oculta para el cliente.`}
        submitLabel="Crear"
        onOpenChange={setCreateFolderOpen}
        onSubmit={(name) => tree.createFolder(name, currentFolderId)}
      />

      {/* DOC-R15 */}
      <MoveToFolderDialog
        open={!!movingDoc}
        title={movingDoc ? `Mover "${movingDoc.name}"` : 'Mover documento'}
        rootLabel="Documentos (raíz)"
        folders={folders}
        targets={folders}
        currentFolderId={movingDoc?.folderId ?? null}
        onOpenChange={(o) => !o && setMovingDoc(null)}
        onSubmit={(folderId) => tree.moveDocument(movingDoc!.id, folderId)}
      />
    </div>
  );
}
