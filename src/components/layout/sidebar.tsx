'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
 LayoutDashboard,
 Users,
 FolderKanban,
 ClipboardCheck,
 TicketCheck,
 Settings,
 ChevronLeft,
 Sun,
 Moon,
 Menu,
 X,
 LogOut,
 Bell,
 Receipt,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn, getInitials } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { usePermissions } from '@/hooks/use-permissions';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useNotificationStore } from '@/stores/use-notification-store';
import { useBadgeStore } from '@/stores/use-badge-store';
import { useTicketsSocket } from '@/hooks/use-tickets-socket';
import { useOrg } from '@/providers/org-provider';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { NotificationPanel } from '@/components/notifications/notification-panel';

interface NavItem {
 name: string;
 href: string;
 icon: typeof LayoutDashboard;
 permission?: string;
}

const navItems: NavItem[] = [
 { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
 { name: 'Clientes', href: '/clients', icon: Users, permission: 'manage:members' },
 { name: 'Facturación v2', href: '/clients/facturacionv2', icon: Receipt, permission: 'manage:billing' },
 { name: 'Proyectos', href: '/projects', icon: FolderKanban, permission: 'read:projects' },
 { name: 'Aprobaciones', href: '/approvals', icon: ClipboardCheck, permission: 'manage:projects' },
 { name: 'Soporte', href: '/tickets', icon: TicketCheck, permission: 'read:projects' },
 { name: 'Configuracion', href: '/settings', icon: Settings, permission: 'manage:members' },
];

interface SidebarProps {
 isOpen?: boolean;
 onClose?: () => void;
 onToggle?: () => void;
}

export function Sidebar({ isOpen, onClose, onToggle }: SidebarProps) {
 const [collapsed, setCollapsed] = useState(false);
 const [notifOpen, setNotifOpen] = useState(false);
 const pathname = usePathname();
 const { user, logout } = useAuth();
 const { hasPermission, roleName } = usePermissions();
 const { theme, setTheme } = useTheme();
 const { unreadCount } = useNotificationStore();
 const { orgId } = useOrg();

 // Badges en vivo (#20). El conteo vive en `useBadgeStore` (no en useState local,
 // que quedaba stale toda la sesion porque el sidebar nunca desmonta). El badge se
 // deriva SIEMPRE del refetch contra el endpoint count(), nunca del length de una
 // lista. Capa 1: accion propia (las paginas llaman refetch). Capa 2: WS de otros
 // (suscripcion abajo). Capa 3: poll 60s + foco (efecto abajo).
 const pendingProjectsCount = useBadgeStore((s) => s.projectsPendingCount);
 const pendingApprovalsCount = useBadgeStore((s) => s.approvalsCount);
 const openTicketsCount = useBadgeStore((s) => s.ticketsCount);

 // Gates de permiso: el item "Aprobaciones" se muestra con `manage:projects`;
 // "Soporte"/"Proyectos" con `read:projects`. Refetchear approvals sin el permiso
 // dispararia un 403 → lo gateamos en cada caller (montaje, WS y poll).
 const canRead = hasPermission('read:projects');
 const canApprovals = hasPermission('manage:projects');

 // Capa 1+3 (montaje / cambio de org): refetch inicial de los kinds permitidos.
 useEffect(() => {
 if (!orgId || !canRead) return;
 useBadgeStore.getState().refetchAll(orgId, { includeApprovals: canApprovals });
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [orgId, canRead, canApprovals]);

 // Capa 2 (accion ajena): reusa el socket /tickets compartido (re-join en connect,
 // ref-count de leave-org, manejo #18/#19) — NO hand-roll. Soporte converge via los
 // ticket:* que YA emite el gateway; Aprobaciones via la senal nueva approvals:updated
 // (gateada por permiso para no refetchear un endpoint 403). Todos los ticket:* mapean
 // al MISMO refetch('tickets') → el doble-emit del cierre colapsa via el debounce.
 useTicketsSocket(canRead ? orgId : null, {
 'ticket:created': () => useBadgeStore.getState().refetch('tickets', orgId),
 'ticket:updated': () => useBadgeStore.getState().refetch('tickets', orgId),
 'ticket:closed': () => useBadgeStore.getState().refetch('tickets', orgId),
 'approvals:updated': () => {
 if (canApprovals) useBadgeStore.getState().refetch('approvals', orgId);
 },
 });

 // Capa 3 (reconciliacion): poll 60s + visibilitychange, con el guard de pestaña
 // oculta (espejo de portal-sidebar.tsx) para no pollear en background. Red de
 // respaldo si el WS esta caido o el cliente quedo fuera de la room.
 useEffect(() => {
 if (!orgId || !canRead) return;
 const refetchAll = () => {
 if (document.visibilityState === 'hidden') return;
 useBadgeStore.getState().refetchAll(orgId, { includeApprovals: canApprovals });
 };
 const interval = setInterval(refetchAll, 60000);
 const handleVisibility = () => {
 if (document.visibilityState === 'visible') refetchAll();
 };
 document.addEventListener('visibilitychange', handleVisibility);
 return () => {
 clearInterval(interval);
 document.removeEventListener('visibilitychange', handleVisibility);
 };
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [orgId, canRead, canApprovals]);

 const isActive = (href: string) => {
 if (href === '/clients' && pathname.startsWith('/clients/facturacionv2')) return false;
 if (href === '/dashboard') return pathname === '/' || pathname === '/dashboard';
 return pathname.startsWith(href);
 };

 const visibleItems = navItems.filter(
 (item) => !item.permission || hasPermission(item.permission),
 );

 const renderNavItem = (item: NavItem) => {
 const active = isActive(item.href);
 const Icon = item.icon;
 const badge = item.href === '/projects' && pendingProjectsCount > 0
 ? pendingProjectsCount
 : item.href === '/approvals' && pendingApprovalsCount > 0
 ? pendingApprovalsCount
 : item.href === '/tickets' && openTicketsCount > 0
 ? openTicketsCount
 : 0;

 return (
 <Link
 key={item.name}
 href={item.href}
 onClick={onClose}
 className={cn(
 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
 active
 ? 'bg-sidebar-accent text-sidebar-accent-foreground'
 : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
 collapsed && 'justify-center px-2',
 )}
 title={collapsed ? item.name : undefined}
 >
 <div className="relative shrink-0">
 <Icon className="h-5 w-5"/>
 {badge > 0 && collapsed && (
 <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-0.5 text-[10px] font-bold text-warning-foreground">
 {badge > 9 ? '9+' : badge}
 </span>
 )}
 </div>
 {!collapsed && (
 <span className="flex-1 animate-fade-in flex items-center justify-between">
 {item.name}
 {badge > 0 && (
 <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-warning px-1 text-[10px] font-bold text-warning-foreground">
 {badge}
 </span>
 )}
 </span>
 )}
 </Link>
 );
 };

 // Desktop sidebar content
 const desktopSidebar = (
 <aside
 className={cn(
 'hidden md:flex flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300',
 collapsed ? 'w-[68px]' : 'w-[220px]',
 )}
 >
 {/* Logo */}
 <div className="flex h-14 items-center border-b border-sidebar-border px-4">
 {/* Logo e isotipo oficiales de ONNIX en negro; en modo oscuro se invierten. Colapsado no entra el logo ancho. */}
 {collapsed ? (
 <img src="/brand/onnix-isotipo.png" alt="Onnix" width={96} height={96} className="h-8 w-8 shrink-0 dark:invert" />
 ) : (
 <img src="/brand/onnix-logo.png" alt="Onnix" width={362} height={96} className="h-8 w-auto shrink-0 dark:invert" />
 )}
 </div>

 {/* Navigation */}
 <nav className="flex-1 space-y-1 p-3">
 {visibleItems.map(renderNavItem)}
 </nav>

 {/* Footer */}
 <div className="border-t border-sidebar-border p-3 space-y-1">
 {/* User profile */}
 {user && (
 <Link
 href="/profile"
 className={cn(
 'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent/50',
 collapsed && 'justify-center px-2',
 )}
 >
 <Avatar className="h-7 w-7 shrink-0">
 <AvatarImage src={user.image || undefined} />
 <AvatarFallback className="bg-muted text-xs font-medium">
 {getInitials(user.name || '')}
 </AvatarFallback>
 </Avatar>
 {!collapsed && (
 <div className="min-w-0 flex-1 animate-fade-in">
 <p className="truncate text-sm font-medium text-sidebar-foreground">{user.name}</p>
 <p className="truncate text-xs text-sidebar-foreground/50">{roleName || user.email}</p>
 </div>
 )}
 </Link>
 )}

 {/* Notifications */}
 <Popover open={notifOpen} onOpenChange={setNotifOpen}>
 <PopoverTrigger asChild>
 <button
 className={cn(
 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
 collapsed && 'justify-center px-2',
 )}
 >
 <div className="relative shrink-0">
 <Bell className="h-5 w-5"/>
 {unreadCount > 0 && (
 <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-0.5 text-[10px] font-bold text-destructive-foreground">
 {unreadCount > 9 ? '9+' : unreadCount}
 </span>
 )}
 </div>
 {!collapsed && <span className="animate-fade-in">Notificaciones</span>}
 </button>
 </PopoverTrigger>
 <PopoverContent side="right"align="end"className="w-80 md:w-96 p-0">
 <NotificationPanel open={notifOpen} />
 </PopoverContent>
 </Popover>

 {/* Dark mode toggle */}
 <button
 onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
 className={cn(
 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
 collapsed && 'justify-center px-2',
 )}
 >
 {theme === 'dark' ? <Sun className="h-5 w-5 shrink-0"/> : <Moon className="h-5 w-5 shrink-0"/>}
 {!collapsed && (
 <span className="animate-fade-in">
 {theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
 </span>
 )}
 </button>

 {/* Collapse toggle */}
 <button
 onClick={() => setCollapsed(!collapsed)}
 className={cn(
 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
 collapsed && 'justify-center px-2',
 )}
 >
 <ChevronLeft
 className={cn(
 'h-5 w-5 shrink-0 transition-transform duration-300',
 collapsed && 'rotate-180',
 )}
 />
 {!collapsed && <span className="animate-fade-in">Colapsar</span>}
 </button>

 {/* Logout */}
 <button
 onClick={logout}
 className={cn(
 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-destructive/10 hover:text-destructive',
 collapsed && 'justify-center px-2',
 )}
 >
 <LogOut className="h-5 w-5 shrink-0"/>
 {!collapsed && <span className="animate-fade-in">Cerrar sesion</span>}
 </button>
 </div>
 </aside>
 );

 // Mobile top bar + drawer
 const mobileSidebar = (
 <>
 {/* Fixed top bar */}
 <div className="md:hidden fixed top-0 left-0 right-0 z-40 flex h-14 items-center justify-between border-b border-sidebar-border bg-sidebar px-4">
 <div className="flex items-center gap-2">
 <button
 onClick={onToggle}
 className="flex h-9 w-9 items-center justify-center rounded-lg text-sidebar-foreground hover:bg-sidebar-accent"
 >
 <Menu className="h-5 w-5"/>
 </button>
 <img src="/brand/onnix-logo.png" alt="Onnix" width={362} height={96} className="h-7 w-auto dark:invert" />
 </div>
 </div>

 {/* Overlay */}
 {isOpen && (
 <div
 className="md:hidden fixed inset-0 z-50 bg-foreground/20 backdrop-blur-xs"
 onClick={onClose}
 />
 )}

 {/* Drawer */}
 <div
 className={cn(
 'md:hidden fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-sidebar border-r border-sidebar-border transition-transform duration-300',
 isOpen ? 'translate-x-0' : '-translate-x-full',
 )}
 >
 {/* Drawer header */}
 <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
 <img src="/brand/onnix-logo.png" alt="Onnix" width={362} height={96} className="h-8 w-auto dark:invert" />
 <button
 onClick={onClose}
 className="flex h-8 w-8 items-center justify-center rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent"
 >
 <X className="h-5 w-5"/>
 </button>
 </div>

 {/* Drawer nav */}
 <nav className="flex-1 space-y-1 p-3">
 {visibleItems.map((item) => {
 const active = isActive(item.href);
 const Icon = item.icon;
 // Badge en vivo tambien en el drawer mobile (#20, paridad con desktop).
 const badge = item.href === '/projects' && pendingProjectsCount > 0
 ? pendingProjectsCount
 : item.href === '/approvals' && pendingApprovalsCount > 0
 ? pendingApprovalsCount
 : item.href === '/tickets' && openTicketsCount > 0
 ? openTicketsCount
 : 0;
 return (
 <Link
 key={item.name}
 href={item.href}
 onClick={onClose}
 className={cn(
 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
 active
 ? 'bg-sidebar-accent text-sidebar-accent-foreground'
 : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
 )}
 >
 <Icon className="h-5 w-5"/>
 <span className="flex-1 flex items-center justify-between">
 {item.name}
 {badge > 0 && (
 <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-warning px-1 text-[10px] font-bold text-warning-foreground">
 {badge}
 </span>
 )}
 </span>
 </Link>
 );
 })}
 </nav>

 {/* Drawer footer */}
 <div className="border-t border-sidebar-border p-3 space-y-1">
 {user && (
 <Link
 href="/profile"
 onClick={onClose}
 className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent/50"
 >
 <Avatar className="h-7 w-7">
 <AvatarImage src={user.image || undefined} />
 <AvatarFallback className="bg-muted text-xs font-medium">
 {getInitials(user.name || '')}
 </AvatarFallback>
 </Avatar>
 <div className="min-w-0 flex-1">
 <p className="truncate text-sm font-medium text-sidebar-foreground">{user.name}</p>
 <p className="truncate text-xs text-sidebar-foreground/50">{roleName || user.email}</p>
 </div>
 </Link>
 )}
 <button
 onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
 className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
 >
 {theme === 'dark' ? <Sun className="h-5 w-5"/> : <Moon className="h-5 w-5"/>}
 <span>{theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}</span>
 </button>
 <button
 onClick={logout}
 className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 hover:bg-destructive/10 hover:text-destructive"
 >
 <LogOut className="h-5 w-5"/>
 <span>Cerrar sesion</span>
 </button>
 </div>
 </div>
 </>
 );

 return (
 <>
 {desktopSidebar}
 {mobileSidebar}
 </>
 );
}
