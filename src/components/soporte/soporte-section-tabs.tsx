'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/hooks/use-permissions';
import { useBadgeStore } from '@/stores/use-badge-store';

const SECTIONS = [
  { value: 'resumen', label: 'Resumen', href: '/tickets/resumen' },
  { value: 'soporte', label: 'Soporte', href: '/tickets' },
  { value: 'horas', label: 'Horas del equipo', href: '/tickets/horas-equipo' },
] as const;

/**
 * Pestañas de la sección Soporte del cupo 1 (S2, S3): Resumen · Soporte · Horas del equipo. Sin `manage:projects`
 * no se muestran y el cupo 2 ve solo la bandeja. Esconderlas no protege nada: los datos los cuida el backend.
 */
export function SoporteSectionTabs({ active }: { active: 'resumen' | 'soporte' | 'horas' }) {
  const { hasPermission } = usePermissions();
  const ticketsCount = useBadgeStore((s) => s.ticketsCount);
  if (!hasPermission('manage:projects')) return null;

  return (
    <nav
      aria-label="Secciones de Soporte"
      className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-muted p-0.5"
    >
      {SECTIONS.map((section) => {
        const current = section.value === active;
        return (
          <Link
            key={section.value}
            href={section.href}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-medium transition-colors',
              'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
              current ? 'bg-background text-foreground shadow-none' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {section.label}
            {section.value === 'soporte' && ticketsCount > 0 && (
              <span className="rounded-full bg-warning px-1.5 text-[11px] font-semibold tabular-nums text-warning-foreground">
                {ticketsCount}
                <span className="sr-only"> abiertos</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
