'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api-client';
import { useOrg } from '@/providers/org-provider';
import type { OrgMember } from '@/components/tickets/use-ticket-actions';

/**
 * Los asesores de la org: los miembros del equipo, sin los usuarios de los clientes (`excludeRole=Cliente`, como
 * Equipo). Es la lista del select "Asesor" del Resumen y de la bandeja, así las dos ofrecen las mismas personas.
 * Se pide una vez por org, la primera vez que `enabled` es `true`; si falla, se vuelve a pedir la próxima vez.
 */
export function useStaffMembers(enabled = true): OrgMember[] {
  const { orgId } = useOrg();
  const [loaded, setLoaded] = useState<{ orgId: string; members: OrgMember[] } | null>(null);
  const loadedOrg = loaded?.orgId;

  useEffect(() => {
    if (!enabled || !orgId || loadedOrg === orgId) return;
    // Si cambia la org antes de que llegue la respuesta, la vieja no pisa a la nueva.
    let stale = false;
    api
      .get<OrgMember[] | { data?: OrgMember[] }>(`/organizations/${orgId}/members?excludeRole=Cliente`)
      .then((res) => {
        if (!stale) setLoaded({ orgId, members: Array.isArray(res.data) ? res.data : (res.data?.data ?? []) });
      })
      .catch(() => {
        // Sin la lista, el select queda solo con "Todos".
      });
    return () => {
      stale = true;
    };
  }, [enabled, orgId, loadedOrg]);

  return loaded && loaded.orgId === orgId ? loaded.members : [];
}
