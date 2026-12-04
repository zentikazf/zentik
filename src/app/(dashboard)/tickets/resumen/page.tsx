'use client';

import { SoporteResumen } from '@/components/soporte/resumen/soporte-resumen';
import { SupportTier1Gate } from '@/components/soporte/resumen/support-tier1-gate';

/** Soporte › Resumen (S6): el reporte de soporte del cupo 1. */
export default function SoporteResumenPage() {
  return (
    <SupportTier1Gate>
      <SoporteResumen />
    </SupportTier1Gate>
  );
}
