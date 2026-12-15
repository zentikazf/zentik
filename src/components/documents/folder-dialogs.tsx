'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MAX_FOLDER_NAME_LENGTH, folderPathLabel, type FolderNode } from '@/lib/document-folders';

/** Crear o renombrar una carpeta. `onSubmit` muestra su propio error; el diálogo solo espera. */
export function FolderNameDialog({
  open,
  title,
  description,
  initialName = '',
  submitLabel,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description?: string;
  initialName?: string;
  submitLabel: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => Promise<boolean>;
}) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setName(initialName);
  }, [open, initialName]);

  const trimmed = name.trim();
  const unchanged = trimmed === initialName.trim();
  const submit = async () => {
    // Enter envía el formulario aunque el botón esté deshabilitado: sin cambios no se manda nada.
    if (!trimmed || unchanged || saving) return;
    setSaving(true);
    const ok = await onSubmit(trimmed);
    setSaving(false);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-2"
        >
          <Label htmlFor="folder-name">Nombre</Label>
          <Input
            id="folder-name"
            autoFocus
            value={name}
            maxLength={MAX_FOLDER_NAME_LENGTH}
            onChange={(e) => setName(e.target.value)}
            placeholder="Por ejemplo: Contratos"
          />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={!trimmed || saving || unchanged}>
            {saving ? 'Guardando...' : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const ROOT = '__root__';

/**
 * Elegir a qué carpeta va algo (DOC-R12, DOC-R15). `targets` ya viene filtrado: para una carpeta,
 * sin ella ni sus subcarpetas (`folderMoveTargets`); para un documento, todas.
 */
export function MoveToFolderDialog({
  open,
  title,
  rootLabel,
  folders,
  targets,
  currentFolderId,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  title: string;
  rootLabel: string;
  folders: FolderNode[];
  targets: FolderNode[];
  currentFolderId: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (folderId: string | null) => Promise<boolean>;
}) {
  const [target, setTarget] = useState(currentFolderId ?? ROOT);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setTarget(currentFolderId ?? ROOT);
  }, [open, currentFolderId]);

  const options = targets
    .map((f) => ({ id: f.id, label: folderPathLabel(folders, f.id) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
  const unchanged = target === (currentFolderId ?? ROOT);

  const submit = async () => {
    if (unchanged || saving) return;
    setSaving(true);
    const ok = await onSubmit(target === ROOT ? null : target);
    setSaving(false);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Carpeta de destino</Label>
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ROOT}>{rootLabel}</SelectItem>
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={unchanged || saving}>
            {saving ? 'Moviendo...' : 'Mover'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
