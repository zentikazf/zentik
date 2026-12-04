'use client';

import { useEffect, useState, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
 Tooltip,
 TooltipContent,
 TooltipProvider,
 TooltipTrigger,
} from '@/components/ui/tooltip';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Info, BarChart3 } from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { useOrg } from '@/providers/org-provider';
import { toast } from '@/hooks/use-toast';
import { formatHours, getInitials } from '@/lib/utils';

// Reporte mensual del equipo (Cupo 1). Salió tal cual de `/reports` y ahora vive en Soporte › Horas del equipo
// (S7). Mismo texto, mismo comportamiento y mismo endpoint.

interface TeamMonthlyItem {
 userId: string;
 name: string;
 image?: string;
 role?: string | null;
 completedTasks: number;
 totalSeconds: number;
 hours: number;
 avgDaysPerTask: number;
 onTimeTasks: number;
 performancePct: number | null;
}

// Format YYYY-MM → "Mayo 2026"
function formatMonthLabel(monthYM: string): string {
 const [y, m] = monthYM.split('-').map(Number);
 const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
 return `${months[m - 1]} ${y}`;
}

// Build last 12 months as YYYY-MM
function buildMonthOptions(): string[] {
 const options: string[] = [];
 const now = new Date();
 for (let i = 0; i < 12; i++) {
 const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
 options.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
 }
 return options;
}

export function TeamMonthlyReport() {
 const { orgId } = useOrg();

 const monthOptions = useMemo(() => buildMonthOptions(), []);
 const [selectedMonth, setSelectedMonth] = useState(monthOptions[0]);

 const [teamData, setTeamData] = useState<{ month: string; items: TeamMonthlyItem[] } | null>(null);
 const [loadingTeam, setLoadingTeam] = useState(true);

 // Load reporte mensual del equipo. Quien la monta ya verificó el Cupo 1 (`manage:projects`).
 useEffect(() => {
 if (!orgId) {
 setLoadingTeam(false);
 return;
 }
 setLoadingTeam(true);
 api.get(`/organizations/${orgId}/reports/team-monthly?month=${selectedMonth}`)
 .then((res) => setTeamData(res.data as { month: string; items: TeamMonthlyItem[] }))
 .catch((err) => {
 if (err instanceof ApiError) toast.error('Error', err.message);
 setTeamData(null);
 })
 .finally(() => setLoadingTeam(false));
 }, [orgId, selectedMonth]);

 return (
 <TooltipProvider delayDuration={100}>
 <div className="space-y-6">
 <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
 <div>
 <h2 className="text-[22px] font-semibold text-foreground">Reporte mensual del equipo</h2>
 <p className="mt-1 text-sm text-muted-foreground">
 Resumen de productividad por miembro. Cambia el mes para ver historico.
 </p>
 </div>
 <select
 value={selectedMonth}
 onChange={(e) => setSelectedMonth(e.target.value)}
 className="h-10 rounded-xl border border-input bg-transparent px-3 text-sm w-56"
 >
 {monthOptions.map((m) => (
 <option key={m} value={m}>{formatMonthLabel(m)}</option>
 ))}
 </select>
 </div>

 <div className="rounded-xl border border-border bg-card overflow-hidden">
 {loadingTeam ? (
 <div className="p-6 space-y-3">
 {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg"/>)}
 </div>
 ) : !teamData || teamData.items.length === 0 ? (
 <div className="flex flex-col items-center py-16 text-center">
 <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/50"/>
 <p className="text-muted-foreground">No hay datos para {formatMonthLabel(selectedMonth)}</p>
 </div>
 ) : (
 <div className="overflow-x-auto">
 <table className="w-full text-sm">
 <thead className="bg-muted/50 border-b border-border">
 <tr className="text-left text-xs text-muted-foreground">
 <th className="px-5 py-3 font-medium">Miembro</th>
 <th className="px-5 py-3 font-medium text-right">Completadas</th>
 <th className="px-5 py-3 font-medium text-right">Horas</th>
 <th className="px-5 py-3 font-medium text-right">Prom. Días/Tarea</th>
 <th className="px-5 py-3 font-medium text-right">
 <span className="inline-flex items-center gap-1.5">
 Rendimiento
 <Tooltip>
 <TooltipTrigger asChild>
 <button type="button" className="text-muted-foreground/70 hover:text-foreground">
 <Info className="h-3 w-3"/>
 </button>
 </TooltipTrigger>
 <TooltipContent side="top" align="end" className="max-w-xs text-[11px]">
 % de tareas entregadas a tiempo. Se calcula como tareas completadas
 antes o en su fecha límite ÷ total de completadas en el mes.
 </TooltipContent>
 </Tooltip>
 </span>
 </th>
 </tr>
 </thead>
 <tbody className="divide-y divide-border">
 {teamData.items.map((m) => (
 <tr key={m.userId} className="hover:bg-muted/30 transition-colors">
 <td className="px-5 py-3.5">
 <div className="flex items-center gap-2.5">
 <Avatar className="h-7 w-7">
 <AvatarImage src={m.image} />
 <AvatarFallback className="text-[10px] bg-primary/15 text-primary">{getInitials(m.name)}</AvatarFallback>
 </Avatar>
 <div className="min-w-0">
 <p className="text-sm font-medium text-foreground truncate">{m.name}</p>
 {m.role && <p className="text-[10px] text-muted-foreground">{m.role}</p>}
 </div>
 </div>
 </td>
 <td className="px-5 py-3.5 text-right text-foreground font-medium">{m.completedTasks}</td>
 <td className="px-5 py-3.5 text-right text-foreground font-medium">{formatHours(m.hours)}</td>
 <td className="px-5 py-3.5 text-right text-muted-foreground">
 {m.avgDaysPerTask > 0 ? `${m.avgDaysPerTask}d` : '—'}
 </td>
 <td className="px-5 py-3.5 text-right">
 {m.performancePct !== null ? (
 <span className={`font-semibold ${m.performancePct >= 80 ? 'text-success' : m.performancePct >= 60 ? 'text-warning' : 'text-destructive'}`}>
 {m.performancePct}%
 </span>
 ) : (
 <span className="text-muted-foreground">—</span>
 )}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 )}
 </div>

 <p className="text-[11px] text-muted-foreground italic px-1">
 Vista exclusiva para roles gerenciales (Cupo 1). Los datos se actualizan en tiempo real
 con los registros de tiempo confirmados.
 </p>
 </div>
 </TooltipProvider>
 );
}
