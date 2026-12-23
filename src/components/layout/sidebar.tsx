'use client';

// Sidebar built from the original BoardUI dashboard sidebar (https://www.boardui.com, MIT):
// the floating panel, its rows, quick search, collapse control and the bottom card, with the
// owner's change of 2026-12-23: the ONNIX logotype on top and the user's profile at the bottom.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
 RiBillLine,
 RiBriefcase4Line,
 RiBuilding2Line,
 RiCheckDoubleLine,
 RiCloseLine,
 RiCustomerService2Line,
 RiDashboard3Line,
 RiLogoutBoxRLine,
 RiMenuLine,
 RiMoonLine,
 RiNotification3Line,
 RiSearchLine,
 RiSettings4Line,
 RiSideBarFill,
 RiSunLine,
 type RemixiconComponentType,
 RiUserLine,
} from '@remixicon/react';
import {
 Button as AriaButton,
 Dialog as AriaDialog,
 DialogTrigger as AriaDialogTrigger,
 Popover as AriaPopover,
} from 'react-aria-components';
import { useTheme } from 'next-themes';
import { getInitials } from '@/lib/utils';
import { cx } from '@/utils/cx';
import { useAuth } from '@/hooks/use-auth';
import { usePermissions } from '@/hooks/use-permissions';
import { useNotificationStore } from '@/stores/use-notification-store';
import { useBadgeStore } from '@/stores/use-badge-store';
import { useTicketsSocket } from '@/hooks/use-tickets-socket';
import { useOrg } from '@/providers/org-provider';
import { flexGapUnsupported } from '@/lib/tv-compat';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { NotificationPanel } from '@/components/notifications/notification-panel';
import { Avatar } from '@/components/base/avatar/avatar';
import { Counter } from '@/components/base/badges/counter';
import { CloseButton } from '@/components/base/buttons/close-button';
import { Kbd } from '@/components/base/kbd/kbd';
import { ChevronDownSmall } from '@/components/foundations/icons/chevrons';

type IconComponent = RemixiconComponentType;

interface NavItem {
 name: string;
 href: string;
 icon: IconComponent;
 permission?: string;
}

const navItems: NavItem[] = [
 { name: 'Dashboard', href: '/dashboard', icon: RiDashboard3Line },
 { name: 'Clientes', href: '/clients', icon: RiBuilding2Line, permission: 'manage:members' },
 { name: 'Facturación', href: '/clients/facturacionv2', icon: RiBillLine, permission: 'manage:billing' },
 { name: 'Proyectos', href: '/projects', icon: RiBriefcase4Line, permission: 'read:projects' },
 { name: 'Aprobaciones', href: '/approvals', icon: RiCheckDoubleLine, permission: 'manage:projects' },
 { name: 'Soporte', href: '/tickets', icon: RiCustomerService2Line, permission: 'read:projects' },
];

const settingsItem: NavItem = { name: 'Configuración', href: '/settings', icon: RiSettings4Line, permission: 'manage:members' };

interface SidebarProps {
 isOpen?: boolean;
 onClose?: () => void;
 onToggle?: () => void;
}

/** Label/badge slot: blurs, fades and shrinks away while the rail collapses (BoardUI). */
function Collapsible({ collapsed, children, className }: { collapsed: boolean; children: ReactNode; className?: string }) {
 return (
 <span
 className={cx(
 'flex min-w-0 items-center overflow-hidden transition-[max-width,opacity,filter] duration-300 ease-in-out',
 collapsed ? 'max-w-0 opacity-0 blur-[3px]' : 'max-w-full opacity-100 blur-0',
 className,
 )}
 >
 {children}
 </span>
 );
}

const rowClass = (collapsed: boolean, selected: boolean) =>
 cx(
 'flex items-center justify-between overflow-hidden rounded-2lg p-2 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring',
 'transition-[width,background-color] duration-300 ease-in-out',
 collapsed ? 'w-9' : 'w-full',
 selected ? 'bg-linear-to-b from-accent-500 to-accent-600 shadow-nav-selected' : 'hover:bg-background-secondary-hover',
 );

/** Counter text for the collapsed rail, where it sits over the icon. */
const railCount = (n: number) => (n > 9 ? '9+' : n > 0 ? String(n) : undefined);

