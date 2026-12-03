'use client';

import LegacyTicketsPage from './_legacy/legacy-tickets-page';
import { SoporteInbox } from '@/components/soporte/soporte-inbox';

/**
 * #80 D11: interruptor de build. En `true` se ve la bandeja nueva de Soporte; sin la variable o en `false`, la
 * de hoy, intacta en `_legacy/`. Misma ruta, mismos enlaces (`/tickets/<id>`, kanban, dashboard) y misma
 * cookie de filtros. Next lo fija al compilar: cambiarlo pide redesplegar el front. Volver atrás es ponerlo en
 * `false` (R7.3). La bandeja vieja y el interruptor se borran en J, con el OK del dueño (R7.4).
 */
const SOPORTE_ZENTIK_UI = process.env.NEXT_PUBLIC_SOPORTE_ZENTIK_UI === 'true';

export default function TicketsPage() {
  return SOPORTE_ZENTIK_UI ? <SoporteInbox /> : <LegacyTicketsPage />;
}
