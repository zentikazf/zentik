'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  RiAddLine,
  RiFilter3Line,
  RiLayoutColumnLine,
  RiSettings3Line,
  RiStackLine,
  RiTeamLine,
} from '@remixicon/react';
import { Button } from '@/components/base/buttons/button';
import { DropdownDivider, DropdownGroup } from '@/components/base/dropdown/dropdown';
import { SearchField } from '@/components/base/search-field/search-field';
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/use-auth';
import { toast } from '@/hooks/use-toast';
import { api, ApiError } from '@/lib/api-client';
import { useOrg } from '@/providers/org-provider';
import { useBoardStore } from '@/stores/use-board-store';
import { matchesSearch, priorityChip } from './card-view';
import { PROJECT_HEADER_ACTIONS_ID } from './header-slot';
import { STATUS_LABELS, TaskList } from './task-list';
import { ToolbarMenu, ToolbarOption } from './toolbar-menu';

const KanbanBoard = dynamic(() => import('@/components/kanban/board').then(m => m.KanbanBoard), { ssr: false, loading: () => <Skeleton className="h-[600px] w-full" /> });
const BoardSettingsDialog = dynamic(() => import('@/components/board/board-settings-dialog').then(m => m.BoardSettingsDialog), { ssr: false });
const ColumnDialog = dynamic(() => import('@/components/board/column-dialog').then(m => m.ColumnDialog), { ssr: false });
const CreateTaskDialog = dynamic(() => import('@/components/task/create-task-dialog').then(m => m.CreateTaskDialog), { ssr: false });
const TaskSheet = dynamic(() => import('@/components/task/task-sheet').then(m => m.TaskSheet), { ssr: false });

const PRIORITIES = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];