function RowBody({ icon: Icon, label, badge, rail, selected, collapsed }: { icon: IconComponent; label: string; badge?: ReactNode; rail?: string; selected: boolean; collapsed: boolean }) {
 return (
 <>
 <span className="flex min-w-0 items-center gap-2">
 <span className="relative flex shrink-0">
 <Icon className={cx('size-5 shrink-0', selected ? 'text-white' : 'text-foreground-icon-secondary')} aria-hidden />
 {/* The rail hides the row's counter, so a small one sits on the icon; the hidden one still names the row. */}
 {collapsed && rail ? (
 <Counter color="primary" aria-hidden className="pointer-events-none absolute -end-1.5 -top-1.5 ring-2 ring-background-secondary-default">
 {rail}
 </Counter>
 ) : null}
 </span>
 <Collapsible collapsed={collapsed}>
 <span className={cx('text-body-medium whitespace-nowrap', selected ? 'text-white' : 'text-text-secondary')}>{label}</span>
 </Collapsible>
 </span>
 {badge ? <Collapsible collapsed={collapsed}>{badge}</Collapsible> : null}
 </>
 );
}

/** The collapse control's glyph, embossed like BoardUI's. */
function CollapseGlyph({ className }: { className?: string }) {
 return (
 <>
 <svg aria-hidden width="0" height="0" className="absolute">
 <filter id="zk-sidebar-emboss" colorInterpolationFilters="sRGB">
 <feOffset in="SourceAlpha" dy="1" result="lowered" />
 <feFlood style={{ floodColor: 'var(--color-border-button-white)' }} result="light" />
 <feComposite in="light" in2="lowered" operator="in" result="highlight" />
 <feComposite in="SourceAlpha" in2="lowered" operator="out" result="rim" />
 <feFlood floodColor="#000" floodOpacity="0.08" result="dark" />
 <feComposite in="dark" in2="rim" operator="in" result="shade" />
 <feMerge>
 <feMergeNode in="highlight" />
 <feMergeNode in="SourceGraphic" />
 <feMergeNode in="shade" />
 </feMerge>
 </filter>
 </svg>
 <RiSideBarFill className={className} style={{ filter: 'url(#zk-sidebar-emboss)' }} aria-hidden />
 </>
 );
}

/** One row of the profile menu (BoardUI team menu row). */
const menuRowClass =
 'flex w-full cursor-pointer items-center gap-2 rounded-2lg px-2 py-1.5 text-start outline-none transition-colors hover:bg-background-primary-hover focus-visible:bg-background-primary-hover';

export function Sidebar({ isOpen, onClose, onToggle }: SidebarProps) {
 const pathname = usePathname();
 const { hasPermission } = usePermissions();
 const { orgId } = useOrg();
 // The LG TV (Chromium < 84) ignores flex `gap`; `.no-flex-gap` makes globals.css space the rows with margins.
 const [noFlexGap, setNoFlexGap] = useState(false);
 useEffect(() => setNoFlexGap(flexGapUnsupported()), []);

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

 const badgeFor = (href: string) =>
 href === '/projects' ? pendingProjectsCount : href === '/approvals' ? pendingApprovalsCount : href === '/tickets' ? openTicketsCount : 0;

 const visibleItems = navItems.filter((item) => !item.permission || hasPermission(item.permission));
 const showSettings = hasPermission(settingsItem.permission!);
 const shared = { isActive, badgeFor, visibleItems, showSettings };

 return (
 <>
 {/* Desktop: the floating panel, 12px from the window's edges. */}
 <div className={cx('hidden shrink-0 p-3 pe-0 md:flex', noFlexGap && 'no-flex-gap')}>
 <SidebarPanel {...shared} />
 </div>

 {/* Mobile: fixed top bar + drawer with the same panel. */}
 <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-2 border-b border-border-button-default bg-background-secondary-default px-4 md:hidden">
 <button
 type="button"
 aria-label="Abrir menú"
 onClick={onToggle}
 className="flex size-9 cursor-pointer items-center justify-center rounded-full text-foreground-icon-secondary hover:bg-background-secondary-hover"
 >
 <RiMenuLine className="size-5" aria-hidden />
 </button>
 <img src="/brand/onnix-logo.png" alt="Onnix" width={362} height={96} className="h-7 w-auto dark:invert" />
 </div>
 {isOpen && <div className="fixed inset-0 z-50 bg-foreground/20 backdrop-blur-xs md:hidden" onClick={onClose} />}
 <div
 className={cx(
 'fixed inset-y-0 start-0 z-50 flex p-3 transition-transform duration-300 md:hidden',
 isOpen ? 'translate-x-0' : '-translate-x-full',
 noFlexGap && 'no-flex-gap',
 )}
 >
 <SidebarPanel {...shared} mobile onClose={onClose} />
 </div>
 </>
 );
}

