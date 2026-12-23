'use client';

import Link from 'next/link';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  RiCalendarEventLine,
  RiCheckDoubleLine,
  RiEyeLine,
  RiListCheck3,
  RiTimeLine,
  RiUserUnfollowLine,
} from '@remixicon/react';
import { Avatar } from '@/components/base/avatar/avatar';
import { Chip } from '@/components/base/badges/chip';
import { StatusDot } from '@/components/base/badges/status-dot';
import {
  approvalText,
  avatarColor,
  dueText,
  dueTone,
  priorityChip,
  ticketCode,
} from '@/components/project-board/card-view';
import { businessDayKey } from '@/lib/business-time';
import { formatHours, getInitials } from '@/lib/utils';
import { cx } from '@/utils/cx';

interface KanbanCardProps {
  task: {
    id: string;
    title: string;
    priority: string;
    status?: string;
    type?: string;
    clientVisible?: boolean;
    dueDate?: string | null;
    estimatedHours?: number | null;
    reviewAttempts?: number;
    assignments?: { user: { id: string; name: string; image?: string | null } }[];
    taskLabels?: { label: { id: string; name: string; color: string } }[];
    _count?: { subTasks?: number };
    subTasks?: { status: string }[];
    role?: { id: string; name: string } | null;
    ticket?: { id: string; ticketNumber: string | null; status?: string } | null;
  };
  currentUserId?: string;
  currentUserRoleId?: string;
  onClick?: () => void;
  overlay?: boolean;
}

export function KanbanCard({ task, currentUserId, currentUserRoleId, onClick, overlay }: KanbanCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const priority = priorityChip(task.priority);
  const assignees = task.assignments || [];
  const totalSubtasks = task._count?.subTasks || task.subTasks?.length || 0;
  const completedSubtasks = task.subTasks?.filter((s) => s.status === 'DONE').length || 0;
  const labels = task.taskLabels || [];
  const isAssignedToMe = currentUserId ? assignees.some((a) => a.user.id === currentUserId) : false;
  const isCrossRole = isAssignedToMe && task.role && currentUserRoleId && task.role.id !== currentUserRoleId;
  const code = ticketCode(task.ticket);
  const due = dueText(task.dueDate, task.status, businessDayKey());
  const tone = dueTone(due);
  const approval = approvalText(task.status, task.reviewAttempts);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => { if (!isDragging && onClick) onClick(); }}
      className={cx(
        'flex cursor-grab flex-col gap-2.5 rounded-2lg bg-background-primary-default p-3 shadow-card active:cursor-grabbing',
        'outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring hover:shadow-md',
        isDragging && 'opacity-50',
        overlay && 'rotate-1 shadow-lg',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Chip variant="caption" color={priority.color}>{priority.label}</Chip>
        {task.type === 'SUPPORT' && <Chip variant="caption" color="soft">Soporte</Chip>}
        {labels.map((tl) => (
          <Chip key={tl.label.id} variant="caption" color="soft" className="max-w-full truncate">
            {tl.label.name}
          </Chip>
        ))}
        {isCrossRole && <Chip variant="caption" color="yellow">Cross-rol</Chip>}
        <span className="flex-1" />
        {task.ticket && (
          <Link
            href={`/tickets?ticket=${task.ticket.id}&panel=open`}
            onClick={(e) => e.stopPropagation()}
            className="rounded-sm font-mono text-caption-2-medium text-text-tertiary outline-none hover:text-text-primary hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            title="Ver ticket de soporte"
          >
            {code}
          </Link>
        )}
      </div>

      <p className="line-clamp-3 text-body-medium break-words text-text-primary">{task.title}</p>

      {approval && (
        <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-status-purple-text">
          <RiCheckDoubleLine className="size-3.5 shrink-0" aria-hidden />
          {approval}
        </span>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption-1-medium whitespace-nowrap text-text-secondary">
        {assignees.length === 0 ? (
          <span className="inline-flex items-center gap-1 text-text-tertiary">
            <RiUserUnfollowLine className="size-3.5" aria-hidden />
            Sin asignar
          </span>
        ) : (
          <span className="flex items-center gap-1">
            {assignees.slice(0, 3).map((a) => (
              <Avatar
                key={a.user.id}
                size="xs"
                color={avatarColor(a.user.id)}
                src={a.user.image || undefined}
                alt={a.user.name}
                initials={getInitials(a.user.name)}
                title={a.user.id === currentUserId ? `${a.user.name} (tú)` : a.user.name}
                className={cx(a.user.id === currentUserId && 'ring-2 ring-accent-500')}
              />
            ))}
            {assignees.length > 3 && (
              <Avatar size="xs" initials={`+${assignees.length - 3}`} />
            )}
          </span>
        )}
        <span className="flex-1" />
        {task.clientVisible && (
          <span title="Visible para el cliente" className="inline-flex">
            <RiEyeLine className="size-3.5 text-text-tertiary" aria-label="Visible para el cliente" />
          </span>
        )}
        {due && (
          <span
            className={cx(
              'inline-flex items-center gap-1',
              tone === 'overdue' && 'text-status-rose-text',
              tone === 'soon' && 'text-status-orange-text',
            )}
          >
            <RiCalendarEventLine className="size-3.5" aria-hidden />
            <span className="tabular-nums">{due}</span>
          </span>
        )}
        {totalSubtasks > 0 && (
          <span className="inline-flex items-center gap-1" title="Subtareas">
            <RiListCheck3 className="size-3.5" aria-hidden />
            <span className="tabular-nums">{completedSubtasks}/{totalSubtasks}</span>
          </span>
        )}
        {!!task.estimatedHours && (
          <span className="inline-flex items-center gap-1" title="Horas estimadas">
            <RiTimeLine className="size-3.5" aria-hidden />
            <span className="tabular-nums">{formatHours(task.estimatedHours)}</span>
          </span>
        )}
      </div>

      {task.ticket?.status === 'WAITING_CLIENT' && (
        <span className="inline-flex items-center gap-2 text-caption-1-medium text-status-yellow-text">
          <StatusDot color="yellow" />
          Esperando al cliente · SLA en pausa
        </span>
      )}
    </div>
  );
}
