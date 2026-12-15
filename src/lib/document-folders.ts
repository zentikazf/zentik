/**
 * Carpetas de documentos de un proyecto o de un cliente (spec documentos-carpetas de zentik-backend).
 *
 * El backend valida cada cambio. Estas funciones solo arman lo que el front muestra y lo que ofrece
 * hacer, para no proponer movimientos que el backend va a rechazar.
 */

/** Una carpeta del árbol. El portal la recibe sin `clientVisible`: solo ve la rama visible. */
export interface FolderNode {
  id: string;
  name: string;
  parentId: string | null;
  clientVisible?: boolean;
}

/** DOC-R10: una carpeta en la raíz es nivel 1; ninguna puede quedar más abajo que el 5. */
export const MAX_FOLDER_DEPTH = 5;
/** DOC-R9: largo máximo del nombre, sin contar espacios al borde. */
export const MAX_FOLDER_NAME_LENGTH = 120;

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
}

/** Subcarpetas directas de `parentId` (`null` es la raíz), ordenadas por nombre. */
export function childFolders<T extends FolderNode>(folders: T[], parentId: string | null): T[] {
  return sortByName(folders.filter((f) => f.parentId === parentId));
}

/** DOC-R16: un documento sin carpeta está en la raíz. */
export function documentsIn<T extends { folderId?: string | null }>(documents: T[], folderId: string | null): T[] {
  return documents.filter((d) => (d.folderId ?? null) === folderId);
}

/**
 * Las carpetas desde la raíz hasta `folderId`, para el camino de arriba de la lista. Vacío para la
 * raíz o para una carpeta que ya no está en el árbol.
 */
export function folderPath<T extends FolderNode>(folders: T[], folderId: string | null): T[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: T[] = [];
  let current = folderId ? byId.get(folderId) : undefined;
  if (folderId && !current) return [];
  while (current && path.length <= folders.length) {
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path;
}

/** "Contratos / 2026": el camino completo, para elegir destino al mover. */
export function folderPathLabel(folders: FolderNode[], folderId: string): string {
  return folderPath(folders, folderId).map((f) => f.name).join(' / ');
}

/** Nivel de una carpeta: 1 en la raíz. */
export function folderLevel(folders: FolderNode[], folderId: string): number {
  return folderPath(folders, folderId).length;
}

/** DOC-R10: dentro de `parentId` se puede crear una carpeta si no queda más abajo del nivel 5. */
export function canCreateFolderIn(folders: FolderNode[], parentId: string | null): boolean {
  return parentId === null || folderLevel(folders, parentId) < MAX_FOLDER_DEPTH;
}

function descendantIds(folders: FolderNode[], folderId: string): Set<string> {
  const ids = new Set<string>([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** Niveles que ocupa la rama de `folderId`: 1 si no tiene subcarpetas. */
function branchHeight(folders: FolderNode[], folderId: string): number {
  const children = folders.filter((f) => f.parentId === folderId);
  return 1 + Math.max(0, ...children.map((c) => branchHeight(folders, c.id)));
}

/**
 * Carpetas a las que se puede mover `folderId` (DOC-R12): ni ella misma ni sus subcarpetas (DOC-R13),
 * y sin que la rama movida pase del nivel 5 (DOC-R10). La raíz siempre se puede: la rama ya entra.
 */
export function folderMoveTargets<T extends FolderNode>(folders: T[], folderId: string): T[] {
  const excluded = descendantIds(folders, folderId);
  const height = branchHeight(folders, folderId);
  return sortByName(
    folders.filter((f) => !excluded.has(f.id) && folderLevel(folders, f.id) + height <= MAX_FOLDER_DEPTH),
  );
}

/** DOC-R19: el cliente no ve una carpeta si ella o alguna de las de arriba está oculta. */
export function isHiddenBranch(folders: FolderNode[], folderId: string | null): boolean {
  return folderPath(folders, folderId).some((f) => f.clientVisible === false);
}

/** Lo que el cliente ve de una carpeta: lo marcado visible, y nada si la carpeta está en una rama oculta (DOC-R19). */
export function visibleToClientIn<T extends { clientVisible?: boolean }>(
  folders: FolderNode[],
  folderId: string | null,
  items: T[],
): T[] {
  return isHiddenBranch(folders, folderId) ? [] : items.filter((i) => i.clientVisible);
}

/** Subcarpetas y documentos directos de una carpeta. Con algo adentro no se puede borrar (DOC-R24). */
export function countContents(
  folders: FolderNode[],
  documents: { folderId?: string | null }[],
  folderId: string,
): number {
  return folders.filter((f) => f.parentId === folderId).length + documentsIn(documents, folderId).length;
}