/** The project's "Tareas" module: toolbar, board and list. */
export function TasksView() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { organization } = useOrg();
  const [boards, setBoards] = useState<any[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [board, setBoard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showOnlyMyTasks, setShowOnlyMyTasks] = useState(false);
  const [search, setSearch] = useState('');

  const [view, setView] = useState<'board' | 'list'>('board');
  const [tasks, setTasks] = useState<any[] | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsBoard, setSettingsBoard] = useState<any>(null);
  const [columnDialogOpen, setColumnDialogOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<any>(null);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [createTaskColumnId, setCreateTaskColumnId] = useState<string | undefined>();
  const [sheetTaskId, setSheetTaskId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const { addTaskToColumn } = useBoardStore();

  useEffect(() => {
    setHeaderSlot(document.getElementById(PROJECT_HEADER_ACTIONS_ID));
  }, []);

  const loadBoards = useCallback(async () => {
    try {
      const res = await api.get(`/projects/${projectId}/boards`);
      const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setBoards(list);
      return list;
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Error al cargar tableros';
      toast.error('Error', message);
      return [];
    }
  }, [projectId]);

  const loadBoard = useCallback(async (boardId: string) => {
    try {
      const res = await api.get(`/projects/${projectId}/boards/${boardId}`);
      setBoard(res.data);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Error al cargar el tablero';
      toast.error('Error', message);
    }
  }, [projectId]);

  const loadTasks = useCallback(async () => {
    try {
      const qp: Record<string, string> = { sort: '-priority', limit: '100' };
      if (statusFilter !== 'ALL') qp.status = statusFilter;
      if (priorityFilter !== 'ALL') qp.priority = priorityFilter;
      const res = await api.get(`/projects/${projectId}/tasks?${new URLSearchParams(qp).toString()}`);
      setTasks(Array.isArray(res.data) ? res.data : res.data?.data || []);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Error al cargar tareas';
      toast.error('Error', message);
      setTasks([]);
    }
  }, [projectId, statusFilter, priorityFilter]);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      const list = await loadBoards();
      if (list.length > 0) {
        setSelectedBoardId(list[0].id);
        await loadBoard(list[0].id);
      }
      setLoading(false);
    };
    init();
  }, [projectId, loadBoards, loadBoard]);

  useEffect(() => {
    if (selectedBoardId) loadBoard(selectedBoardId);
  }, [selectedBoardId, loadBoard]);

  // The list is only fetched while it is on screen.
  useEffect(() => {
    if (view === 'list') loadTasks();
  }, [view, loadTasks]);

  const handleBoardSaved = async () => {
    const list = await loadBoards();
    if (selectedBoardId) {
      const still = list.find((b: any) => b.id === selectedBoardId);
      if (still) {
        await loadBoard(selectedBoardId);
      } else if (list.length > 0) {
        setSelectedBoardId(list[0].id);
      } else {
        setSelectedBoardId(null);
        setBoard(null);
      }
    } else if (list.length > 0) {
      setSelectedBoardId(list[0].id);
    }
  };

  const handleColumnSaved = () => {
    if (selectedBoardId) loadBoard(selectedBoardId);
    setEditingColumn(null);
  };

  const handleEditColumn = (column: any) => {
    setEditingColumn(column);
    setColumnDialogOpen(true);
  };

  const handleAddTask = (columnId?: string) => {
    setCreateTaskColumnId(columnId);
    setCreateTaskOpen(true);
  };

  const handleTaskCreated = (task: any) => {
    setTasks((prev) => (prev ? [task, ...prev] : prev));
    if (createTaskColumnId) addTaskToColumn(createTaskColumnId, task);
    else if (selectedBoardId) loadBoard(selectedBoardId);
  };

  const handleTaskClick = (taskId: string) => {
    setSheetTaskId(taskId);
    setSheetOpen(true);
  };

  const handleTaskUpdated = () => {
    if (selectedBoardId) loadBoard(selectedBoardId);
    if (view === 'list') loadTasks();
  };

  const handleDeleteColumn = async (columnId: string) => {
    if (!board) return;
    try {
      await api.delete(`/boards/${board.id}/columns/${columnId}`);
      toast.success('Columna eliminada');
      await loadBoard(board.id);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Error al eliminar la columna';
      toast.error('Error', message);
    }
  };

  const openBoardSettings = (target: any) => {
    setSettingsBoard(target);
    setSettingsOpen(true);
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-60 rounded-full" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[600px] min-w-64 flex-1 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const noBoards = boards.length === 0 && !board;
  const activeFilters = [statusFilter, priorityFilter].filter((f) => f !== 'ALL').length;

  return (
    <div className="flex flex-col gap-3">
      {headerSlot &&
        createPortal(
          <Button size="small" leadingIcon={RiAddLine} onClick={() => handleAddTask()}>
            Nueva tarea
          </Button>,
          headerSlot,
        )}

      {noBoards && view === 'board' ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-background-secondary-default px-6 py-20 text-center">
          <RiLayoutColumnLine className="size-8 text-foreground-icon-tertiary" aria-hidden />
          <h2 className="text-headline-semibold text-text-primary">Sin Tableros</h2>
          <p className="max-w-md text-body-regular text-text-secondary">
            Crea tu primer tablero para organizar las tareas de este proyecto con columnas tipo Kanban.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="small" leadingIcon={RiAddLine} onClick={() => openBoardSettings(null)}>Crear Primer Tablero</Button>
            <Button size="small" variant="secondary" onClick={() => setView('list')}>Ver lista</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              size="small"
              aria-label="Buscar tareas"
              placeholder="Buscar tareas"
              clearLabel="Limpiar búsqueda"
              value={search}
              onChange={setSearch}
              className="w-full sm:w-60"
            />
            {view === 'board' ? (
              <ToolbarMenu icon={RiTeamLine} label={showOnlyMyTasks ? 'Mis tareas' : 'Por responsable'} menuLabel="Filtrar por responsable">
                {(close) => (
                  <>
                    <ToolbarOption selected={!showOnlyMyTasks} onSelect={() => { setShowOnlyMyTasks(false); close(); }}>Todas las tareas</ToolbarOption>
                    <ToolbarOption selected={showOnlyMyTasks} onSelect={() => { setShowOnlyMyTasks(true); close(); }}>Mis tareas</ToolbarOption>
                  </>
                )}
              </ToolbarMenu>
            ) : (
              <ToolbarMenu icon={RiFilter3Line} label={activeFilters ? `Filtros (${activeFilters})` : 'Filtros'} caret={false} menuLabel="Filtros">
                {() => (
                  <>
                    <DropdownGroup label="Estado">
                      {[['ALL', 'Todos los estados'], ...Object.entries(STATUS_LABELS)].map(([value, label]) => (
                        <ToolbarOption key={value} selected={statusFilter === value} onSelect={() => setStatusFilter(value)}>{label}</ToolbarOption>
                      ))}
                    </DropdownGroup>
                    <DropdownDivider />
                    <DropdownGroup label="Prioridad">
                      {['ALL', ...PRIORITIES].map((value) => (
                        <ToolbarOption key={value} selected={priorityFilter === value} onSelect={() => setPriorityFilter(value)}>
                          {value === 'ALL' ? 'Todas' : priorityChip(value).label}
                        </ToolbarOption>
                      ))}
                    </DropdownGroup>
                  </>
                )}
              </ToolbarMenu>
            )}

            {/* Board selector and view toggle wrap together, pushed to the end. */}
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              {view === 'board' && board && (
                <ToolbarMenu icon={RiStackLine} label={board.name} menuLabel="Tableros">
                  {(close) => (
                    <>
                      {boards.map((b) => (
                        <ToolbarOption key={b.id} selected={b.id === selectedBoardId} onSelect={() => { setSelectedBoardId(b.id); close(); }}>{b.name}</ToolbarOption>
                      ))}
                      <DropdownDivider />
                      <ToolbarOption onSelect={() => { close(); openBoardSettings(null); }}>
                        <span className="flex items-center gap-2"><RiAddLine className="size-4" aria-hidden />Nuevo tablero</span>
                      </ToolbarOption>
                      <ToolbarOption onSelect={() => { close(); openBoardSettings(board); }}>
                        <span className="flex items-center gap-2"><RiSettings3Line className="size-4" aria-hidden />Configuración del tablero</span>
                      </ToolbarOption>
                    </>
                  )}
                </ToolbarMenu>
              )}
              <SegmentedControl
                aria-label="Vista"
                selectedKeys={[view]}
                onSelectionChange={(keys) => setView([...keys][0] as 'board' | 'list')}
                className="shrink-0"
              >
                <SegmentedControlItem id="board">Tablero</SegmentedControlItem>
                <SegmentedControlItem id="list">Lista</SegmentedControlItem>
              </SegmentedControl>
            </div>
          </div>

          {view === 'board' && board && (
            <KanbanBoard
              boardId={board.id}
              columns={board.columns || []}
              currentUserId={user?.id}
              currentUserRoleId={organization?.roleId}
              showOnlyMyTasks={showOnlyMyTasks}
              search={search}
              onEditColumn={handleEditColumn}
              onDeleteColumn={handleDeleteColumn}
              onAddTask={handleAddTask}
              onTaskClick={handleTaskClick}
            />
          )}

          {view === 'list' &&
            (tasks === null ? (
              <Skeleton className="h-96 w-full rounded-2xl" />
            ) : (
              <TaskList
                tasks={tasks.filter((t) => matchesSearch(t, search))}
                onOpen={(taskId) => router.push(`/projects/${projectId}/tasks/${taskId}`)}
                onCreate={() => handleAddTask()}
              />
            ))}
        </>
      )}

      <BoardSettingsDialog
        projectId={projectId}
        board={settingsBoard}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSaved={handleBoardSaved}
      />
      {board && (
        <ColumnDialog
          boardId={board.id}
          column={editingColumn}
          position={(board.columns || []).length}
          open={columnDialogOpen}
          onOpenChange={setColumnDialogOpen}
          onSaved={handleColumnSaved}
        />
      )}
      <CreateTaskDialog
        projectId={projectId}
        open={createTaskOpen}
        onOpenChange={setCreateTaskOpen}
        onCreated={handleTaskCreated}
        defaultBoardColumnId={createTaskColumnId}
      />
      <TaskSheet
        taskId={sheetTaskId}
        projectId={projectId}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onTaskUpdated={handleTaskUpdated}
      />
    </div>
  );
}