interface PanelProps {
 isActive: (href: string) => boolean;
 badgeFor: (href: string) => number;
 visibleItems: NavItem[];
 showSettings: boolean;
 /** Inside the mobile drawer: always expanded, a close button instead of the collapse control. */
 mobile?: boolean;
 onClose?: () => void;
}

function SidebarPanel({ isActive, badgeFor, visibleItems, showSettings, mobile = false, onClose }: PanelProps) {
 const [collapsedState, setCollapsed] = useState(false);
 const collapsed = mobile ? false : collapsedState;
 const [notifOpen, setNotifOpen] = useState(false);
 const { unreadCount } = useNotificationStore();

 // Quick search (BoardUI): filters the rows by label.
 const [searchActive, setSearchActive] = useState(false);
 const [query, setQuery] = useState('');
 const searchInputRef = useRef<HTMLInputElement>(null);
 const searchTriggerRef = useRef<HTMLButtonElement>(null);
 const matches = (label: string) => label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

 const activateSearch = useCallback(() => {
 setCollapsed(false);
 setSearchActive(true);
 }, []);
 const deactivateSearch = useCallback((restoreFocus: boolean) => {
 setQuery('');
 setSearchActive(false);
 if (restoreFocus) window.requestAnimationFrame(() => searchTriggerRef.current?.focus());
 }, []);

 useEffect(() => {
 if (!searchActive) return;
 const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus());
 return () => window.cancelAnimationFrame(frame);
 }, [searchActive]);

 useEffect(() => {
 // The desktop panel owns the shortcut; the drawer's copy would answer it twice.
 if (mobile) return;
 const onShortcut = (event: KeyboardEvent) => {
 if (event.key.toLocaleLowerCase() === 'l' && (event.metaKey || event.ctrlKey) && window.matchMedia('(min-width: 768px)').matches) {
 event.preventDefault();
 activateSearch();
 }
 };
 window.addEventListener('keydown', onShortcut);
 return () => window.removeEventListener('keydown', onShortcut);
 }, [activateSearch, mobile]);

 const counter = (href: string, selected: boolean) => {
 const n = badgeFor(href);
 return n > 0 ? <Counter color={selected ? 'primary' : 'neutral'}>{n}</Counter> : undefined;
 };

 const row = (item: NavItem) => {
 const selected = isActive(item.href);
 return (
 <Link
 key={item.href}
 href={item.href}
 onClick={onClose}
 aria-current={selected ? 'page' : undefined}
 title={collapsed ? item.name : undefined}
 className={rowClass(collapsed, selected)}
 >
 <RowBody icon={item.icon} label={item.name} badge={counter(item.href, selected)} rail={railCount(badgeFor(item.href))} selected={selected} collapsed={collapsed} />
 </Link>
 );
 };

 return (
 <aside
 className={cx(
 'flex h-full shrink-0 flex-col justify-between overflow-hidden rounded-3xl border border-border-button-white bg-background-secondary-default p-[5px] shadow-sidebar',
 'transition-[width] duration-300 ease-in-out',
 collapsed ? 'w-[60px]' : 'w-[260px]',
 )}
 >
 <div className="-m-[5px] flex min-h-0 w-[calc(100%+10px)] flex-col overflow-y-auto p-[5px] [scrollbar-width:none]">
 <div className="flex w-full flex-col px-1.5 pt-1.5">
 {/* Top row: the ONNIX logotype (the isotype on the rail) and the collapse control. */}
 <div
 className={cx(
 'mb-1 flex w-full transition-[gap] duration-300 ease-in-out',
 collapsed ? 'flex-col-reverse items-start justify-center gap-2.5' : 'h-8 flex-row items-center justify-between',
 )}
 >
 <Link
 href="/dashboard"
 onClick={onClose}
 aria-label="ONNIX, ir al Dashboard"
 className="flex min-w-0 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
 >
 {collapsed ? (
 <img src="/brand/onnix-isotipo.png" alt="Onnix" width={96} height={96} className="size-9 shrink-0 dark:invert" />
 ) : (
 <img src="/brand/onnix-logo.png" alt="Onnix" width={362} height={96} className="block h-8 w-auto max-w-none select-none dark:invert" draggable={false} />
 )}
 </Link>
 {mobile ? (
 <button type="button" aria-label="Cerrar menú" onClick={onClose} className="relative z-10 cursor-pointer text-foreground-icon-secondary">
 <RiCloseLine className="size-5" aria-hidden />
 </button>
 ) : (
 <button
 type="button"
 aria-label={collapsed ? 'Expandir la barra' : 'Colapsar la barra'}
 aria-expanded={!collapsed}
 onClick={() => {
 if (!collapsedState) deactivateSearch(false);
 setCollapsed(!collapsedState);
 }}
 className={cx(
 'relative z-10 cursor-pointer text-foreground-icon-tertiary transition-transform duration-300 ease-in-out',
 collapsed && 'flex w-9 items-center justify-center',
 )}
 >
 <CollapseGlyph
 className={cx('size-5 transition-transform duration-300 ease-in-out', collapsed ? 'rtl:-scale-x-100' : '-scale-x-100 rtl:scale-x-100')}
 />
 </button>
 )}
 </div>

 <div className="flex w-full flex-col">
 {/* Quick search, 12px under the top row. */}
 <div className="pt-3">
 {searchActive && !collapsed ? (
 <div className="flex w-full items-center gap-2 rounded-full bg-background-tertiary-default py-2 pe-2.5 ps-2 ring-2 ring-inset ring-border-button-active">
 <RiSearchLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
 <input
 ref={searchInputRef}
 type="search"
 aria-label="Buscar en el menú"
 value={query}
 onChange={(event) => setQuery(event.target.value)}
 onBlur={() => {
 if (!query) deactivateSearch(false);
 }}
 onKeyDown={(event) => {
 if (event.key === 'Escape') {
 event.preventDefault();
 deactivateSearch(true);
 }
 }}
 placeholder="Buscar en el menú…"
 className="min-w-0 flex-1 bg-transparent text-body-medium text-text-primary outline-none placeholder:text-text-tertiary"
 />
 <CloseButton size="2xs" aria-label="Limpiar la búsqueda" onClick={() => deactivateSearch(true)} className="bg-background-tertiary-hover" />
 </div>
 ) : (
 <button
 ref={searchTriggerRef}
 type="button"
 aria-label="Buscar"
 title={collapsed ? 'Buscar' : undefined}
 onClick={activateSearch}
 className={cx(
 'flex cursor-pointer items-center gap-2 rounded-full bg-background-tertiary-default p-2 hover:bg-background-tertiary-hover/55',
 'transition-[width,border-radius,background-color] duration-300 ease-in-out',
 collapsed ? 'w-9' : 'w-full',
 )}
 >
 <span className={cx('flex min-w-0 items-center gap-2', !collapsed && 'flex-1')}>
 <RiSearchLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
 <Collapsible collapsed={collapsed}>
 <span className="text-body-medium whitespace-nowrap text-text-secondary">Buscar</span>
 </Collapsible>
 </span>
 <Collapsible collapsed={collapsed}>
 <Kbd>Ctrl L</Kbd>
 </Collapsible>
 </button>
 )}
 </div>

 <nav className="mt-3 flex w-full flex-col gap-1">{visibleItems.filter((item) => matches(item.name)).map(row)}</nav>
 </div>
 </div>
 </div>

 {/* Bottom: notifications, settings and the profile card. */}
 <div className="flex w-full shrink-0 flex-col p-1.5">
 <nav className="flex w-full flex-col gap-1">
 {matches('Notificaciones') && (
 <Popover open={notifOpen} onOpenChange={setNotifOpen}>
 <PopoverTrigger asChild>
 <button type="button" title={collapsed ? 'Notificaciones' : undefined} className={cx(rowClass(collapsed, false), 'cursor-pointer')}>
 <RowBody
 icon={RiNotification3Line}
 label="Notificaciones"
 badge={unreadCount > 0 ? <Counter color="neutral">{unreadCount > 9 ? '9+' : unreadCount}</Counter> : undefined}
 rail={railCount(unreadCount)}
 selected={false}
 collapsed={collapsed}
 />
 </button>
 </PopoverTrigger>
 <PopoverContent side="right" align="end" className="w-80 p-0 md:w-96">
 <NotificationPanel open={notifOpen} />
 </PopoverContent>
 </Popover>
 )}
 {showSettings && matches(settingsItem.name) && row(settingsItem)}
 </nav>
 <div className="pt-3">
 <ProfileMenu collapsed={collapsed} onNavigate={onClose} />
 </div>
 </div>
 </aside>
 );
}

