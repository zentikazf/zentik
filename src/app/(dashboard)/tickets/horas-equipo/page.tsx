'use client';

import { TeamMonthlyReport } from '@/components/reports/team-monthly-report';
import { SoporteSectionHeader } from '@/components/soporte/soporte-section-header';
import { SupportTier1Gate } from '@/components/soporte/resumen/support-tier1-gate';

/** Soporte › Horas del equipo (S7): el reporte mensual del equipo, que antes estaba en Reportes. */
export default function HorasEquipoPage() {
  return (
    <SupportTier1Gate>
      <div className="space-y-6">
        <SoporteSectionHeader active="horas" />
        <TeamMonthlyReport />
      </div>
    </SupportTier1Gate>
  );
}
