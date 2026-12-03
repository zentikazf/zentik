'use client';

import LegacyTicketsPage from '@/app/(dashboard)/tickets/_legacy/legacy-tickets-page';

/**
 * Bandeja nueva de Soporte (#80). Por ahora muestra la de hoy: la nueva llega en el bloque F, detrás del
 * interruptor `NEXT_PUBLIC_SOPORTE_ZENTIK_UI`.
 */
export function SoporteInbox() {
  return <LegacyTicketsPage />;
}
