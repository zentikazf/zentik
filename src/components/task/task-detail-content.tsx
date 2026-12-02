'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { ActivityFeed } from '@/components/activity/activity-feed';
import { LabelSelector } from '@/components/labels/label-selector';
import {
 ArrowLeft, Calendar, Tag, User, Clock, CheckCircle2, Paperclip,
 Download, File as FileIcon, Image, FileText, Plus, Send, MessageSquare,
 Upload, Shield, Eye, EyeOff, AlertTriangle, DollarSign, XCircle,
 Trash2, Pencil, Check, MessagesSquare, Lock,
} from 'lucide-react';
import { TicketChat } from '@/components/tickets/ticket-chat';
import {
 Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { api, ApiError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { formatRelative, getInitials, cn, formatHoursFromMinutes, formatWorkedOn, formatHours } from '@/lib/utils';
import { TASK_TYPE_OPTIONS } from '@/lib/task-utils';
import { businessDayKey } from '@/lib/business-time';
import { usePermissions } from '@/hooks/use-permissions';
import { useAuth } from '@/hooks/use-auth';
import { TaskApprovalOtpModal } from '@/components/task/task-approval-otp-modal';
import { TaskHoursGateDialog } from '@/components/task/task-hours-gate-dialog';

// ── Constant maps ──────────────────────────────────────────────────
const STATUS_OPTIONS = [
 { value: 'BACKLOG', label: 'Nuevo' },
 { value: 'TODO', label: 'Pendiente' },
 { value: 'IN_PROGRESS', label: 'En Desarrollo' },
 { value: 'IN_REVIEW', label: 'En Revisión' },
 { value: 'DONE', label: 'Completada' },
 { value: 'CANCELLED', label: 'Cancelada' },
];

const PRIORITY_OPTIONS = [
 { value: 'LOW', label: 'Baja', color: 'bg-primary/10 text-primary' },
 { value: 'MEDIUM', label: 'Media', color: 'bg-warning/10 text-warning' },
 { value: 'HIGH', label: 'Alta', color: 'bg-warning/10 text-warning ' },
 { value: 'URGENT', label: 'Urgente', color: 'bg-destructive/10 text-destructive' },
];

const STATUS_COLORS: Record<string, string> = {
 BACKLOG: 'bg-muted-foreground', TODO: 'bg-primary', IN_PROGRESS: 'bg-warning',
 IN_REVIEW: 'bg-info', DONE: 'bg-success', CANCELLED: 'bg-destructive',
};

interface TaskDetailContentProps {
 taskId: string;
 projectId: string;
 mode: 'sheet' | 'page';
 onClose?: () => void;
 onUpdated?: () => void;
}

export function TaskDetailContent({ taskId, projectId, mode, onClose, onUpdated }: TaskDetailContentProps) {
 const router = useRouter();
 const isSheet = mode === 'sheet';

 const [task, setTask] = useState<any>(null);
 const [loading, setLoading] = useState(true);

 // Inline edit
 const [editTitle, setEditTitle] = useState(false);
 const [editDesc, setEditDesc] = useState(false);
 const [titleDraft, setTitleDraft] = useState('');
 const [descDraft, setDescDraft] = useState('');

 // Horas estimadas
 const [hoursDraft, setHoursDraft] = useState<string>('');
 const [savingHours, setSavingHours] = useState(false);

 // Comments
 const [comments, setComments] = useState<any[]>([]);
 const [newComment, setNewComment] = useState('');
 const [loadingComments, setLoadingComments] = useState(false);

 // Subtasks
 const [newSubtask, setNewSubtask] = useState('');

 // Tab
 const [tab, setTab] = useState<'comments' | 'activity' | 'chat'>('comments');
 // #74: chat del ticket. Estado propio (no dentro de `task`) porque `patchTask` reemplaza
 // `task` con la respuesta del PATCH, que no trae `ticket` ni `isChannelMember`.
 const [ticketChat, setTicketChat] = useState<{ channelId: string; isMember: boolean } | null>(null);
 // #75: tarea creada desde un ticket → descripción de solo lectura. Estado propio por lo mismo
 // que `ticketChat`; no se deriva de `ticketChat` porque es null si el ticket no tiene canal.
 const [isFromTicket, setIsFromTicket] = useState(false);
 const [joiningChat, setJoiningChat] = useState(false);
 const [showRejections, setShowRejections] = useState(false);
 const [confirmDelete, setConfirmDelete] = useState(false);

 // Approval panel (visible cuando IN_REVIEW + permission manage:projects)
 const { hasPermission } = usePermissions();
 const { user: currentUser } = useAuth();

 // H4 — Registrar horas (carga manual)
 const [hoursToLog, setHoursToLog] = useState('');
 const [workedOnDraft, setWorkedOnDraft] = useState<string>(() => businessDayKey());
 const [logNote, setLogNote] = useState('');
 const [loggingHours, setLoggingHours] = useState(false);
 const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
 const [editHours, setEditHours] = useState('');
 const [approvalOtpOpen, setApprovalOtpOpen] = useState(false);
 const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
 const [rejectReason, setRejectReason] = useState('');
 const [rejecting, setRejecting] = useState(false);

 // H6 — gate de horas (proactivo en el detalle): si intentás pasar a En Revisión
 // sin horas reales cargadas, abrimos el diálogo en vez de mandar el PATCH.
 const [gateOpen, setGateOpen] = useState(false);
 const [gateTarget, setGateTarget] = useState<string>('IN_REVIEW');

 // Project members for assignee picker (excluyendo Cliente)
 const [projectMembers, setProjectMembers] = useState<any[]>([]);
 // Available client hours
 const [clientHours, setClientHours] = useState<{ availableHours: number; clientName: string; contractedHours: number; usedHours: number } | null>(null);

 // ── Load task ─────────────────────────────────────────────────
 const loadTask = useCallback(async () => {
 try {
 const res = await api.get(`/tasks/${taskId}`);
 setTask(res.data);
 setIsFromTicket(!!res.data.ticket);
 const chatChannelId: string | null = res.data.ticket?.channelId ?? null;
 setTicketChat(chatChannelId ? { channelId: chatChannelId, isMember: !!res.data.isChannelMember } : null);
 if (!chatChannelId) setTab((t) => (t === 'chat' ? 'comments' : t));
 setTitleDraft(res.data.title || '');
 setDescDraft(res.data.description || '');
 setHoursDraft(
 res.data.estimatedHours !== null && res.data.estimatedHours !== undefined
 ? String(res.data.estimatedHours)
 : '',
 );
 } catch (err) {
 const msg = err instanceof ApiError ? err.message : 'Error al cargar la tarea';
 toast.error('Error', msg);
 } finally {
 setLoading(false);
 }
 }, [taskId]);

 const loadComments = useCallback(async () => {
 setLoadingComments(true);
 try {
 const res = await api.get(`/tasks/${taskId}/comments`);
 const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
 setComments(list);
 } catch {
 /* silent */
 } finally {
 setLoadingComments(false);
 }
 }, [taskId]);

 useEffect(() => { loadTask(); loadComments(); }, [loadTask, loadComments]);

 // Load project members (excluyendo rol Cliente — info interna)
 useEffect(() => {
 if (projectId) {
 api.get(`/projects/${projectId}/members?excludeRole=Cliente`).then((res) => {
 const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
 setProjectMembers(list);
 }).catch(() => {});
 api.get(`/projects/${projectId}/available-hours`).then((res) => {
 if (res.data) setClientHours(res.data);
 }).catch(() => {});
 }
 }, [projectId]);

 // ── Patch helper ──────────────────────────────────────────────
 const patchTask = async (data: Record<string, unknown>) => {
 try {
 const res = await api.patch(`/tasks/${taskId}`, data);
 setTask(res.data);
 onUpdated?.();
 if (!isSheet) toast.success('Tarea actualizada');
 } catch (err) {
 // H8c: reabrir una tarea facturada → 409 TASK_HOURS_BILLED. Bloqueo duro, sin escape
 // (la nota de crédito es H9). El resto de patches cae al toast genérico de abajo.
 if (err instanceof ApiError && err.code === 'TASK_HOURS_BILLED') {
 toast.error('No se puede reabrir: ya está facturada', err.message);
 return;
 }
 const msg = err instanceof ApiError ? err.message : 'Error al actualizar';
 toast.error('Error', msg);
 }
 };

 // ── Save inline title / description ───────────────────────────
 const saveTitle = async () => {
 if (titleDraft.trim() && titleDraft !== task.title) await patchTask({ title: titleDraft });
 setEditTitle(false);
 };
 const saveDesc = async () => {
 if (descDraft !== task.description) await patchTask({ description: descDraft });
 setEditDesc(false);
 };

 const saveHours = async () => {
 const current = task?.estimatedHours ?? null;
 const parsed = hoursDraft.trim() === '' ? null : Number(hoursDraft);
 if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
 toast.error('Error', 'Ingresá un número válido de horas');
 return;
 }
 if (parsed === current) return;
 setSavingHours(true);
 try {
 await patchTask({ estimatedHours: parsed ?? 0 });
 } finally {
 setSavingHours(false);
 }
 };

 // ── Approval / Rejection handlers (panel inline cuando IN_REVIEW) ─────
 const canApprove = hasPermission('manage:projects');
 const isInReview = task?.status === 'IN_REVIEW';

 const handleRejectTask = async () => {
 setRejecting(true);
 try {
 await api.post(`/tasks/${taskId}/reject`, { reason: rejectReason || undefined });
 toast.success('Tarea rechazada', 'La tarea volvió a Desarrollo');
 setRejectDialogOpen(false);
 setRejectReason('');
 await loadTask();
 } catch (err) {
 // H8c: rechazar una tarea facturada → 409 TASK_HOURS_BILLED (defensa en profundidad).
 if (err instanceof ApiError && err.code === 'TASK_HOURS_BILLED') {
 toast.error('No se puede rechazar: ya está facturada', err.message);
 } else {
 const msg = err instanceof ApiError ? err.message : 'No se pudo rechazar la tarea';
 toast.error('Error', msg);
 }
 } finally {
 setRejecting(false);
 }
 };

 const resetHours = () => {
 setHoursDraft(
 task?.estimatedHours !== null && task?.estimatedHours !== undefined
 ? String(task.estimatedHours)
 : '',
 );
 };

 const hoursDirty =
 hoursDraft.trim() !==
 (task?.estimatedHours !== null && task?.estimatedHours !== undefined
 ? String(task.estimatedHours)
 : '');

 const handleCreateSubtask = async () => {
 if (!newSubtask.trim()) return;
 try {
 await api.post(`/tasks/${taskId}/subtasks`, { title: newSubtask.trim() });
 setNewSubtask('');
 loadTask();
 toast.success('Subtarea creada');
 } catch (err) {
 const msg = err instanceof ApiError ? err.message : 'Error al crear subtarea';
 toast.error('Error', msg);
 }
 };

 // ── H4: Registrar / corregir / borrar horas manuales ──
 const handleLogHours = async () => {
 const hours = Number(hoursToLog);
 if (!hoursToLog || Number.isNaN(hours) || hours <= 0) {
 toast.error('Error', 'Ingresá una cantidad de horas válida');
 return;
 }
 setLoggingHours(true);
 try {
 await api.post(`/tasks/${taskId}/time-entries`, {
 minutes: Math.round(hours * 60),
 workedOn: workedOnDraft,
 note: logNote || undefined,
 });
 setHoursToLog('');
 setLogNote('');
 await loadTask();
 onUpdated?.();
 toast.success('Horas registradas');
 } catch (err) {
 const msg = err instanceof ApiError ? err.message : 'No se pudieron registrar las horas';
 toast.error('Error', msg);
 } finally {
 setLoggingHours(false);
 }
 };

 const handleSaveCorrection = async (id: string) => {
 const hours = Number(editHours);
 if (!editHours || Number.isNaN(hours) || hours <= 0) {
 toast.error('Error', 'Ingresá una cantidad de horas válida');
 return;
 }
 try {
 await api.patch(`/time-entries/${id}`, { minutes: Math.round(hours * 60) });
 setEditingEntryId(null);
 setEditHours('');
 await loadTask();
 onUpdated?.();
 toast.success('Corrección aplicada');
 } catch (err) {
 const msg = err instanceof ApiError ? err.message : 'No se pudo corregir la entrada';
 toast.error('Error', msg);
 }
 };

 const handleDeleteEntry = async (id: string) => {
 try {
 await api.delete(`/time-entries/${id}`);
 await loadTask();
 onUpdated?.();
 toast.success('Registro eliminado');
 } catch (err) {
 // H8c: borrar una carga ya facturada → 409 TASK_HOURS_BILLED (bloqueo duro hasta H9).
 if (err instanceof ApiError && err.code === 'TASK_HOURS_BILLED') {
 toast.error('No se puede eliminar: ya está facturada', err.message);
 return;
 }
 const msg = err instanceof ApiError ? err.message : 'No se pudo eliminar el registro';
 toast.error('Error', msg);
 }
 };

 const handleAddComment = async () => {
 if (!newComment.trim()) return;
 try {
 await api.post(`/tasks/${taskId}/comments`, { content: newComment.trim() });
 setNewComment('');
 loadComments();
 } catch (err) {
 const msg = err instanceof ApiError ? err.message : 'Error al comentar';
 toast.error('Error', msg);
 }
 };

 // #74: "Unirme" — entrada explícita y auditada al chat del ticket (requiere manage:projects).
 const handleJoinChat = async () => {
 setJoiningChat(true);
 try {
 const res = await api.post(`/tasks/${taskId}/ticket-chat/join`, {});
 setTicketChat({ channelId: res.data.channelId, isMember: true });
 } catch (err) {
 const msg = err instanceof ApiError ? err.message : 'No se pudo unir al chat';
 toast.error('Error', msg);
 } finally {
 setJoiningChat(false);
 }
 };

 const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (!file) return;
 try {
 const fd = new FormData();
 fd.append('file', file);
 fd.append('taskId', taskId);
 await api.upload(`/files`, fd);
 loadTask();
 toast.success('Archivo subido');
 } catch (err) {
 const msg = err instanceof ApiError ? err.message : 'Error al subir archivo';
 toast.error('Error', msg);
 }
 };

 const handleSubtaskClick = (subId: string) => {
 if (isSheet) {
 // Sheet: navegar al subtask sin cerrar el sheet (cambiar taskId)
 // Simplificacion: en sheet se navega tambien a la URL del subtask
 router.push(`/projects/${projectId}/tasks/${subId}`);
 onClose?.();
 } else {
 router.push(`/projects/${projectId}/tasks/${subId}`);
 }
 };

 // ── Loading / not found ───────────────────────────────────────
 if (loading) {
 return (
 <div className={isSheet ? 'p-6 space-y-4' : 'space-y-4'}>
 <Skeleton className="h-8 w-64 rounded-xl"/>
 {isSheet ? (
 <>
 <Skeleton className="h-32 rounded-xl"/>
 <Skeleton className="h-64 rounded-xl"/>
 </>
 ) : (
 <div className="grid gap-6 lg:grid-cols-3">
 <Skeleton className="h-96 rounded-xl lg:col-span-2"/>
 <Skeleton className="h-96 rounded-xl"/>
 </div>
 )}
 </div>
 );
 }

 if (!task) return <div className="py-12 text-center text-muted-foreground">Tarea no encontrada</div>;

 const priorityOpt = PRIORITY_OPTIONS.find((p) => p.value === task.priority);
 const completedSubs = (task.subTasks || []).filter((s: any) => s.status === 'DONE').length;
 const totalSubs = (task.subTasks || []).length;
 // H4: total y lista se calculan de las entradas reales (minutes), tolerando legacy (duration/60).
 const realEntries = (task.timeEntries || []).filter((e: any) => !e.deletedAt);
 const totalMinutes = realEntries.reduce(
 (s: number, e: any) => s + (e.minutes ?? Math.round((e.duration ?? 0) / 60)),
 0,
 );
 const todayStr = businessDayKey();
 // Día de Paraguay en que se creó: con el día UTC, una tarea creada después de las 21:00 tenía el mínimo
 // del selector después del máximo (hoy) y no dejaba elegir ninguna fecha.
 const taskDayStr = task.createdAt ? businessDayKey(new Date(task.createdAt)) : undefined;

 // Layout root: sheet usa padding compacto y scroll completo, page usa max-w-6xl
 const rootClass = isSheet
 ? 'flex flex-col h-full overflow-hidden'
 : 'mx-auto max-w-6xl space-y-5';

 // ── Render ────────────────────────────────────────────────────
 return (
 <div className={rootClass}>
 {/* ── Header ─────────────────────────────────────────── */}
 {!isSheet && (
 <div className="flex items-center gap-4">
 <button
 onClick={() => onClose ? onClose() : router.back()}
 className="flex h-10 w-10 items-center justify-center rounded-full bg-card text-muted-foreground transition-colors hover:bg-muted"
 >
 <ArrowLeft className="h-4 w-4"/>
 </button>
 <div className="flex items-center gap-2">
 <div className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[task.status]}`} />
 <span className="text-xs text-muted-foreground">{STATUS_OPTIONS.find(s => s.value === task.status)?.label || task.status}</span>
 <Badge className={priorityOpt?.color || 'bg-muted text-muted-foreground'}>{priorityOpt?.label || task.priority}</Badge>
 </div>
 </div>
 )}

 {isSheet && (
 <div className="px-6 pt-6 pb-3 border-b border-border">
 <div className="flex items-center gap-2 mb-1">
 <div className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[task.status]}`} />
 <span className="text-[11px] text-muted-foreground uppercase tracking-wide">{STATUS_OPTIONS.find(s => s.value === task.status)?.label || task.status}</span>
 <Badge className={`text-[10px] ${priorityOpt?.color || 'bg-muted text-muted-foreground'}`}>{priorityOpt?.label || task.priority}</Badge>
 {task.type === 'SUPPORT' && (
 <Badge className="bg-warning/15 text-warning text-[10px]">Soporte</Badge>
 )}
 </div>
 </div>
 )}

 {/* ── Main Content ───────────────────────────────────── */}
 <div className={isSheet ? 'flex-1 overflow-y-auto' : ''}>
 <div className={isSheet ? 'p-6' : ''}>
 <div className={isSheet ? 'space-y-4' : 'grid gap-6 lg:grid-cols-3'}>
 {/* ── LEFT PANEL ──────────────────────────────────── */}
 <div className={isSheet ? 'space-y-4' : 'space-y-5 lg:col-span-2'}>
 {/* Approval panel — visible cuando IN_REVIEW + manage:projects */}
 {isInReview && canApprove && (
 <div className="rounded-xl border border-warning/30 bg-warning/5 p-4 space-y-3">
 <div className="flex items-center gap-2">
 <AlertTriangle className="h-4 w-4 text-warning"/>
 <p className="text-sm font-semibold text-foreground">Esta tarea está pendiente de aprobación</p>
 </div>
 <p className="text-xs text-muted-foreground">
 Podés aprobar o rechazar desde acá o desde la sección de Aprobaciones.
 </p>
 <div className="flex gap-2">
 <Button
 size="sm"
 className="bg-phase-produccion text-white hover:bg-phase-produccion/90"
 onClick={() => setApprovalOtpOpen(true)}
 >
 <CheckCircle2 className="mr-1.5 h-4 w-4"/> Aprobar
 </Button>
 <Button
 size="sm"
 variant="outline"
 className="text-destructive border-destructive/30 hover:bg-destructive/10"
 onClick={() => setRejectDialogOpen(true)}
 >
 <XCircle className="mr-1.5 h-4 w-4"/> Rechazar
 </Button>
 </div>
 </div>
 )}

 {/* Title & Description */}
 <div className={isSheet ? '' : 'rounded-xl border border-border bg-card p-6'}>
 {editTitle ? (
 <Input autoFocus value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => e.key === 'Enter' && saveTitle()} className="text-xl font-semibold border-none px-0 focus-visible:ring-0"/>
 ) : (
 <h1 onClick={() => setEditTitle(true)} className="text-xl font-semibold text-foreground cursor-text hover:bg-muted/50 rounded-lg px-1 -mx-1 py-0.5 transition-colors">{task.title}</h1>
 )}

 <Separator className="my-4"/>

 {isFromTicket ? (
 <div className="flex items-start gap-2">
 <Lock className="h-3.5 w-3.5 shrink-0 mt-1 text-muted-foreground"/>
 <div className="space-y-1.5">
 <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">{task.description || 'Sin descripción'}</p>
 <p className="text-xs text-muted-foreground">Es lo que escribió el cliente. Para agregar contexto usá los comentarios internos o el chat con el cliente.</p>
 </div>
 </div>
 ) : editDesc ? (
 <Textarea autoFocus value={descDraft} onChange={(e) => setDescDraft(e.target.value)} onBlur={saveDesc} rows={6} className="border-none px-0 focus-visible:ring-0 resize-none" placeholder="Agregar descripción..."/>
 ) : (
 <p onClick={() => setEditDesc(true)} className="whitespace-pre-wrap text-sm text-muted-foreground cursor-text hover:bg-muted/50 rounded-lg px-1 -mx-1 py-1 transition-colors min-h-[3rem]">{task.description || 'Haz clic para agregar una descripción...'}</p>
 )}
 </div>

 {/* Subtasks */}
 <div className={isSheet ? '' : 'rounded-xl border border-border bg-card p-6'}>
 <div className="flex items-center justify-between mb-4">
 <h2 className="text-[15px] font-semibold text-foreground">Subtareas</h2>
 {totalSubs > 0 && (
 <span className="text-xs text-muted-foreground">{completedSubs}/{totalSubs} completadas</span>
 )}
 </div>

 {totalSubs > 0 && (
 <div className="mb-3 h-1.5 w-full rounded-full bg-muted">
 <div className="h-full rounded-full bg-success transition-all" style={{ width: `${totalSubs > 0 ? (completedSubs / totalSubs) * 100 : 0}%` }} />
 </div>
 )}

 <div className="space-y-2">
 {(task.subTasks || []).map((sub: any) => (
 <div key={sub.id} className="flex items-center gap-3 rounded-xl border border-border p-3 cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSubtaskClick(sub.id)}>
 <CheckCircle2 className={`h-4 w-4 shrink-0 ${sub.status === 'DONE' ? 'text-success' : 'text-muted-foreground/50'}`} />
 <span className={`flex-1 text-sm ${sub.status === 'DONE' ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{sub.title}</span>
 <div className="flex -space-x-1">
 {(sub.assignments || []).slice(0, 2).map((a: any) => (
 <Avatar key={a.user?.id} className="h-5 w-5 border border-white">
 <AvatarImage src={a.user?.image} />
 <AvatarFallback className="text-[8px]">{a.user?.name?.charAt(0)}</AvatarFallback>
 </Avatar>
 ))}
 </div>
 </div>
 ))}
 </div>

 <div className="mt-3 flex gap-2">
 <Input placeholder="Nueva subtarea..." value={newSubtask} onChange={(e) => setNewSubtask(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleCreateSubtask()} className="h-9 rounded-full text-sm"/>
 <Button size="sm" className="rounded-full h-9 px-3" onClick={handleCreateSubtask} disabled={!newSubtask.trim()}>
 <Plus className="h-3.5 w-3.5"/>
 </Button>
 </div>
 </div>

 {/* Comments / Client chat / Activity Tabs (#74: rótulos explícitos — dos conversaciones con audiencias distintas) */}
 <div className={isSheet ? '' : 'rounded-xl border border-border bg-card p-6'}>
 <div className="flex gap-4 mb-4 border-b border-border">
 <button onClick={() => setTab('comments')} className={`pb-2.5 text-sm font-medium transition-colors ${tab === 'comments' ? 'text-foreground border-b-2 border-borderborder-primary' : 'text-muted-foreground hover:text-muted-foreground'}`}>
 <MessageSquare className="inline h-3.5 w-3.5 mr-1.5"/>Comentarios internos
 </button>
 {ticketChat && (
 <button onClick={() => setTab('chat')} className={`pb-2.5 text-sm font-medium transition-colors ${tab === 'chat' ? 'text-foreground border-b-2 border-borderborder-primary' : 'text-muted-foreground hover:text-muted-foreground'}`}>
 <MessagesSquare className="inline h-3.5 w-3.5 mr-1.5"/>Chat con el cliente
 </button>
 )}
 <button onClick={() => setTab('activity')} className={`pb-2.5 text-sm font-medium transition-colors ${tab === 'activity' ? 'text-foreground border-b-2 border-borderborder-primary' : 'text-muted-foreground hover:text-muted-foreground'}`}>
 <Clock className="inline h-3.5 w-3.5 mr-1.5"/>Actividad
 </button>
 </div>

 {tab === 'comments' ? (
 <div className="space-y-4">
 {loadingComments ? <Skeleton className="h-16 rounded-xl"/> : comments.length > 0 ? (
 <ScrollArea className="max-h-80">
 <div className="space-y-3 pr-2">
 {comments.map((c: any) => (
 <div key={c.id} className="flex gap-3">
 <Avatar className="h-7 w-7 shrink-0">
 <AvatarImage src={c.user?.image} />
 <AvatarFallback className="text-[9px]">{c.user?.name?.charAt(0)}</AvatarFallback>
 </Avatar>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2">
 <span className="text-xs font-medium text-foreground">{c.user?.name}</span>
 <span className="text-[10px] text-muted-foreground">{formatRelative(c.createdAt)}</span>
 {c.editedAt && <span className="text-[10px] text-muted-foreground italic">(editado)</span>}
 </div>
 <p className="text-sm text-muted-foreground mt-0.5 whitespace-pre-wrap">{c.content}</p>
 {(c.replies || []).length > 0 && (
 <div className="mt-2 ml-4 space-y-2 border-l-2 border-border pl-3">
 {c.replies.map((r: any) => (
 <div key={r.id} className="flex gap-2">
 <Avatar className="h-5 w-5 shrink-0">
 <AvatarImage src={r.user?.image} />
 <AvatarFallback className="text-[8px]">{r.user?.name?.charAt(0)}</AvatarFallback>
 </Avatar>
 <div>
 <span className="text-[11px] font-medium text-foreground">{r.user?.name}</span>
 <p className="text-xs text-muted-foreground whitespace-pre-wrap">{r.content}</p>
 </div>
 </div>
 ))}
 </div>
 )}
 </div>
 </div>
 ))}
 </div>
 </ScrollArea>
 ) : (
 <p className="text-xs text-muted-foreground text-center py-6">No hay comentarios aún</p>
 )}

 <div className="flex gap-2 pt-2 border-t border-border">
 <Input placeholder="Escribe un comentario..." value={newComment} onChange={(e) => setNewComment(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleAddComment()} className="h-9 rounded-full text-sm"/>
 <Button size="sm" className="rounded-full h-9 px-3" onClick={handleAddComment} disabled={!newComment.trim()}>
 <Send className="h-3.5 w-3.5"/>
 </Button>
 </div>
 </div>
 ) : tab === 'chat' && ticketChat ? (
 // Montado sólo con la pestaña activa: TicketChat entra a la room del socket al montarse.
 ticketChat.isMember ? (
 <TicketChat channelId={ticketChat.channelId} className="h-[28rem]" />
 ) : (
 <div className="flex flex-col items-center gap-3 py-8 text-center">
 <p className="text-sm text-muted-foreground">No sos parte de esta conversación.</p>
 {canApprove && (
 <Button size="sm" className="rounded-full" onClick={handleJoinChat} disabled={joiningChat}>
 Unirme
 </Button>
 )}
 </div>
 )
 ) : (
 <ActivityFeed endpoint={`/tasks/${taskId}/activity`} emptyMessage="No hay actividad" maxItems={15} />
 )}
 </div>
 </div>

 {/* ── RIGHT SIDEBAR ─────────────────────────────────── */}
 <div className="space-y-4">
 {/* Details */}
 <div className={isSheet ? '' : 'rounded-xl border border-border bg-card p-5'}>
 <h3 className="mb-4 text-[15px] font-semibold text-foreground">Detalles</h3>
 <div className="space-y-3 text-sm">
 {/* Status */}
 <div className="flex items-center justify-between">
 <span className="text-muted-foreground text-xs">Estado</span>
 <Select
 value={task.status}
 onValueChange={(v) => {
 // Gate proactivo: a En Revisión sin horas reales → abrir diálogo, no patchear.
 // (A Completada el backend ya exige aprobación explícita — no se intercepta acá.)
 if (v === 'IN_REVIEW' && totalMinutes === 0) {
 setGateTarget('IN_REVIEW');
 setGateOpen(true);
 return;
 }
 patchTask({ status: v });
 }}
 >
 <SelectTrigger className="h-7 w-32 text-xs border-none shadow-none">
 <SelectValue />
 </SelectTrigger>
 <SelectContent>
 {STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
 </SelectContent>
 </Select>
 </div>
 <Separator />

 {/* Priority */}
 <div className="flex items-center justify-between">
 <span className="text-muted-foreground text-xs">Prioridad</span>
 <Select value={task.priority} onValueChange={(v) => patchTask({ priority: v })}>
 <SelectTrigger className="h-7 w-32 text-xs border-none shadow-none">
 <SelectValue />
 </SelectTrigger>
 <SelectContent>
 {PRIORITY_OPTIONS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
 </SelectContent>
 </Select>
 </div>
 <Separator />

 {/* Type */}
 <div className="flex items-center justify-between">
 <span className="text-muted-foreground text-xs">Tipo</span>
 <Select value={task.type ?? 'PROJECT'} onValueChange={(v) => patchTask({ type: v })}>
 <SelectTrigger className="h-7 w-32 text-xs border-none shadow-none">
 <SelectValue />
 </SelectTrigger>
 <SelectContent>
 {TASK_TYPE_OPTIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
 </SelectContent>
 </Select>
 </div>
 <Separator />

 {/* Assignees */}
 <div>
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs mb-2"><User className="h-3 w-3"/> Asignados</span>
 <div className="flex flex-wrap gap-1.5 mb-2">
 {(task.assignments || []).map((a: any) => (
 <div key={a.user?.id} className="flex items-center gap-1.5 rounded-full bg-muted px-2 py-1">
 <Avatar className="h-5 w-5">
 <AvatarImage src={a.user?.image} />
 <AvatarFallback className="text-[8px] bg-primary/15 text-primary">{getInitials(a.user?.name || '')}</AvatarFallback>
 </Avatar>
 <span className="text-[11px] text-foreground">{a.user?.name}</span>
 <button onClick={() => patchTask({ assigneeIds: (task.assignments || []).filter((x: any) => x.user?.id !== a.user?.id).map((x: any) => x.user?.id) })} className="text-muted-foreground hover:text-destructive text-xs ml-0.5">×</button>
 </div>
 ))}
 {(!task.assignments || task.assignments.length === 0) && <span className="text-xs text-muted-foreground">Sin asignar</span>}
 </div>
 {projectMembers.length > 0 && (
 <Select value="" onValueChange={(userId) => {
 const currentIds = (task.assignments || []).map((a: any) => a.user?.id).filter(Boolean);
 if (!currentIds.includes(userId)) patchTask({ assigneeIds: [...currentIds, userId] });
 }}>
 <SelectTrigger className="h-7 text-xs">
 <SelectValue placeholder="Agregar miembro..."/>
 </SelectTrigger>
 <SelectContent>
 {projectMembers.filter((m: any) => !(task.assignments || []).some((a: any) => a.user?.id === m.userId)).map((m: any) => (
 <SelectItem key={m.userId} value={m.userId}>{m.user?.name || m.userId}</SelectItem>
 ))}
 </SelectContent>
 </Select>
 )}
 </div>
 <Separator />

 {/* Dates */}
 <div className="flex items-center justify-between">
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs"><Calendar className="h-3 w-3"/> Fecha inicio</span>
 <input type="date" value={task.startDate ? task.startDate.split('T')[0] : ''} onChange={(e) => patchTask({ startDate: e.target.value ? new Date(e.target.value).toISOString() : null })} className="h-7 w-32 rounded border border-border bg-background px-2 text-xs text-foreground"/>
 </div>
 <Separator />
 <div className="flex items-center justify-between">
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs"><Calendar className="h-3 w-3"/> Fecha límite</span>
 <input type="date" value={task.dueDate ? task.dueDate.split('T')[0] : ''} onChange={(e) => patchTask({ dueDate: e.target.value ? new Date(e.target.value).toISOString() : null })} className="h-7 w-32 rounded border border-border bg-background px-2 text-xs text-foreground"/>
 </div>
 <Separator />

 {/* Estimated hours */}
 <div className="space-y-1">
 <div className="flex items-center justify-between">
 <span className="text-muted-foreground text-xs">Horas estimadas</span>
 <div className="flex items-center gap-1.5">
 <input
 type="number"
 min="0"
 step="0.5"
 value={hoursDraft}
 onChange={(e) => setHoursDraft(e.target.value)}
 onKeyDown={(e) => {
 if (e.key === 'Enter') { e.preventDefault(); saveHours(); }
 if (e.key === 'Escape') { e.preventDefault(); resetHours(); }
 }}
 placeholder="—"
 className={cn(
 'h-7 w-20 rounded border bg-background px-2 text-xs text-foreground text-right transition-colors',
 hoursDirty ? 'border-warning' : 'border-border',
 )}
 />
 <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={!hoursDirty || savingHours} onClick={saveHours}>
 {savingHours ? '...' : 'Guardar'}
 </Button>
 </div>
 </div>
 {task.type === 'SUPPORT' && clientHours && (
 <div className="flex items-center justify-between text-[10px]">
 <span className="text-muted-foreground">Disponibles: {formatHours(clientHours.availableHours)} / {formatHours(clientHours.contractedHours)}</span>
 {task.estimatedHours && task.estimatedHours > clientHours.availableHours && (
 <span className="flex items-center gap-1 text-destructive font-medium">
 <AlertTriangle className="h-3 w-3"/> Excede
 </span>
 )}
 </div>
 )}
 </div>
 <Separator />

 {/* Labels (con LabelSelector que permite editar) */}
 <div>
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs mb-2"><Tag className="h-3 w-3"/> Etiquetas</span>
 <LabelSelector
 taskId={task.id}
 currentLabels={task.taskLabels || []}
 onLabelsChanged={loadTask}
 />
 </div>
 <Separator />

 {/* Sprint */}
 <div className="flex items-center justify-between">
 <span className="text-muted-foreground text-xs">Sprint</span>
 <span className="text-xs text-foreground">{task.sprint?.name || '—'}</span>
 </div>
 <Separator />

 {/* Board Column */}
 <div className="flex items-center justify-between">
 <span className="text-muted-foreground text-xs">Columna</span>
 <span className="text-xs text-foreground">{task.boardColumn?.name || 'Sin asignar'}</span>
 </div>
 <Separator />

 {/* Rol destino */}
 <div className="flex items-center justify-between">
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs"><Shield className="h-3 w-3"/> Rol destino</span>
 {task.role ? (
 <Badge className="bg-info/10 text-info text-[10px]">{task.role.name}</Badge>
 ) : (
 <span className="text-xs text-muted-foreground">Sin rol</span>
 )}
 </div>
 <Separator />

 {/* Client visibility */}
 <div className="flex items-center justify-between">
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs"><Eye className="h-3 w-3"/> Visible al cliente</span>
 <button
 onClick={() => patchTask({ clientVisible: !task.clientVisible })}
 className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
 task.clientVisible
 ? 'bg-success/10 text-success'
 : 'bg-muted text-muted-foreground'
 }`}
 >
 {task.clientVisible ? <Eye className="h-3 w-3"/> : <EyeOff className="h-3 w-3"/>}
 {task.clientVisible ? 'Visible' : 'Oculta'}
 </button>
 </div>
 <Separator />

 {/* Billable — si false, las horas no descuentan del cupo del cliente */}
 <div className="flex items-center justify-between">
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
 <DollarSign className="h-3 w-3"/> Cobrar al cliente
 </span>
 <button
 onClick={() => patchTask({ billable: !(task.billable ?? true) })}
 className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
 (task.billable ?? true)
 ? 'bg-success/10 text-success'
 : 'bg-warning/15 text-warning'
 }`}
 title={(task.billable ?? true)
 ? 'Las horas descuentan del cupo del cliente'
 : 'Trabajo interno — las horas se registran pero no descuentan del cupo'}
 >
 {(task.billable ?? true) ? 'Si' : 'Interna'}
 </button>
 </div>
 <Separator />

 {/* Review attempts */}
 {task.reviewAttempts > 0 && (
 <>
 <div className="flex items-center justify-between">
 <span className="text-muted-foreground text-xs">Rechazos</span>
 <div className="flex items-center gap-2">
 <Badge variant="destructive" className="text-[10px]">{task.reviewAttempts}</Badge>
 <button onClick={() => setShowRejections(!showRejections)} className="text-[10px] text-primary hover:underline">
 {showRejections ? 'Ocultar' : 'Ver motivos'}
 </button>
 </div>
 </div>
 {showRejections && (
 <div className="mt-2 space-y-2">
 {comments.filter((c: any) => c.isSystem && c.content?.startsWith('Tarea rechazada')).length > 0 ? (
 comments.filter((c: any) => c.isSystem && c.content?.startsWith('Tarea rechazada')).map((c: any) => (
 <div key={c.id} className="rounded-lg bg-destructive/5 border border-destructive/10 p-2.5">
 <p className="text-xs text-foreground">{c.content.replace('Tarea rechazada: ', '').replace('Tarea rechazada (sin motivo)', 'Sin motivo especificado')}</p>
 <p className="text-[10px] text-muted-foreground mt-1">{formatRelative(c.createdAt)} — {c.user?.name || 'Sistema'}</p>
 </div>
 ))
 ) : (
 <p className="text-xs text-muted-foreground italic">Sin motivos registrados</p>
 )}
 </div>
 )}
 <Separator />
 </>
 )}

 {/* Created */}
 <div className="flex items-center justify-between">
 <span className="flex items-center gap-1.5 text-muted-foreground text-xs"><Clock className="h-3 w-3"/> Creada</span>
 <span className="text-xs text-foreground">{formatRelative(task.createdAt)}</span>
 </div>
 </div>
 </div>

 {/* Time Summary + carga manual (H4) */}
 <div className={isSheet ? '' : 'rounded-xl border border-border bg-card p-5'}>
 <h3 className="mb-2 text-[15px] font-semibold text-foreground">Tiempo Registrado</h3>
 <p className="text-2xl font-bold text-foreground">{formatHoursFromMinutes(totalMinutes)}</p>

 {/* Registrar horas (carga manual con fecha de trabajo) */}
 <div className="mt-3 space-y-2 rounded-lg border border-border/60 bg-muted/30 p-2.5">
 <div className="flex items-center gap-2">
 <input
 type="number" min="0" step="0.25" value={hoursToLog}
 onChange={(e) => setHoursToLog(e.target.value)}
 onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleLogHours(); } }}
 placeholder="Horas"
 className="h-8 w-20 rounded border border-border bg-background px-2 text-sm text-foreground"
 />
 <input
 type="date" value={workedOnDraft} max={todayStr} min={taskDayStr}
 onChange={(e) => setWorkedOnDraft(e.target.value)}
 className="h-8 flex-1 rounded border border-border bg-background px-2 text-xs text-foreground"
 />
 </div>
 <Textarea
 value={logNote} onChange={(e) => setLogNote(e.target.value)}
 placeholder="Nota (opcional)" rows={2}
 className="text-xs resize-none min-h-0"
 />
 <Button size="sm" className="w-full h-8 text-xs" disabled={loggingHours || !hoursToLog} onClick={handleLogHours}>
 <Clock className="h-3.5 w-3.5 mr-1"/> {loggingHours ? 'Registrando...' : 'Registrar horas'}
 </Button>
 </div>

 {/* Lista de entradas reales — tolera nuevas (minutes/workedOn) y legacy (duration) */}
 {realEntries.length > 0 && (
 <div className="mt-3 space-y-2">
 {realEntries.map((entry: any) => {
 const mins = entry.minutes ?? Math.round((entry.duration ?? 0) / 60);
 const canModify = hasPermission('manage:time-entries') || entry.userId === currentUser?.id;
 const isEditing = editingEntryId === entry.id;
 return (
 <div key={entry.id} className="flex items-start justify-between gap-2 text-xs">
 <div className="flex items-start gap-1.5 min-w-0">
 <Avatar className="h-5 w-5 shrink-0">
 <AvatarImage src={entry.user?.image} />
 <AvatarFallback className="text-[8px]">{getInitials(entry.user?.name || '?')}</AvatarFallback>
 </Avatar>
 <div className="min-w-0">
 {isEditing ? (
 <div className="flex items-center gap-1">
 <input
 type="number" min="0" step="0.25" value={editHours} autoFocus
 onChange={(e) => setEditHours(e.target.value)}
 onKeyDown={(e) => { if (e.key === 'Enter') handleSaveCorrection(entry.id); if (e.key === 'Escape') setEditingEntryId(null); }}
 className="h-6 w-16 rounded border border-warning bg-background px-1.5 text-xs text-foreground"
 />
 <button onClick={() => handleSaveCorrection(entry.id)} title="Guardar" className="text-success hover:opacity-70"><Check className="h-3.5 w-3.5"/></button>
 <button onClick={() => setEditingEntryId(null)} title="Cancelar" className="text-muted-foreground hover:text-destructive"><XCircle className="h-3.5 w-3.5"/></button>
 </div>
 ) : (
 <p className="text-foreground">
 <span className="font-medium">{formatHoursFromMinutes(mins)}</span>
 {entry.workedOn && <span className="text-muted-foreground"> · {formatWorkedOn(entry.workedOn)}</span>}
 {' · '}<span className="text-muted-foreground">{entry.user?.name || '—'}</span>
 </p>
 )}
 {!isEditing && entry.description && <p className="text-muted-foreground truncate">{entry.description}</p>}
 {!isEditing && entry.correctedById && (
 <p className="text-[10px] text-warning">corregido{typeof entry.previousMinutes === 'number' ? ` (antes ${formatHoursFromMinutes(entry.previousMinutes)})` : ''}</p>
 )}
 </div>
 </div>
 {canModify && !isEditing && (
 <div className="flex items-center gap-1 shrink-0">
 <button onClick={() => { setEditingEntryId(entry.id); setEditHours(String(mins / 60)); }} title="Corregir" className="text-muted-foreground hover:text-warning"><Pencil className="h-3.5 w-3.5"/></button>
 <button onClick={() => handleDeleteEntry(entry.id)} title="Eliminar" className="text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5"/></button>
 </div>
 )}
 </div>
 );
 })}
 </div>
 )}
 </div>

 {/* Files */}
 <div className={isSheet ? '' : 'rounded-xl border border-border bg-card p-5'}>
 <div className="flex items-center justify-between mb-3">
 <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-1.5">
 <Paperclip className="h-3.5 w-3.5"/> Archivos
 {(task.files || []).length > 0 && <Badge className="bg-primary/10 text-primary text-[10px]">{task.files.length}</Badge>}
 </h3>
 <label className="cursor-pointer">
 <input type="file" className="hidden" onChange={handleFileUpload} />
 <div className="flex items-center gap-1 text-xs text-primary hover:text-primary font-medium">
 <Upload className="h-3 w-3"/> Subir
 </div>
 </label>
 </div>

 {(task.files || []).length > 0 ? (
 <div className="space-y-1.5">
 {task.files.map((f: any) => {
 const Icon = f.mimeType?.startsWith('image/') ? Image : f.mimeType?.includes('pdf') ? FileText : FileIcon;
 return (
 <div key={f.id} className="flex items-center gap-2 rounded-lg border border-border p-2">
 <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0"/>
 <span className="flex-1 truncate text-xs text-foreground">{f.originalName || f.name}</span>
 <button onClick={async () => {
 try {
 const res = await api.get(`/files/${f.id}/download`);
 const url = res.data?.url || res.data;
 if (url) window.open(url as string, '_blank');
 } catch { toast.error('Error', 'No se pudo descargar'); }
 }} className="text-primary hover:text-primary p-1 rounded">
 <Download className="h-3 w-3"/>
 </button>
 </div>
 );
 })}
 </div>
 ) : (
 <p className="text-xs text-muted-foreground text-center py-4">Sin archivos adjuntos</p>
 )}
 </div>

 {/* Delete Task */}
 <div className={isSheet ? '' : 'rounded-xl border border-destructive/20 bg-card p-5'}>
 {!confirmDelete ? (
 <Button
 variant="outline"
 size="sm"
 className="w-full text-destructive border-destructive/30 hover:bg-destructive/10"
 onClick={() => setConfirmDelete(true)}
 >
 Eliminar tarea
 </Button>
 ) : (
 <div className="space-y-3">
 <p className="text-xs text-destructive font-medium">Esta accion es irreversible. Se eliminaran todos los datos asociados.</p>
 <div className="flex gap-2">
 <Button variant="outline" size="sm" className="flex-1" onClick={() => setConfirmDelete(false)}>Cancelar</Button>
 <Button
 variant="destructive"
 size="sm"
 className="flex-1"
 onClick={async () => {
 try {
 await api.delete(`/tasks/${taskId}`);
 toast.success('Tarea eliminada');
 if (onClose) onClose();
 else router.push(`/projects/${projectId}/board`);
 } catch (err) {
 toast.error('Error', err instanceof ApiError ? err.message : 'No se pudo eliminar');
 }
 }}
 >
 Confirmar
 </Button>
 </div>
 </div>
 )}
 </div>
 </div>
 </div>
 </div>
 </div>

 {/* Modal OTP de aprobación */}
 <TaskApprovalOtpModal
 taskId={approvalOtpOpen ? taskId : null}
 open={approvalOtpOpen}
 onOpenChange={(o) => setApprovalOtpOpen(o)}
 onApproved={() => { setApprovalOtpOpen(false); loadTask(); }}
 />

 {/* Modal rechazo */}
 <Dialog open={rejectDialogOpen} onOpenChange={(o) => { if (!o) { setRejectDialogOpen(false); setRejectReason(''); } }}>
 <DialogContent className="max-w-md">
 <DialogHeader>
 <DialogTitle>Rechazar tarea</DialogTitle>
 </DialogHeader>
 <p className="text-sm text-muted-foreground">
 La tarea volverá a Desarrollo. Podés agregar un motivo para que el equipo lo vea.
 </p>
 <Textarea
 value={rejectReason}
 onChange={(e) => setRejectReason(e.target.value)}
 placeholder="Motivo del rechazo (opcional)"
 rows={3}
 />
 <DialogFooter>
 <Button variant="outline" onClick={() => { setRejectDialogOpen(false); setRejectReason(''); }} disabled={rejecting}>
 Cancelar
 </Button>
 <Button variant="destructive" onClick={handleRejectTask} disabled={rejecting}>
 {rejecting ? 'Rechazando...' : 'Rechazar tarea'}
 </Button>
 </DialogFooter>
 </DialogContent>
 </Dialog>

 {/* H6 — Gate de horas (proactivo) */}
 <TaskHoursGateDialog
 open={gateOpen}
 onOpenChange={setGateOpen}
 taskId={taskId}
 targetLabel="En Revisión"
 canCloseWithoutHours={hasPermission('manage:projects') || (task.assignments || []).some((a: any) => a.user?.id === currentUser?.id)}
 taskDay={taskDayStr}
 onLogged={async () => {
 // Las horas ya se registraron en el diálogo; ahora re-disparamos la transición.
 await api.patch(`/tasks/${taskId}`, { status: gateTarget });
 await loadTask();
 onUpdated?.();
 }}
 onEscape={async (reason) => {
 const res = await api.patch(`/tasks/${taskId}`, { status: gateTarget, closeWithoutHours: true, closeWithoutHoursReason: reason });
 setTask(res.data);
 onUpdated?.();
 await loadTask();
 toast.success('Tarea cerrada sin horas');
 }}
 />
 </div>
 );
}
