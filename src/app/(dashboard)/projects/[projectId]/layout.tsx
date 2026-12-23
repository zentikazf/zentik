'use client';

import { useEffect, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Settings,
  ChevronsUpDown,
  Check,
  Search,
  Lock,
  Archive,
  RotateCcw,
} from 'lucide-react';
import {
  RiArtboardLine,
  RiBarChartBoxLine,
  RiBriefcaseLine,
  RiCalculatorLine,
  RiCalendarLine,
  RiCheckDoubleLine,
  RiFileTextLine,
  RiFolderOpenLine,
  RiMoreLine,
  RiSettings3Line,
} from '@remixicon/react';
import { cn, getInitials } from '@/lib/utils';
import { cx } from '@/utils/cx';
import { Avatar } from '@/components/base/avatar/avatar';
import { Chip, type ChipColor } from '@/components/base/badges/chip';
import { Counter } from '@/components/base/badges/counter';
import { Breadcrumb, BreadcrumbItem } from '@/components/base/breadcrumb/breadcrumb';
import { buttonStyles } from '@/components/base/buttons/button';
import { Dropdown, DropdownItem, DropdownPopover, DropdownTrigger } from '@/components/base/dropdown/dropdown';
import { avatarColor } from '@/components/project-board/card-view';
import { PROJECT_HEADER_ACTIONS_ID } from '@/components/project-board/header-slot';
import { Skeleton } from '@/components/ui/skeleton';
import { PhaseBadge } from '@/components/ui/phase-badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { ProjectProvider, useProject } from '@/providers/project-provider';
import { usePermissions } from '@/hooks/use-permissions';
import { useOrg } from '@/providers/org-provider';
import { api } from '@/lib/api-client';

interface TabItem {
  label: string;
  href: string;
  icon: typeof RiArtboardLine;
  permission?: string;
  /** Extra routes that keep this tab selected. */
  also?: string[];
  countKey?: 'tasks' | 'approvals';
}

const tabs: TabItem[] = [
  { label: 'Alcance', href: '/alcance', icon: RiFileTextLine, permission: 'manage:projects' },
  { label: 'Presupuesto', href: '/presupuesto', icon: RiCalculatorLine, permission: 'manage:projects' },
  { label: 'Tareas', href: '/board', icon: RiArtboardLine, permission: 'read:tasks', also: ['/backlog', '/tasks'], countKey: 'tasks' },
  { label: 'Reportes', href: '/reports', icon: RiBarChartBoxLine, permission: 'read:projects' },
  { label: 'Archivos', href: '/files', icon: RiFolderOpenLine },
  { label: 'Aprobaciones', href: '/approvals', icon: RiCheckDoubleLine, permission: 'manage:projects', countKey: 'approvals' },
  { label: 'Calendario', href: '/calendar', icon: RiCalendarLine },
];

const phaseColors: Record<string, ChipColor> = {
  DISCOVERY: 'purple',
  PLANNING: 'cyan',
  DEVELOPMENT: 'blue',
  TESTING: 'yellow',
  DEPLOY: 'lime',
  SUPPORT: 'orange',
  ON_HOLD: 'soft',
  COMPLETED: 'lime',
};

const scopeLabels: Record<string, string> = {
  DRAFT: 'Alcance en borrador',
  PENDING_APPROVAL: 'Alcance pendiente de aprobación',
  APPROVED: 'Alcance aprobado',
  REJECTED: 'Alcance rechazado',
};

const statusLabels: Record<string, string> = {
 DISCOVERY: 'Descubrimiento',
 PLANNING: 'Planificación',
 DEVELOPMENT: 'Desarrollo',
 TESTING: 'Testing',
 DEPLOY: 'Deploy',
 SUPPORT: 'Soporte',
 ON_HOLD: 'En Pausa',
 COMPLETED: 'Completado',
};

