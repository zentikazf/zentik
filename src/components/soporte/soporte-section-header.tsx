'use client';

import type { ReactNode } from 'react';
import { SoporteSectionTabs } from './soporte-section-tabs';

interface SoporteSectionHeaderProps {
  active: 'resumen' | 'soporte' | 'horas';
  /** Junto al título: "En vivo" en la bandeja, "Actualizado …" en el Resumen. */
  meta?: ReactNode;
  /** A la derecha: "Nuevo ticket" y lo de cada pestaña. */
  actions?: ReactNode;
}

/**
 * Encabezado de la sección Soporte: "Soporte" y las pestañas del cupo 1 debajo, con el mismo alto en Resumen, Soporte
 * y Horas del equipo para que las pestañas no se muevan al pasar de una a otra (boards Soporte y Main). Sin
 * `manage:projects` las pestañas no se pintan y queda solo la fila del título.
 */
export function SoporteSectionHeader({ active, meta, actions }: SoporteSectionHeaderProps) {
  return (
    // `div` y no `header`: en el cupo 2 va dentro del encabezado de la bandeja, y un `header` no puede tener otro.
    <div className="space-y-3">
      {/* min-h-9: el alto de "Nuevo ticket", también donde no hay acciones. */}
      <div className="flex min-h-9 flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold text-foreground">Soporte</h1>
        {meta}
        {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
      </div>
      <SoporteSectionTabs active={active} />
    </div>
  );
}
