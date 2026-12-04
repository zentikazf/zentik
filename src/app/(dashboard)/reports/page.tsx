'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { BarChart3, TrendingUp, Clock, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { usePermissions } from '@/hooks/use-permissions';
import { formatDuration } from '@/lib/utils';

export default function ReportsPage() {
 const router = useRouter();
 const { hasPermission } = usePermissions();

 // Cupo 1: Owner / PM / PO / Tech Lead — sus reportes viven en Soporte (S1): Resumen y Horas del equipo.
 const isManagerial = hasPermission('manage:projects');

 // Cupo 2 state (resumen personal + tiempo personal)
 const [personalData, setPersonalData] = useState<any>(null);
 const [timeReport, setTimeReport] = useState<any>(null);
 const [loadingPersonal, setLoadingPersonal] = useState(true);

 useEffect(() => {
 if (isManagerial) router.replace('/tickets/resumen');
 }, [isManagerial, router]);

 // Load resumen personal (solo Cupo 2)
 useEffect(() => {
 if (isManagerial) {
 setLoadingPersonal(false);
 return;
 }
 setLoadingPersonal(true);
 Promise.all([
 api.get('/users/me/reports/summary').catch(() => ({ data: null })),
 api.get('/users/me/time-report').catch(() => ({ data: null })),
 ]).then(([summary, time]) => {
 setPersonalData(summary.data);
 setTimeReport(time.data);
 }).finally(() => setLoadingPersonal(false));
 }, [isManagerial]);

 if (isManagerial) return null;

 // ── Render: Cupo 2 (Dev/QA/Designer) — solo resumen personal ──
 return (
 <div className="space-y-6">
 <div>
 <h1 className="text-[22px] font-semibold text-foreground">Mi resumen</h1>
 <p className="mt-1 text-sm text-muted-foreground">Mis tareas y tiempo registrado.</p>
 </div>

 {loadingPersonal ? (
 <div className="grid gap-4 md:grid-cols-4">
 {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl"/>)}
 </div>
 ) : (
 <>
 {personalData && (
 <div className="rounded-xl border border-border bg-card p-6">
 <h2 className="mb-5 text-lg font-semibold text-foreground">Productividad</h2>
 <div className="grid gap-4 md:grid-cols-4">
 <div className="rounded-xl bg-primary/10 p-4">
 <div className="flex items-center gap-2 mb-1">
 <CheckCircle2 className="h-4 w-4 text-primary"/>
 <p className="text-xs text-muted-foreground">Completadas</p>
 </div>
 <p className="text-2xl font-bold text-foreground">{personalData.tasksCompleted ?? 0}</p>
 </div>
 <div className="rounded-xl bg-warning/10 p-4">
 <div className="flex items-center gap-2 mb-1">
 <TrendingUp className="h-4 w-4 text-warning"/>
 <p className="text-xs text-muted-foreground">En progreso</p>
 </div>
 <p className="text-2xl font-bold text-foreground">{personalData.tasksInProgress ?? 0}</p>
 </div>
 <div className="rounded-xl bg-success/10 p-4">
 <div className="flex items-center gap-2 mb-1">
 <Clock className="h-4 w-4 text-success"/>
 <p className="text-xs text-muted-foreground">Tiempo registrado</p>
 </div>
 <p className="text-2xl font-bold text-foreground">{formatDuration(personalData.totalTimeLogged ?? 0)}</p>
 </div>
 <div className="rounded-xl bg-info/10 p-4">
 <div className="flex items-center gap-2 mb-1">
 <BarChart3 className="h-4 w-4 text-info"/>
 <p className="text-xs text-muted-foreground">Productividad</p>
 </div>
 <p className="text-2xl font-bold text-foreground">{personalData.productivityScore ?? personalData.completionRate ?? 0}%</p>
 </div>
 </div>
 </div>
 )}

 {timeReport && timeReport.byProject && Array.isArray(timeReport.byProject) && timeReport.byProject.length > 0 && (
 <div className="rounded-xl border border-border bg-card p-6">
 <h2 className="mb-4 text-lg font-semibold text-foreground">Tiempo por proyecto</h2>
 <div className="space-y-2">
 {timeReport.byProject.map((p: any, i: number) => (
 <div key={i} className="flex items-center justify-between rounded-xl border border-border p-3 text-sm">
 <span className="text-foreground">{p.projectName || p.project?.name || p.name}</span>
 <span className="font-medium text-primary">
 {formatDuration(p.totalDuration ?? p.minutes ?? (p.hours ? p.hours * 60 : 0))}
 </span>
 </div>
 ))}
 </div>
 </div>
 )}

 {!personalData && !timeReport && (
 <div className="flex flex-col items-center rounded-xl bg-card py-16 text-center border border-border">
 <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/50"/>
 <p className="text-muted-foreground">No hay datos disponibles todavía</p>
 </div>
 )}
 </>
 )}
 </div>
 );
}
