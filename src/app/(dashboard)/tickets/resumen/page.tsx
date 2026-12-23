'use client';

import { SoporteResumen } from '@/components/soporte/resumen/soporte-resumen';
import { SupportTier1Gate } from '@/components/soporte/resumen/support-tier1-gate';
// Estilos del Resumen en la tele LG; solo aplican con `resumen-tv` en <html> (src/lib/tv-compat.ts).
import '@/styles/resumen-tv.css';

/** Soporte › Resumen (S6): el reporte de soporte del cupo 1. */
export default function SoporteResumenPage() {
  return (
    <SupportTier1Gate>
      <SoporteResumen />
    </SupportTier1Gate>
  );
}
