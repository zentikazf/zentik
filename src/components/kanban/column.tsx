'use client';

import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { RiAddLine, RiDeleteBinLine, RiMoreLine, RiPencilLine } from '@remixicon/react';
import { Chip } from '@/components/base/badges/chip';
import { Counter } from '@/components/base/badges/counter';
import { Button } from '@/components/base/buttons/button';
import { Dropdown, DropdownItem, DropdownPopover, DropdownTrigger } from '@/components/base/dropdown/dropdown';
import { columnChipColor } from '@/components/project-board/card-view';
import type { BoardColumn } from '@/types';
import { cx } from '@/utils/cx';
import { KanbanCard } from './card';

interface KanbanColumnProps {
  column: BoardColumn;
  currentUserId?: string;
  currentUserRoleId?: string;
  onAddTask?: () => void;
  onEditColumn?: () => void;
  onDeleteColumn?: () => void;
  onTaskClick?: (taskId: string) => void;
}

export function KanbanColumn({ column, currentUserId, currentUserRoleId, onAddTask, onEditColumn, onDeleteColumn, onTaskClick }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [menuOpen, setMenuOpen] = useState(false);

  const hasMenu = onEditColumn || onDeleteColumn;
  const tasks = column.tasks || [];

  return (
    <section className="group flex min-h-0 min-w-64 flex-1 basis-0 flex-col gap-2 rounded-2xl bg-background-secondary-default p-2">
      <header className="flex items-center gap-2 px-1 pt-1">
        <h3 className="flex min-w-0">
          <Chip variant="caption" color={columnChipColor(column.color)} className="truncate">
            {column.name}
          </Chip>
        </h3>
        <Counter>{tasks.length}</Counter>
        <span className="flex-1" />
        {hasMenu && (
          <Dropdown isOpen={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownTrigger
              aria-label={`Acciones de la columna ${column.name}`}
              className={cx(
                'inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-text-tertiary hover:bg-background-primary-hover hover:text-text-primary',
                // Shown on demand with a mouse; always visible on touch and narrow screens.
                !menuOpen && 'lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100',
              )}
            >
              <RiMoreLine className="size-3.5" aria-hidden />
            </DropdownTrigger>
            <DropdownPopover aria-label="Acciones de la columna" placement="bottom end" variant="compact" className="w-48">
              {onEditColumn && (
                <DropdownItem onSelect={() => { setMenuOpen(false); onEditColumn(); }}>
                  <RiPencilLine className="size-4" aria-hidden />
                  <span className="text-body-medium">Editar columna</span>
                </DropdownItem>
              )}
              {onDeleteColumn && (
                <DropdownItem onSelect={() => { setMenuOpen(false); onDeleteColumn(); }}>
                  <RiDeleteBinLine className="size-4 text-status-rose-text" aria-hidden />
                  <span className="text-body-medium text-status-rose-text">Eliminar columna</span>
                </DropdownItem>
              )}
            </DropdownPopover>
          </Dropdown>
        )}
        {onAddTask && (
          <Button variant="ghost" size="xs" iconOnly leadingIcon={RiAddLine} aria-label={`Agregar tarea en ${column.name}`} onClick={onAddTask} />
        )}
      </header>

      <div
        ref={setNodeRef}
        className={cx(
          'flex min-h-32 flex-1 flex-col gap-2 rounded-2lg transition-shadow lg:min-h-0 lg:overflow-y-auto *:shrink-0',
          isOver && 'ring-2 ring-border-focus-ring',
        )}
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              currentUserId={currentUserId}
              currentUserRoleId={currentUserRoleId}
              onClick={onTaskClick ? () => onTaskClick(task.id) : undefined}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="flex items-center justify-center py-8 text-caption-1-medium text-text-tertiary">
            Arrastra tareas aquí
          </div>
        )}
      </div>
    </section>
  );
}
