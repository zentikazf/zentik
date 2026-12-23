'use client';

import { ResumenBoardui } from '@/components/soporte/resumen-boardui/resumen-boardui';
import { SupportTier1Gate } from '@/components/soporte/resumen/support-tier1-gate';
// Estilos de la tele LG; solo aplican con `resumen-tv` en <html> (src/lib/tv-compat.ts).
import '@/styles/resumen-tv.css';

/** Soporte › Resumen con BoardUI, en su propia página. La actual (/tickets/resumen) queda igual. */
export default function SoporteResumenTvPage() {
  return (
    <SupportTier1Gate>
      <ResumenBoardui />
    </SupportTier1Gate>
  );
}
