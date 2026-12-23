'use client';

import { RiAddLine } from '@remixicon/react';
import { Avatar } from '@/components/base/avatar/avatar';
import { Chip } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { formatHours, getInitials } from '@/lib/utils';
import { avatarColor, columnChipColor, priorityChip } from './card-view';

export const STATUS_LABELS: Record<string, string> = {
  BACKLOG: 'Nuevo',
  TODO: 'Pendiente',
  IN_PROGRESS: 'En Desarrollo',
  IN_REVIEW: 'En Revisión',
  DONE: 'Completada',
  CANCELLED: 'Cancelada',
};

/** "Lista" mode: the task table of the project, with BoardUI's table recipe. */
export function TaskList({ tasks, onOpen, onCreate }: { tasks: any[]; onOpen: (taskId: string) => void; onCreate: () => void }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-background-secondary-default p-2">
      <div className="rounded-2lg bg-background-primary-default shadow-card">
        <table className="bui-table w-full min-w-[640px]">
          <thead>
            <tr>
              <th>Tarea</th>
              <th>Estado</th>
              <th>Prioridad</th>
              <th>Columna</th>
              <th>Asignado</th>
              <th className="text-end!">Horas</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr
                key={task.id}
                tabIndex={0}
                onClick={() => onOpen(task.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') onOpen(task.id); }}
                className="cursor-pointer outline-none hover:bg-background-primary-hover focus-visible:bg-background-primary-hover"
              >
                <td>
                  <p className="max-w-md truncate">{task.title}</p>
                  {task._count?.subTasks > 0 && (
                    <span className="text-caption-2-medium text-text-tertiary">{task._count.subTasks} subtarea(s)</span>
                  )}
                </td>
                <td className="whitespace-nowrap">{STATUS_LABELS[task.status] || task.status}</td>
                <td>
                  <Chip variant="caption" color={priorityChip(task.priority).color}>{priorityChip(task.priority).label}</Chip>
                </td>
                <td>
                  {task.boardColumn ? (
                    <Chip variant="caption" color={columnChipColor(task.boardColumn.color)}>{task.boardColumn.name}</Chip>
                  ) : (
                    <span className="text-text-tertiary">Sin asignar</span>
                  )}
                </td>
                <td>
                  <span className="flex gap-1">
                    {(task.assignments || []).slice(0, 3).map((a: any) => (
                      <Avatar
                        key={a.user?.id || a.id}
                        size="xs"
                        color={avatarColor(a.user?.id || a.id)}
                        src={a.user?.image || undefined}
                        alt={a.user?.name}
                        title={a.user?.name}
                        initials={getInitials(a.user?.name || '')}
                      />
                    ))}
                  </span>
                </td>
                <td className="text-end! whitespace-nowrap tabular-nums">
                  {task.estimatedHours ? formatHours(task.estimatedHours) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {tasks.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-16">
            <p className="text-body-regular text-text-tertiary">No hay tareas</p>
            <Button size="small" leadingIcon={RiAddLine} onClick={onCreate}>Crear primera tarea</Button>
          </div>
        )}
      </div>
    </div>
  );
}
