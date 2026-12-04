'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { getCookie, setCookie } from '@/lib/cookies';
import {
  cookieQuery,
  parseFiltersFromSearchParams,
  serializeFilters,
  type TicketsFilters,
} from '@/lib/tickets-filters';

// Las funciones puras viven en `lib/tickets-filters.ts` (#80 C) y se reexportan acá: así no cambia ningún
// import y el runner de `tests/` las puede cargar (este archivo importa `next/navigation`).
export {
  parseFiltersFromSearchParams,
  serializeFilters,
  buildBackendQuery,
  emptyFilters,
  withoutCreatedPeriod,
  ACTIVE_STATUSES,
} from '@/lib/tickets-filters';
export type {
  StatusTab,
  AssignmentFilter,
  TicketCategoryType,
  SlaOutcome,
  OvershootBucket,
  SortBy,
  SortOrder,
  TicketsFilters,
} from '@/lib/tickets-filters';

// ─── Constantes ───────────────────────────────────────────────────────────

/** Cookie de la bandeja de hoy. */
export const TICKETS_COOKIE_KEY = 'zentikk.last_tickets_query';
/**
 * Cookie de la bandeja nueva de Soporte (#80 B1). Va aparte porque guarda filtros que la bandeja de hoy no muestra
 * (`ACTIVE`, `assignment`, `assigneeId` de los contadores): si las dos compartieran la cookie, apagar el
 * interruptor (R7.3) dejaría a la vieja con filtros invisibles. Solo la primera vez lee la de hoy (R1.3).
 */
export const INBOX_COOKIE_KEY = 'zentikk.last_tickets_query_v2';
const COOKIE_MAX_BYTES = 4096;
const COOKIE_PATH = '/tickets';
const COOKIE_DAYS = 30;

/**
 * Params del listing que NO son filtros pero viven en la misma URL.
 * Cuando el hook serializa los filtros, preserva estos params del searchParams
 * actual para no pisar el panel lateral ni el ticket seleccionado.
 */
const PRESERVED_PARAMS = ['ticket', 'panel'] as const;

// ─── Hook ─────────────────────────────────────────────────────────────────

/**
 * Hook senior que centraliza el manejo de filtros del listing /tickets.
 *
 * Source of truth: URL search params. Cada cambio se refleja en URL via
 * router.replace + persistencia en cookie para que la proxima visita
 * restaure el ultimo estado.
 *
 * Limites:
 * - Cookie max 4KB (sino se ignora silenciosamente).
 * - Cookie path=/tickets para no contaminar el resto de la app.
 * - Valores invalidos en URL/cookie se filtran a default sin romper.
 */
export function useTicketsFilters({ cookieKey = TICKETS_COOKIE_KEY }: { cookieKey?: string } = {}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // Solo restauramos cookie en la primera render (entry "limpio").
  const cookieRestoredRef = useRef(false);

  const filters = useMemo<TicketsFilters>(
    () => parseFiltersFromSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  /**
   * Clave serializada de los filtros (sin params de UI como ticket/panel).
   * Cambia ante CUALQUIER mutación de filtro (tab/search/sort/facets/reset).
   *
   * El consumidor (listado admin) la usa para RESETEAR `page=1` de forma
   * centralizada: un solo efecto keyed en `filtersKey` cubre todos los entry
   * points sin persistir `page` en la URL/cookie (AC4 #12: al restaurar filtros
   * siempre arranca en page 1, evita offset fuera de rango).
   */
  const filtersKey = useMemo(() => serializeFilters(filters).toString(), [filters]);

  /**
   * Aplica un patch a los filtros actuales y actualiza la URL + cookie.
   * Pasar `null` o `[]` para limpiar un campo.
   *
   * Preserva los params del listing que NO son filtros (ej. `ticket`, `panel`).
   */
  const applyFilters = useCallback(
    (patch: Partial<TicketsFilters>) => {
      const next: TicketsFilters = { ...filters, ...patch };
      const params = serializeFilters(next);

      // Restaurar params no-filtros del searchParams actual.
      for (const key of PRESERVED_PARAMS) {
        const value = searchParams.get(key);
        if (value !== null) params.set(key, value);
      }

      const qs = params.toString();

      router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });

      // Persist cookie solo con los filtros (sin params preservados).
      // El cookie restaura filtros, no estado UI (panel/ticket), ni el período de ingreso (`cookieQuery`).
      const filtersOnly = cookieQuery(next);
      if (filtersOnly.length <= COOKIE_MAX_BYTES) {
        setCookie(cookieKey, filtersOnly, COOKIE_DAYS, { path: COOKIE_PATH });
      }
    },
    [filters, pathname, router, searchParams, cookieKey],
  );

  /**
   * Limpia todos los filtros (vuelve a estado default).
   * Preserva params no-filtros del listing.
   */
  const resetFilters = useCallback(() => {
    const params = new URLSearchParams();
    for (const key of PRESERVED_PARAMS) {
      const value = searchParams.get(key);
      if (value !== null) params.set(key, value);
    }
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
    setCookie(cookieKey, '', COOKIE_DAYS, { path: COOKIE_PATH });
  }, [pathname, router, searchParams, cookieKey]);

  // Effect: en la primera carga, si la URL viene vacia y existe cookie,
  // restaurar el ultimo query string guardado.
  useEffect(() => {
    if (cookieRestoredRef.current) return;
    cookieRestoredRef.current = true;

    if (searchParams.toString() !== '') return;

    // La propia; si no existe todavía (bandeja nueva por primera vez), la de la bandeja de hoy (R1.3).
    const own = getCookie(cookieKey);
    const saved = own === null && cookieKey !== TICKETS_COOKIE_KEY ? getCookie(TICKETS_COOKIE_KEY) : own;
    if (!saved || saved.length > COOKIE_MAX_BYTES) return;

    try {
      const trimmed = saved.trim();
      if (trimmed.length === 0) return;
      // Sanity check: que parsee como URLSearchParams valido
      const parsed = new URLSearchParams(trimmed);
      // #43: ?status=CLOSED («Cancelados») volvió a ser un tab válido — ya no se degrada.
      const cleanedQs = parsed.toString();
      if (cleanedQs.length === 0) return;
      router.replace(`${pathname}?${cleanedQs}`, { scroll: false });
    } catch {
      // cookie corrupta → ignorar
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { filters, filtersKey, applyFilters, resetFilters };
}