function ProjectLayoutInner({ children }: { children: React.ReactNode }) {
 const { projectId } = useParams<{ projectId: string }>();
 const pathname = usePathname();
 const router = useRouter();
 const { project, loading } = useProject();
 const { hasPermission } = usePermissions();
 const { orgId } = useOrg();

 const [allProjects, setAllProjects] = useState<any[]>([]);
 const [selectorOpen, setSelectorOpen] = useState(false);
 const [projectSearch, setProjectSearch] = useState('');
 const [moreOpen, setMoreOpen] = useState(false);

 const filteredProjects = allProjects.filter((p: any) =>
  p.name.toLowerCase().includes(projectSearch.toLowerCase()),
 );

 useEffect(() => {
  if (!orgId) return;
  api.get<any>(`/organizations/${orgId}/projects?limit=100`)
   .then((res) => {
    const raw = res.data;
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
    setAllProjects(list);
   })
   .catch((err) => {
    console.error('Error loading projects for selector:', err);
   });
 }, [orgId]);

 const base = `/projects/${projectId}`;

 const visibleTabs = tabs.filter((tab) => !tab.permission || hasPermission(tab.permission));

 const isTabActive = (tab: TabItem) =>
  [tab.href, ...(tab.also ?? [])].some((href) => pathname === base + href || pathname.startsWith(base + href + '/'));

 if (loading) {
 return (
 <div className="space-y-6">
 <Skeleton className="h-16 rounded-xl"/>
 <Skeleton className="h-12 rounded-xl"/>
 <Skeleton className="h-[500px] rounded-xl"/>
 </div>
 );
 }

 if (!project) {
 return (
 <div className="flex items-center justify-center py-24">
 <p className="text-muted-foreground">Proyecto no encontrado</p>
 </div>
 );
 }

 const isProjectDisabled = project.lifecycleStatus && project.lifecycleStatus !== 'ACTIVE';
 const isOnSettings = pathname.endsWith('/settings');

 // Si el proyecto está deshabilitado/archivado y no estamos en settings, bloquear
 if (isProjectDisabled && !isOnSettings) {
 const isArchived = project.lifecycleStatus === 'ARCHIVED';
 return (
 <div className="space-y-6">
 <div className="flex items-center gap-3">
 <h1 className="text-xl md:text-2xl font-semibold text-foreground">{project.name}</h1>
 <PhaseBadge
 phase={project.status}
 label={statusLabels[project.status] || project.status}
 />
 </div>
 <div className={cn(
 'flex flex-col items-center justify-center rounded-xl border py-16 gap-4',
 isArchived ? 'border-border bg-muted/30' : 'border-warning/30 bg-warning/5',
 )}>
 <div className={cn(
 'flex h-14 w-14 items-center justify-center rounded-full',
 isArchived ? 'bg-muted' : 'bg-warning/10',
 )}>
 {isArchived ? <Archive className="h-7 w-7 text-muted-foreground" /> : <Lock className="h-7 w-7 text-warning" />}
 </div>
 <div className="text-center">
 <p className="text-[15px] font-medium text-foreground">
 Proyecto {isArchived ? 'archivado' : 'deshabilitado'}
 </p>
 <p className="mt-1 text-sm text-muted-foreground">
 {isArchived
 ? 'Este proyecto fue archivado. Los datos se preservan pero no se puede acceder al contenido.'
 : 'Este proyecto fue deshabilitado temporalmente. No se puede acceder al contenido.'}
 </p>
 </div>
 {hasPermission('manage:projects') && (
 <Button
 variant="outline"
 onClick={async () => {
 try {
 await api.patch(`/projects/${projectId}/lifecycle-status`, { status: 'ACTIVE' });
 toast.success('Proyecto reactivado');
 window.location.reload();
 } catch {
 toast.error('Error', 'No se pudo reactivar el proyecto');
 }
 }}
 >
 <RotateCcw className="mr-2 h-4 w-4" /> Reactivar Proyecto
 </Button>
 )}
 <Link href={base + '/settings'}>
 <Button variant="ghost" size="sm">
 <Settings className="mr-2 h-4 w-4" /> Ir a Configuración
 </Button>
 </Link>
 </div>
 </div>
 );
 }

 const clientName = allProjects.find((p: any) => p.id === projectId)?.client?.name;
 const stats = project.stats ?? {};
 const openTasks = (stats.backlog || 0) + (stats.todo || 0) + (stats.inProgress || 0) + (stats.inReview || 0);

 return (
 <div className="space-y-4">
 {/* Banner de proyecto deshabilitado/archivado */}
 {isProjectDisabled && (
 <div className={cn(
 'flex items-center gap-3 rounded-lg border px-4 py-3',
 project.lifecycleStatus === 'ARCHIVED' ? 'border-border bg-muted/50' : 'border-warning/30 bg-warning/5',
 )}>
 {project.lifecycleStatus === 'ARCHIVED' ? <Archive className="h-4 w-4 text-muted-foreground shrink-0" /> : <Lock className="h-4 w-4 text-warning shrink-0" />}
 <span className="text-sm text-muted-foreground">
 Este proyecto está {project.lifecycleStatus === 'ARCHIVED' ? 'archivado' : 'deshabilitado'}. Solo puedes acceder a la configuración.
 </span>
 </div>
 )}
      <header className="flex flex-col gap-2">
        <Breadcrumb aria-label="Ruta">
          <BreadcrumbItem href="/projects" icon={RiBriefcaseLine}>Proyectos</BreadcrumbItem>
          <BreadcrumbItem current>{clientName || project.name}</BreadcrumbItem>
        </Breadcrumb>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-title-2-semibold text-text-primary">
            <Popover open={selectorOpen} onOpenChange={setSelectorOpen}>
              <PopoverTrigger asChild>
                <button
                  className="group flex max-w-full cursor-pointer items-center gap-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  title="Cambiar de proyecto"
                >
                  <span className="truncate">{project.name}</span>
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-text-tertiary opacity-60 transition-opacity group-hover:opacity-100" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-2 font-normal tracking-normal" align="start">
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar proyecto..."
                    className="h-8 pl-8 text-sm"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                  />
                </div>
                <div className="max-h-[260px] overflow-y-auto">
                  {filteredProjects.length === 0 && (
                    <p className="py-4 text-center text-sm text-muted-foreground">Sin resultados</p>
                  )}
                  {filteredProjects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setSelectorOpen(false);
                        setProjectSearch('');
                        if (p.id !== projectId) router.push(`/projects/${p.id}/board`);
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent',
                        p.id === projectId && 'bg-accent',
                      )}
                    >
                      <Check className={cn('h-4 w-4 shrink-0', p.id === projectId ? 'opacity-100' : 'opacity-0')} />
                      <div className="flex flex-col min-w-0">
                        <span className="truncate">{p.name}</span>
                        <span className="text-[10px] text-muted-foreground">{p.slug}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </h1>
          <Chip variant="caption" color={phaseColors[project.status] ?? 'soft'}>
            {statusLabels[project.status] || project.status}
          </Chip>
          {project.alcanceStatus && (
            <span className="text-caption-1-regular text-text-secondary">{scopeLabels[project.alcanceStatus]}</span>
          )}
          <span className="flex-1" />

          {project._count?.members > 0 && (
            <Link
              href={base + '/settings'}
              className="hidden gap-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring sm:flex"
              aria-label={`Equipo del proyecto: ${project._count.members} personas`}
            >
              {(project.members || []).slice(0, 3).map((m: any) => (
                <Avatar
                  key={m.id}
                  size="sm"
                  color={avatarColor(m.user?.id || m.id)}
                  src={m.user?.image || undefined}
                  alt={m.user?.name}
                  title={m.user?.name}
                  initials={getInitials(m.user?.name || '')}
                />
              ))}
              {project._count.members > 3 && <Avatar size="sm" initials={`+${project._count.members - 3}`} />}
            </Link>
          )}

          {hasPermission('manage:projects') && (
            <Dropdown isOpen={moreOpen} onOpenChange={setMoreOpen}>
              <DropdownTrigger
                aria-label="Más acciones del proyecto"
                className={cx(buttonStyles.base, buttonStyles.variant.ghost, 'size-8 shrink-0 rounded-lg')}
              >
                <RiMoreLine className={buttonStyles.icon.small} aria-hidden />
              </DropdownTrigger>
              <DropdownPopover aria-label="Acciones del proyecto" placement="bottom end" variant="compact" className="w-60">
                <DropdownItem onSelect={() => { setMoreOpen(false); router.push(base + '/settings'); }}>
                  <RiSettings3Line className="size-4" aria-hidden />
                  <span className="text-body-medium">Configuración del proyecto</span>
                </DropdownItem>
              </DropdownPopover>
            </Dropdown>
          )}
          {/* The active view renders its own actions here (e.g. "Nueva tarea"). */}
          <div id={PROJECT_HEADER_ACTIONS_ID} className="contents" />
        </div>
      </header>

      <nav aria-label="Módulos del proyecto" className="flex items-center gap-1 overflow-x-auto border-b border-separator-border [scrollbar-width:none]">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = isTabActive(tab);
          const count = tab.countKey === 'tasks' ? openTasks : tab.countKey === 'approvals' ? project.pendingApprovalsCount || 0 : 0;
          return (
            <Link
              key={tab.href}
              href={base + tab.href}
              aria-current={active ? 'page' : undefined}
              className="relative inline-flex shrink-0 items-center gap-2.5 px-2.5 py-2 whitespace-nowrap outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset"
            >
              <span className={cx('inline-flex items-center gap-1.5', active ? 'text-body-medium text-accent-600' : 'text-body-regular text-text-primary')}>
                <Icon className="size-4 shrink-0" aria-hidden />
                {tab.label}
              </span>
              {count > 0 && (
                <Counter className={active ? 'bg-tab-count-selected-background text-accent-600' : 'opacity-60'}>{count}</Counter>
              )}
              {active && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-accent-600" />}
            </Link>
          );
        })}
      </nav>

 {/* Page Content */}
 {children}
 </div>
 );
}

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
 const { projectId } = useParams<{ projectId: string }>();

 return (
 <ProjectProvider projectId={projectId}>
 <ProjectLayoutInner>{children}</ProjectLayoutInner>
 </ProjectProvider>
 );
}
