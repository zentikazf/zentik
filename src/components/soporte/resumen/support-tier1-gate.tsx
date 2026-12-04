'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { usePermissions } from '@/hooks/use-permissions';
import { useOrg } from '@/providers/org-provider';

/**
 * Resumen y Horas del equipo son del cupo 1 (S3: `manage:projects`, el mismo permiso de los reportes). El resto
 * vuelve a la bandeja. Esto es solo la navegación: los datos los cuida el backend.
 */
export function SupportTier1Gate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { loading } = useAuth();
  const { orgId } = useOrg();
  const { hasPermission } = usePermissions();
  // Hasta tener la sesión y la org, el permiso todavía no se sabe: no se redirige ni se muestra nada.
  const ready = !loading && !!orgId;
  const allowed = hasPermission('manage:projects');

  useEffect(() => {
    if (ready && !allowed) router.replace('/tickets');
  }, [ready, allowed, router]);

  return ready && allowed ? <>{children}</> : null;
}