/** The bottom card (BoardUI team card), now the user's profile, with its menu. */
function ProfileMenu({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
 const { user, logout } = useAuth();
 const { roleName } = usePermissions();
 const { theme, setTheme } = useTheme();
 const [isOpen, setIsOpen] = useState(false);
 if (!user) return null;

 const name = user.name || user.email;
 const avatar = <Avatar size="md" color="neutral" src={user.image || undefined} alt={name} initials={getInitials(user.name || '')} />;

 return (
 <AriaDialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
 <AriaButton
 aria-label={`Perfil de ${name}`}
 className={cx(
 'flex cursor-pointer items-center overflow-hidden outline-none',
 'border-2 border-transparent hover:border-border-button-hover',
 'transition-[width,background-color,border-color,padding] duration-300 ease-in-out',
 'focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-offset-2',
 collapsed
 ? 'size-9 justify-start rounded-full bg-transparent p-0'
 : 'w-full justify-between rounded-xl bg-background-tertiary-default py-1.5 pe-3.5 ps-2',
 )}
 >
 <span className="flex min-w-0 items-center gap-2">
 {avatar}
 <Collapsible collapsed={collapsed}>
 <span className="flex min-w-0 flex-col items-start justify-center">
 <span className="max-w-[150px] truncate text-body-medium text-text-primary">{name}</span>
 <span className="max-w-[150px] truncate text-body-regular text-text-secondary">{roleName || user.email}</span>
 </span>
 </Collapsible>
 </span>
 <Collapsible collapsed={collapsed}>
 <ChevronDownSmall className={cx('size-4 shrink-0 text-text-secondary transition-transform duration-200 ease', isOpen && 'rotate-180')} />
 </Collapsible>
 </AriaButton>

 <AriaPopover
 placement="right bottom"
 offset={8}
 className={cx(
 'w-[265px] max-w-[calc(100vw-32px)] origin-bottom-left overflow-y-auto',
 'rounded-[14px] border border-border-button-default bg-background-primary-default p-1 shadow-dropdown',
 'transition duration-150 ease-out',
 'data-[entering]:scale-95 data-[entering]:opacity-0 data-[entering]:blur-[2px]',
 'data-[exiting]:scale-95 data-[exiting]:opacity-0 data-[exiting]:blur-[2px]',
 )}
 >
 <AriaDialog aria-label="Menú del perfil" className="flex flex-col gap-1 outline-none">
 <div className="flex w-full items-center gap-2 px-2 pt-1">
 {avatar}
 <div className="flex min-w-0 flex-col items-start justify-center">
 <span className="max-w-[190px] truncate text-body-medium text-text-primary">{name}</span>
 <span className="max-w-[190px] truncate text-body-regular text-text-secondary">{user.email}</span>
 </div>
 </div>
 <div className="-mx-1 my-1 h-px bg-border-button-default" />
 <Link
 href="/profile"
 className={menuRowClass}
 onClick={() => {
 setIsOpen(false);
 onNavigate?.();
 }}
 >
 <RiUserLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
 <span className="truncate text-body-medium text-text-primary">Mi perfil</span>
 </Link>
 <button type="button" className={menuRowClass} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
 {theme === 'dark' ? (
 <RiSunLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
 ) : (
 <RiMoonLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
 )}
 <span className="truncate text-body-medium text-text-primary">{theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}</span>
 </button>
 <button type="button" className={menuRowClass} onClick={logout}>
 <RiLogoutBoxRLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
 <span className="truncate text-body-medium text-text-primary">Cerrar sesión</span>
 </button>
 </AriaDialog>
 </AriaPopover>
 </AriaDialogTrigger>
 );
}
