'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import {
  Building,
  ArrowLeft,
  Clock,
  Plus,
  Trash2,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  Pencil,
  Lock,
  DollarSign,
  CalendarRange,
  Info,
  X,
  Receipt,
  CheckCircle2,
  Circle,
  type LucideIcon,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { useOrg } from '@/providers/org-provider';
import { usePermissions } from '@/hooks/use-permissions';
import { toast } from '@/hooks/use-toast';
import { formatCurrency, cn, formatHours } from '@/lib/utils';
import { monthKeyOf, monthLabelEs, rowDateShort, dayKeyOf } from '@/lib/hours-month';
// #72 A4.1 — El MISMO componente que usa el portal. Se comparte el componente, no los numeros:
// cada pantalla trae los suyos y miden cosas distintas a proposito.
import { BucketCard } from '@/components/client-billing/bucket-card';
import { CYCLE_STATUS_CONFIG, formatPeriodLabel, type CycleStatus } from '@/components/client-billing/types';

interface HoursTransaction {
  id: string;
  type: string;
  hours: number;
  note: string | null;
  createdAt: string;
  // Fecha REAL de trabajo (la que se anota al cargar la hora) y, desde H8a, la que corta la
  // facturación. Es NULL por diseño en las PURCHASE (una compra de horas no tiene día trabajado),
  // por eso toda la pantalla usa la "fecha efectiva" = workedOn con fallback a createdAt.
  // El dato ya viajaba del backend; acá solo faltaba declararlo, y por eso el staff venía
  // mostrando createdAt (fecha de CARGA) mientras el portal del cliente mostraba workedOn.
  workedOn: string | null;
  priceAmount: string | null;
  priceRate: string | null;
  priceCurrency: string | null;
  billedCycleId: string | null;
  // H9b: si NO es null, esta fila es la ESPEJO que generó una nota de crédito con devolución de
  // horas a facturable. La espejo repite type, hours, priceAmount y workedOn del original, y el
  // original NO se borra: las dos caen en el mismo mes aunque el cupo se movió UNA sola vez. Se
  // muestran las dos (el ledger tiene que ser auditable) pero sólo una suma en los totales.
  rebilledFromTransactionId: string | null;
  // #72 A3.1 — El estado de facturacion REAL de la fila, resuelto en el backend mirando el ESTADO
  // DEL CICLO y no su mera existencia. Reemplaza a `if (billedCycleId)`, que #62 declaro mentiroso:
  // un movimiento estampado en un BORRADOR tiene ciclo y no se le cobro a nadie.
  // Opcional por la ventana de deploy (Vercel sube antes que Railway) — ver `billingStateOf`.
  billingState?: BillingState;
  // #72 C: `ticket` viene por la relacion inversa (`Ticket.taskId @unique` -> `Task.ticket`) y es
  // OPCIONAL de verdad: una tarea PROJECT nunca fue un ticket. El id de la TAREA no sirve para armar
  // `/tickets/[ticketId]`, por eso el backend manda este.
  task?: { id: string; title: string; type?: 'SUPPORT' | 'PROJECT' | null; project?: { id: string; name: string }; ticket?: { id: string } | null } | null;
}

// #72 A3.2 — 🔴 Union CERRADA de TRES valores, la misma que tipa el portal. Si el backend
// empezara a mandar un cuarto, NO romperia el build: romperia el badge en produccion, en silencio.
// Por eso el backend tiene un test que fija que un ciclo DRAFT sigue devolviendo 'PENDING'.
type BillingState = 'PENDING' | 'INVOICED' | 'PAID';

/** Una factura que compone una card. El `amount` es lo que sale DE ESTAS HORAS, no el total del
 *  documento: es lo que hace que las filas SUMEN la card que las contiene. */
interface StaffBucketInvoice {
  id: string;
  invoiceNumber: string;
  kind: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  cutoffDate: string | null;
  currency: string;
  date: string | null;
  hours: number;
  amount: string;
  creditedAmount: string;
  creditedTotal: string;
  taxMode?: string | null;
}

interface HoursBilling {
  // El modo de IVA de Pendiente sale del CLIENTE (todavia no hay documento emitido); el de cada
  // factura, del ciclo que lo estampo. Son dos origenes distintos a proposito (#63).
  pending: { amount: string; taxMode?: string | null };
  invoiced: { amount: string; invoices: StaffBucketInvoice[] };
  paid: { amount: string; invoices: StaffBucketInvoice[] };
}

interface HoursSummary {
  contractedHours: number;
  usedHours: number;
  loanedHours: number;
  availableHours: number;
  developmentHourlyRate: number | null;
  supportHourlyRate: number | null;
  currency: string;
  totalAmount: number;
  // #72 A4.3 — OPCIONAL por la ventana de deploy: Vercel puede desplegar antes que Railway. Sin
  // esto la pantalla se cae a la card "Total facturable (historico)" de siempre en vez de quedarse
  // sin ningun numero de plata durante esa ventana.
  billing?: HoursBilling;
  transactions: HoursTransaction[];
  transactionsTotal: number;
  page: number;
  limit: number;
}

interface ClientHeader {
  id: string;
  name: string;
  email?: string;
  contractedHours: number;
  usedHours: number;
}

// Las cards por mes agrupan EN EL CLIENTE, así que necesitan el ledger completo en una sola
// respuesta: agrupar sobre una página parcial daría totales que mienten (la card mostraría solo
// la porción del mes que cayó en esa página). El backend capea el limit en 500 — si algún cliente
// se acercara a ese techo hay que pasar a paginación POR MES agrupada en SQL, no subir el número.
//
// OJO: esto es lo que la pantalla PIDE, NO el techo. El techo real vive en el backend
// (`HOURS_SUMMARY_MAX_LIMIT` en client.service.ts) y capea este pedido: subir este número acá no
// sube el techo, solo pide de más. Por eso el umbral de aviso NO se deriva de esta constante
// (ver `umbralDeAviso` abajo).
const HOURS_FETCH_LIMIT = 500;

// #56: umbral de aviso preventivo (80%). Se DERIVA del techo, nunca es un literal suelto: si el
// techo se mueve, el umbral lo sigue solo. La entrada es el `limit` EFECTIVO que devuelve la
// respuesta — el backend ya lo capeó contra su propio techo — y no `HOURS_FETCH_LIMIT`, que es
// apenas lo que esta pantalla pide. Derivarlo del pedido dejaba un hueco silencioso: subiendo solo
// `HOURS_FETCH_LIMIT` a 2000 el backend igual devuelve 500, un cliente con 450 movimientos no
// trunca (450 filas de 450) y el umbral pasa a 1600, así que el aviso NO aparece estando al 90%
// del techo real. Con el limit de la RESPUESTA, el umbral sigue al techo aunque alguien toque el
// pedido.
const umbralDeAviso = (techoEfectivo: number) => Math.floor(techoEfectivo * 0.8);

// #72 A3.1 — El estado de facturacion de una fila. Mismo fallback que el portal: si el backend
// todavia no lo manda —front desplegado antes que el backend— se cae a lo que la pantalla hacia
// hasta hoy (tener ciclo = facturado). Es el comportamiento previo, con su bug del borrador
// incluido, y dura lo que dura el deploy; inventar un estado seria peor.
const billingStateOf = (tx: HoursTransaction): BillingState =>
  tx.billingState ?? (tx.billedCycleId ? 'INVOICED' : 'PENDING');

// ¿Esta fila participa del circuito de facturacion de soporte? Decide UNICAMENTE si se pinta el
// badge, nunca cuanta plata hay: eso lo calcula el backend.
//
// Sin este filtro el badge volveria a contradecir a las cards, que es el bug que este bloque vino
// a cerrar: una fila PROJECT con precio y sin ciclo diria "Pendiente" mientras la card de
// Pendiente —que solo cuenta SUPPORT, igual que el boton de facturar— no la suma. Una fila fuera
// del circuito no lleva badge: la ausencia es el mensaje.
const enCircuitoDeFacturacion = (tx: HoursTransaction): boolean => {
  if (tx.priceAmount == null || (tx.type !== 'USAGE' && tx.type !== 'LOAN')) return false;
  // Ya estampada: esta adentro de una factura, sea cual sea su tarea.
  if (tx.billedCycleId) return true;
  // Sin estampar: solo entra si el flujo de facturacion podria tomarla.
  return tx.task?.type === 'SUPPORT' && tx.workedOn != null;
};

// Clases de la etiqueta de estado de una factura, por variante de `CYCLE_STATUS_CONFIG`.
const CYCLE_TAG_CLASS: Record<'muted' | 'info' | 'success' | 'destructive', string> = {
  muted: 'bg-muted text-muted-foreground',
  info: 'bg-info/15 text-info',
  success: 'bg-success/15 text-success',
  destructive: 'bg-destructive/15 text-destructive',
};

type MovementFilter = 'ACUMULADAS' | 'DESCUENTO' | null;

const MOVEMENT_FILTERS: { label: string; value: MovementFilter }[] = [
  { label: 'Todas', value: null },
  { label: 'Acumuladas', value: 'ACUMULADAS' },
  { label: 'Descuento', value: 'DESCUENTO' },
];

const TYPE_LABELS: Record<string, { label: string; color: string; icon: LucideIcon }> = {
  PURCHASE: { label: 'Compra', color: 'text-success', icon: ArrowUpRight },
  USAGE: { label: 'Uso', color: 'text-primary', icon: ArrowDownRight },
  LOAN: { label: 'Prestamo', color: 'text-warning', icon: AlertTriangle },
  REFUND: { label: 'Reembolso', color: 'text-info', icon: ArrowUpRight },
  INTERNAL: { label: 'Interno', color: 'text-muted-foreground', icon: Clock },
};

// SIGNO DE LA FILA: qué carácter se pinta al lado de las horas. INTERNAL se pinta con "−" porque
// es tiempo consumido por el equipo. Esto NO define en qué total del header entra el movimiento.
const esCredito = (type: string) => type === 'PURCHASE' || type === 'REFUND';

// BUCKET DEL HEADER: qué mueve realmente el CUPO del cliente, que es lo que el header afirma.
// Deliberadamente separado del signo de la fila, porque son dos preguntas distintas:
//  - "acumuladas" = PURCHASE|REFUND y "descuento" = USAGE|LOAN son los buckets del backend
//    (MOVEMENT_BUCKETS en client.service.ts) — los mismos que aplican las píldoras de filtro.
//  - INTERNAL no pertenece a ninguno: `recordHoursUsage` crea la fila sin tocar `usedHours` ni
//    `loanedHours` y sin precio. Meterlo en "descuento" hacía que la card afirmara un consumo de
//    cupo que nunca ocurrió, y que el MISMO mes mostrara un número con "Todas" y otro con
//    "Descuento". Va como tercer número neutro y explícito ("internas").
type HeaderBucket = 'ACUMULADA' | 'DESCUENTO' | 'INTERNA';
const bucketDeHeader = (type: string): HeaderBucket => {
  if (type === 'PURCHASE' || type === 'REFUND') return 'ACUMULADA';
  if (type === 'USAGE' || type === 'LOAN') return 'DESCUENTO';
  return 'INTERNA';
};

// Las horas se persisten con 4 decimales (`parseFloat((durationMinutes / 60).toFixed(4))`) pero cada
// fila se muestra con 2. El header acumula sobre el valor YA redondeado para que sea literalmente la
// suma de las celdas visibles: tres cargas de 25' (0.4167 c/u) se ven como −0.42h y el header dice
// −1.26h, no −1.25h.
//
// Se redondea con `toFixed(2)` y NO con `Math.round(n * 100) / 100`: la celda pinta
// `tx.hours.toFixed(2)`, y los dos métodos difieren cuando el 3er decimal es 5 (multiplicar por 100
// arrastra error de punto flotante hacia arriba mientras `toFixed` lee el double hacia abajo: 2.505
// da 2.51 contra 2.50). Por el camino automático no pasa —los time entries dan minutos enteros— pero
// la carga MANUAL acepta cualquier decimal. Usar la MISMA función que pinta la celda hace que el
// header cuadre por construcción, no por aproximación.
const r2 = (n: number) => Number(n.toFixed(2));

// Hermano de `r2` para la columna COSTO, que es la otra mitad del header y sufría exactamente el
// mismo problema: el header acumulaba `Number(tx.priceAmount)` CRUDO y formateaba UNA sola vez al
// final, mientras cada celda formatea (y por lo tanto redondea) individualmente. `formatCurrency`
// fuerza `maximumFractionDigits: 0` para TODA moneda (ver src/lib/utils.ts), así que cada fila ya se
// ve redondeada a entero antes de que el usuario pueda sumarla con la vista: tres filas de 18751.5 Gs
// se pintan "Gs. 18.752" c/u (suma visible 56.256) contra un header que decía "Gs. 56.255". En
// guaraníes el desvío es de unos pocos; en USD deja de ser cosmético (tres filas de 16.67 pintan
// "USD 17" c/u ⇒ 51 visible contra un header de "USD 50", y un mes de 20 filas se va 10 USD).
//
// `Math.round` coincide BYTE A BYTE con lo que pinta la celda: Intl redondea con halfExpand y
// `priceAmount` es siempre >= 0, así que half-up y half-away-from-zero son la misma cosa acá. Igual
// que con `r2`, el header cuadra por construcción y no por aproximación.
//
// CONSECUENCIA ACEPTADA: esto puede separar el header de la card del KPI "Total facturable" del
// cartel de arriba en unos pocos guaraníes. Está bien, porque son DOS PROMESAS DISTINTAS: el cartel
// ya está rotulado como histórico y no filtrado (lo calcula el backend sobre todo el ledger, sin
// pasar por estas celdas), mientras que el header de la card promete cuadrar con SUS filas visibles.
// Cuando las dos promesas chocan, manda la regla anti-mentira de la card.
const rMoneda = (n: number) => Math.round(n);

interface MonthGroup {
  key: string;
  txs: HoursTransaction[];
  creditos: number;
  debitos: number;
  internas: number;
  // Cuántas de las filas de `txs` son ESPEJO de una nota de crédito: se renderizan pero NO entran en
  // ningún total de arriba. El header lo declara para no invitar a leer "estos N registros producen
  // estos números" cuando algunos no producen ninguno.
  espejos: number;
  // Costo desglosado POR MONEDA: `priceCurrency` queda congelada por fila y la moneda del cliente es
  // editable, así que un mes puede mezclar monedas y no existe un único importe honesto.
  costos: [string, number][];
}

// #72 A4.5 — Las facturas que COMPONEN una card. En staff enlazan al detalle INTERNO
// (`/clients/:id/facturacion/:cycleId`), no al portal: el borrador ni siquiera existe del lado del
// cliente, y el staff necesita llegar a la factura para enviarla, cobrarla o anularla.
function StaffBucketInvoices({
  clientId,
  title,
  invoices,
  currency,
}: {
  clientId: string;
  title: string;
  invoices: StaffBucketInvoice[];
  currency: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card animate-fade-in">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-foreground">{title}</p>
        <p className="text-[11px] text-muted-foreground">
          {invoices.length} {invoices.length === 1 ? 'factura' : 'facturas'}
        </p>
      </div>
      <ul className="divide-y divide-border">
        {invoices.map((inv) => {
          // Un estado que esta config todavía no conoce no rompe la fila: se muestra crudo.
          const conf = CYCLE_STATUS_CONFIG[inv.status as CycleStatus];
          return (
            <li key={inv.id}>
              <Link
                href={`/clients/${clientId}/facturacion/${inv.id}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 transition-colors hover:bg-muted/30"
              >
                <span className="font-mono text-sm font-medium text-foreground">{inv.invoiceNumber}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    conf ? CYCLE_TAG_CLASS[conf.variant] : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {conf?.label ?? inv.status}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {formatPeriodLabel(inv.periodStart.slice(0, 7))}
                  {inv.hours > 0 && ` · ${formatHours(inv.hours)}`}
                </span>
                <span className="ml-auto font-mono text-sm font-semibold text-foreground">
                  {formatCurrency(inv.amount, inv.currency || currency)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function ClientTiempoPage() {
  const { clientId } = useParams<{ clientId: string }>();
  const { orgId } = useOrg();
  const { hasPermission } = usePermissions();
  const canEditHours = hasPermission('manage:projects');

  const [client, setClient] = useState<ClientHeader | null>(null);
  const [hours, setHours] = useState<HoursSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingHours, setLoadingHours] = useState(false);
  const [movementFilter, setMovementFilter] = useState<MovementFilter>(null);

  // Rango de fechas (client-side, sobre la fecha efectiva). Convive con el filtro de movimiento,
  // que es SERVER-SIDE (re-fetch con ?movement=): los dos pueden estar activos a la vez.
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Meses desplegados del acordeón.
  // #72 A — cuál de las tres cards está abierta (una a la vez). "Pendiente" no se abre: todavía
  // no existe ninguna factura, y su detalle ya es el ledger de esta misma pantalla.
  const [openBucket, setOpenBucket] = useState<'invoiced' | 'paid' | null>(null);

  const [openMonths, setOpenMonths] = useState<Set<string>>(new Set());

  // Add hours dialog
  const [showAddHours, setShowAddHours] = useState(false);
  const [hoursForm, setHoursForm] = useState({ hours: '', note: '' });
  const [savingHours, setSavingHours] = useState(false);

  // Delete hours transaction
  // `esEspejo` viaja en el state porque el borrado del backend es ASIMÉTRICO (#54): la fila espejo
  // de una NC se borra con soft-delete + auditoría y NO revierte el cupo del cliente (nunca lo movió),
  // mientras que el resto de las filas sí lo revierten. Sin este dato el diálogo no puede bifurcar
  // los textos y le prometería al admin una reversión de horas que no va a ocurrir.
  const [deleteTxConfirm, setDeleteTxConfirm] = useState<{ id: string; type: string; hours: number; note: string | null; esEspejo: boolean } | null>(null);
  const [deleteTxReason, setDeleteTxReason] = useState('');
  const [deletingTx, setDeletingTx] = useState(false);

  // Edit hours transaction (solo USAGE/LOAN, gateado por manage:projects)
  const [editTxConfirm, setEditTxConfirm] = useState<HoursTransaction | null>(null);
  const [editTxHours, setEditTxHours] = useState('');
  const [editTxRate, setEditTxRate] = useState('');
  const [editingTx, setEditingTx] = useState(false);

  const loadClient = useCallback(async () => {
    if (!orgId || !clientId) return;
    try {
      const res = await api.get<ClientHeader>(`/organizations/${orgId}/clients/${clientId}`);
      setClient(res.data);
    } catch {
      toast.error('Error', 'No se pudo cargar el cliente');
    } finally {
      setLoading(false);
    }
  }, [orgId, clientId]);

  const loadHours = useCallback(
    async (movement: MovementFilter) => {
      if (!orgId || !clientId) return;
      setLoadingHours(true);
      try {
        // Sin `page`: se pide el ledger completo de una y el corte por mes lo hace la UI.
        const qs = new URLSearchParams({ limit: String(HOURS_FETCH_LIMIT) });
        if (movement) qs.set('movement', movement);
        const res = await api.get<HoursSummary>(
          `/organizations/${orgId}/clients/${clientId}/hours?${qs.toString()}`,
        );
        setHours(res.data);
      } catch {
        toast.error('Error', 'No se pudieron cargar las horas');
      } finally {
        setLoadingHours(false);
      }
    },
    [orgId, clientId],
  );

  useEffect(() => {
    if (orgId && clientId) {
      loadClient();
      loadHours(movementFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, clientId]);

  const allTxs = useMemo(() => hours?.transactions ?? [], [hours]);
  const currency = hours?.currency ?? 'PYG';

  // Defensa en profundidad: hoy el limit de 500 cubre de sobra el ledger de cualquier cliente, así
  // que esto no se activa. Si algún día se activara, la UI tiene que DECIRLO en vez de mostrar
  // callada un mes al que le faltan filas.
  //
  // El aviso es GLOBAL a propósito, no un badge en "el mes parcial": el backend trunca por
  // `createdAt` desc (fecha de CARGA) pero la agrupación es por fecha EFECTIVA (`workedOn`). Una
  // carga retroactiva (workedOn viejo, createdAt reciente) hace que el mes más antiguo recibido
  // esté COMPLETO mientras el mes realmente cortado queda sin marcar — señalar el mes equivocado es
  // peor que no señalar ninguno. Bajo truncado, ningún total mensual es confiable.
  const truncated = hours != null && hours.transactionsTotal > allTxs.length;

  // Techo REAL de la respuesta: el backend capea el `limit` pedido contra `HOURS_SUMMARY_MAX_LIMIT`
  // y devuelve el valor ya capeado. La constante local queda SOLO como fallback defensivo por si la
  // respuesta no lo trae (o trae algo no usable), nunca como fuente del umbral.
  const techoEfectivo =
    typeof hours?.limit === 'number' && hours.limit > 0 ? hours.limit : HOURS_FETCH_LIMIT;

  // #56: aviso PREVENTIVO — todavía funciona todo y los totales son correctos, pero el ledger de
  // este cliente se está acercando al techo. Es EXCLUYENTE con el de truncado: bajo truncado ya se
  // está perdiendo información, ese aviso es más grave y este sería ruido al lado.
  //
  // `transactionsTotal` es el conteo DE ESTA VISTA: con una píldora de movimiento activa el backend
  // cuenta con el mismo `where.type` que filtra las filas, así que no es "lo que tiene el cliente"
  // sino lo que tiene el bucket elegido. Por eso el aviso se redacta en términos de la vista. NO se
  // pide un conteo total aparte a propósito: sería una query extra en el camino caliente de una
  // pantalla que se abre para facturar, y el aviso igual cumple su función (sin filtro —el estado
  // por defecto al abrir— la vista ES el ledger completo).
  const nearCeiling =
    hours != null && !truncated && hours.transactionsTotal > umbralDeAviso(techoEfectivo);

  const rangeActive = dateFrom !== '' || dateTo !== '';

  // Filtro de rango sobre la FECHA EFECTIVA. Los inputs son date-only, por eso se compara la clave
  // 'YYYY-MM-DD' como string: construir un Date desde un ISO con hora y compararlo contra un
  // date-only corre un día según la zona horaria.
  const filteredTxs = useMemo(() => {
    if (!rangeActive) return allTxs;
    return allTxs.filter((tx) => {
      const d = dayKeyOf(tx);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [allTxs, dateFrom, dateTo, rangeActive]);

  // Agrupación por mes de fecha efectiva + totales de cada card.
  //
  // REGLA ANTI-MENTIRA: todo número del header sale de `filteredTxs`, o sea de las filas que el
  // usuario ve al desplegar esa card. Con un rango activo el header refleja lo filtrado, no el mes
  // completo. Un header que no cuadra con sus filas es un bug grave acá.
  //
  // La regla tiene DOS excepciones deliberadas, y las dos se DECLARAN en la UI (no se aplican en
  // silencio, porque excluir callado miente igual que duplicar):
  //  1. las filas ESPEJO de H9b no suman en ningún total → el contador de registros dice cuántas
  //     hay, la card lleva un chip visible sin desplegar y las celdas Horas/Costo van tachadas;
  //  2. el costo sólo acumula el bucket DESCUENTO (ver abajo) → lo dice la leyenda de cierre.
  const months = useMemo<MonthGroup[]>(() => {
    const map = new Map<string, HoursTransaction[]>();
    for (const tx of filteredTxs) {
      const k = monthKeyOf(tx);
      const arr = map.get(k);
      if (arr) arr.push(tx);
      else map.set(k, [tx]);
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0])) // meses desc: el más reciente primero
      .map(([key, txs]) => {
        // El backend ordena por createdAt desc (no puede ordenar por workedOn sin comerse las
        // PURCHASE, que lo tienen NULL); el orden por fecha efectiva se hace acá.
        const ordenadas = [...txs].sort(
          (a, b) => dayKeyOf(b).localeCompare(dayKeyOf(a)) || b.createdAt.localeCompare(a.createdAt),
        );
        // Acumuladas / descuento / internas van SEPARADOS a propósito: en esta pantalla conviven
        // compras y reembolsos (suman cupo) con usos y préstamos (lo restan) y con tiempo interno
        // (que no mueve cupo). Un único neto sería engañoso — el portal no tiene el problema porque
        // sólo muestra USAGE/LOAN.
        let creditos = 0;
        let debitos = 0;
        let internas = 0;
        let espejos = 0;
        const costos = new Map<string, number>();
        for (const tx of ordenadas) {
          // H9b: la fila ESPEJO de una nota de crédito repite horas y costo del original, que sigue
          // vivo en el mismo mes. Se muestra en la tabla pero NO se agrega: si no, la card duplica
          // un trabajo que ocurrió una sola vez. El KPI "Total facturable" del cartel de arriba las
          // excluye igual (client.service.ts, `rebilledFromTransactionId: null`).
          if (tx.rebilledFromTransactionId) {
            espejos++;
            continue;
          }
          const bucket = bucketDeHeader(tx.type);
          if (bucket === 'ACUMULADA') creditos += r2(tx.hours);
          else if (bucket === 'DESCUENTO') debitos += r2(tx.hours);
          else internas += r2(tx.hours);
          // Costo: SÓLO el bucket DESCUENTO (USAGE|LOAN), espejando el predicado del KPI del backend
          // (`type: { in: ['USAGE','LOAN'] }` en client.service.ts). La leyenda de esta pantalla
          // promete que "las recargas y reembolsos no suman al costo": hoy eso se cumpliría igual sin
          // la condición, pero sólo porque PURCHASE/REFUND/INTERNAL nacen sin precio — o sea que lo
          // sostiene LA DATA, no el código. El día que una PURCHASE lleve importe (un paquete de
          // horas con precio es natural acá) el header sumaría plata que el KPI no suma y la leyenda
          // pasaría a mentir sin que nada falle. Con la condición, la invariante la sostiene el código.
          // Agrupado por la moneda CONGELADA de cada fila — la misma con la que se pinta la celda.
          // Y acumulado YA REDONDEADO POR FILA (`rMoneda`), porque el usuario suma lo que ve, no el
          // crudo: sumar primero y redondear después daba un header que no era la suma de sus filas.
          if (bucket === 'DESCUENTO' && tx.priceAmount) {
            const m = tx.priceCurrency ?? currency;
            costos.set(m, (costos.get(m) ?? 0) + rMoneda(Number(tx.priceAmount) || 0));
          }
        }
        return { key, txs: ordenadas, creditos, debitos, internas, espejos, costos: [...costos.entries()] };
      });
  }, [filteredTxs, currency]);

  // Default: el mes más reciente arranca abierto, el resto cerrados (mismo patrón que el portal).
  //
  // Se RECONCILIA contra los meses VISIBLES en vez de keyear por `months[0]`: al mover el rango de
  // fechas, la primera key puede no cambiar mientras desaparece el mes que el usuario tenía abierto
  // (quedaban cero cards abiertas), y cuando sí cambiaba se pisaba de un saque todo lo que el
  // usuario había desplegado. Acá se podan las keys que ya no se renderizan y sólo se abre el mes
  // más reciente si la intersección quedó vacía.
  const monthKeysSig = months.map((m) => m.key).join('|');
  useEffect(() => {
    const visibles = monthKeysSig === '' ? [] : monthKeysSig.split('|');
    setOpenMonths((prev) => {
      // Sin meses visibles no se renderiza NINGUNA card, así que no hay nada que podar: las keys
      // "muertas" no molestan a nadie. Podar acá borraba lo que el usuario tenía desplegado cada vez
      // que el rango dejaba el listado vacío, y al limpiar el rango volvía todo cerrado menos el
      // primer mes — un ida y vuelta que no cambió ningún dato no debe pisar el estado de apertura.
      if (visibles.length === 0) return prev;
      const next = new Set(visibles.filter((k) => prev.has(k)));
      if (next.size === 0 && visibles[0]) next.add(visibles[0]);
      // Misma composición ⇒ devolver el Set anterior para no re-renderizar en vano.
      if (next.size === prev.size && [...next].every((k) => prev.has(k))) return prev;
      return next;
    });
  }, [monthKeysSig]);

  const toggleMonth = (key: string) =>
    setOpenMonths((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const clearRange = () => {
    setDateFrom('');
    setDateTo('');
  };

  const handleFilterChange = (next: MovementFilter) => {
    setMovementFilter(next);
    loadHours(next);
  };

  const handleDeleteTransaction = async () => {
    // Ya no se chequea `authUser?.id`: el actor lo pone el backend (#65 C2.1). Pedirlo acá
    // dejaba el botón mudo mientras la sesión todavía estaba cargando.
    if (!orgId || !deleteTxConfirm || !deleteTxReason.trim()) return;
    setDeletingTx(true);
    try {
      // #65 C2.1: `deletedById` ya NO se manda. El backend sella el autor con el usuario de la
      // sesión (`@CurrentUser()`); mandarlo desde acá era dejar que el cliente firmara la auditoría
      // con el id que quisiera. El DTO todavía lo acepta y lo descarta, así que un frontend viejo
      // en la ventana de deploy no se rompe — pero el nuevo no tiene por qué mandarlo.
      await api.post(`/organizations/${orgId}/clients/${clientId}/hours/${deleteTxConfirm.id}/delete`, {
        reason: deleteTxReason.trim(),
      });
      // Textos distintos por la asimetría del backend: `deleteHoursTransaction` sólo revierte
      // contadores para PURCHASE/USAGE/LOAN. La fila espejo de una NC (#54) y los INTERNAL nunca
      // movieron el cupo, así que su borrado es soft-delete + auditoría y nada más; el REFUND ya
      // no llega acá (#65: la papelera es un candado para ese tipo). El toast bifurca igual que el
      // diálogo: no puede prometer una reversión que no ocurrió.
      toast.success(
        'Transacción eliminada',
        deleteTxConfirm.esEspejo
          ? 'Se quitó del pool re-facturable de la nota de crédito. Las horas del cliente no cambian.'
          : deleteTxConfirm.type === 'INTERNAL'
            ? 'Se eliminó el registro interno. Las horas del cliente no cambian.'
            : 'Se revirtió el efecto en las horas del cliente',
      );
      setDeleteTxConfirm(null);
      setDeleteTxReason('');
      loadHours(movementFilter);
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'Error al eliminar transacción');
    } finally {
      setDeletingTx(false);
    }
  };

  const handleEditTransaction = async () => {
    if (!orgId || !editTxConfirm) return;
    const newHours = Number(editTxHours);
    const newRate = editTxRate.trim() === '' ? null : Number(editTxRate);

    if (Number.isNaN(newHours) || newHours <= 0) {
      toast.error('Error', 'Las horas deben ser un número mayor a 0');
      return;
    }
    if (newRate !== null && (Number.isNaN(newRate) || newRate < 0)) {
      toast.error('Error', 'La tarifa debe ser un número mayor o igual a 0');
      return;
    }

    setEditingTx(true);
    try {
      await api.post(`/organizations/${orgId}/clients/${clientId}/hours/${editTxConfirm.id}/edit`, {
        hours: newHours,
        priceRate: newRate,
      });
      toast.success('Transacción editada', 'Datos actualizados y cupo del cliente ajustado');
      setEditTxConfirm(null);
      setEditTxHours('');
      setEditTxRate('');
      loadHours(movementFilter);
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'Error al editar transacción');
    } finally {
      setEditingTx(false);
    }
  };

  const handleAddHours = async () => {
    if (!orgId || !hoursForm.hours) return;
    setSavingHours(true);
    try {
      await api.post(`/organizations/${orgId}/clients/${clientId}/hours`, {
        hours: Number(hoursForm.hours),
        note: hoursForm.note.trim() || undefined,
      });
      toast.success('Horas agregadas', `Se cargaron ${hoursForm.hours} horas al cliente`);
      setShowAddHours(false);
      setHoursForm({ hours: '', note: '' });
      loadHours(movementFilter);
    } catch (err) {
      toast.error('Error', err instanceof ApiError ? err.message : 'Error al agregar horas');
    } finally {
      setSavingHours(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!client) {
    return (
      <div className="text-center py-20">
        <Building className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <p className="text-muted-foreground">Cliente no encontrado</p>
      </div>
    );
  }

  const available = hours?.availableHours ?? 0;
  const percentUsed = hours && hours.contractedHours > 0
    ? Math.min(Math.round((hours.usedHours / hours.contractedHours) * 100), 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Back + header */}
      <div>
        <Link href={`/clients/${clientId}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors mb-3">
          <ArrowLeft className="h-4 w-4" /> Volver al cliente
        </Link>
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10">
              <Clock className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-card-foreground">Tiempo</h1>
              <p className="text-sm text-muted-foreground">{client.name}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Hours Widget - Full width */}
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[15px] font-semibold text-card-foreground flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" /> Horas Contratadas
          </h2>
          {/* #65 C1: la ruta POST :clientId/hours pasó a exigir `manage:projects`. Sin este
              gate el botón queda visible para todo el mundo y falla con 403 recién después de
              abrir el diálogo y escribir las horas — el mismo anti-patrón que A1.3 condena. */}
          {canEditHours && (
            <Button size="sm" onClick={() => setShowAddHours(true)}>
              <Plus className="mr-1 h-3 w-3" /> Agregar Horas
            </Button>
          )}
        </div>

        {/*
          Estos KPIs son del CLIENTE y salen del backend sobre TODO el historial, así que se rotulan
          como HISTÓRICO: no reflejan los filtros de abajo. Fuentes legítimas de diferencia contra la
          suma de las cards, todas esperadas:
            - el rango de fechas y el filtro de movimiento recortan las cards, no los KPIs;
            - "Consumidas"/"Disponibles" salen del cupo del cliente, que INTERNAL no mueve;
            - bajo truncado las cards ven sólo los movimientos traídos.
          Lo que YA NO diverge es el "Total facturable": el backend excluye las filas espejo de H9b
          (rebilledFromTransactionId) y las cards de abajo hacen lo mismo.
        */}
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Totales históricos del cliente
          <span className="ml-1 font-normal normal-case tracking-normal">
            — no reflejan los filtros del historial
          </span>
        </p>

        {/* #72 A4.4 — Con `billing` presente la grilla de horas pasa a 4 columnas: la card vieja de
            plata se va (abajo) y no pueden quedar dos numeros de plata que no cuadran entre si. */}
        <div className={cn('grid grid-cols-2 gap-4 mb-5', hours?.billing ? 'lg:grid-cols-4' : 'lg:grid-cols-5')}>
          <div className="rounded-xl bg-primary/10 p-4">
            <p className="text-xs text-primary font-medium">Contratadas (histórico)</p>
            <p className="text-2xl font-bold text-primary">{formatHours(hours?.contractedHours ?? 0)}</p>
          </div>
          <div className="rounded-xl bg-muted p-4">
            <p className="text-xs text-muted-foreground font-medium">Consumidas (histórico)</p>
            <p className="text-2xl font-bold text-foreground">{formatHours(hours?.usedHours ?? 0)}</p>
          </div>
          <div className={`rounded-xl p-4 ${available > 0 ? 'bg-success/10' : 'bg-destructive/10'}`}>
            <p className={`text-xs font-medium ${available > 0 ? 'text-success' : 'text-destructive'}`}>Disponibles (histórico)</p>
            <p className={`text-2xl font-bold ${available > 0 ? 'text-success' : 'text-destructive'}`}>{formatHours(available)}</p>
          </div>
          <div className="rounded-xl bg-warning/10 p-4">
            <p className="text-xs text-warning font-medium">Prestamo (histórico)</p>
            <p className="text-2xl font-bold text-warning">{formatHours(hours?.loanedHours ?? 0)}</p>
          </div>
          {/* #72 A4.3 — FALLBACK de deploy, no una card mas. Vercel puede desplegar antes que
              Railway: sin `billing` la pantalla se queda con lo que mostraba hasta hoy en vez de
              quedarse sin ningun numero de plata durante esa ventana.
              ⚠️ Este numero NO es "pendiente de facturar": suma TODAS las filas USAGE/LOAN con
              precio —facturadas, cobradas y sin facturar por igual— y ademas hereda el filtro de
              las pildoras, asi que cambia al apretar una. Por eso se va en cuanto llegan las
              cards, que si distinguen. */}
          {!hours?.billing && (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 col-span-2 lg:col-span-1">
              <p className="text-xs text-primary font-medium flex items-center gap-1">
                <DollarSign className="h-3 w-3" /> Total facturable (histórico)
              </p>
              <p className="text-2xl font-bold text-primary">
                {formatCurrency(hours?.totalAmount ?? 0, currency)}
              </p>
            </div>
          )}
        </div>

        {/* #72 A4.2 — Las tres cards de facturacion, con ROTULO PROPIO: quedan FUERA de "Totales
            historicos del cliente", que cubre solo la grilla de horas de arriba.
            La leyenda de cada una no es decorativa — es donde esta pantalla declara QUE mide, que
            es lo unico que vuelve legible que estos numeros difieran de los que el cliente ve en
            su portal. No miden lo mismo y no tienen por que: el staff mira cuanto PUEDE FACTURAR,
            el cliente cuanto VA A PAGAR. */}
        {hours?.billing && (
          <div className="mb-5 space-y-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Facturación de estas horas
              <span className="ml-1 font-normal normal-case tracking-normal">
                — el portal del cliente puede mostrar otros números: él no ve los borradores
              </span>
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <BucketCard
                icon={DollarSign}
                label="Pendiente de facturar"
                legend="lo que el botón de facturar puede tomar hoy"
                amount={hours.billing.pending.amount}
                currency={currency}
                taxMode={hours.billing.pending.taxMode}
                tone={{ border: 'border-primary/30 bg-primary/5', icon: 'text-primary', amount: 'text-primary' }}
              />
              <BucketCard
                icon={Receipt}
                label="Facturado (sin cobrar)"
                legend="ya dentro de una factura, borradores incluidos"
                amount={hours.billing.invoiced.amount}
                currency={currency}
                tone={{ border: 'border-info/30 bg-info/5', icon: 'text-info', amount: 'text-info' }}
                open={openBucket === 'invoiced'}
                onToggle={
                  hours.billing.invoiced.invoices.length > 0
                    ? () => setOpenBucket((b) => (b === 'invoiced' ? null : 'invoiced'))
                    : undefined
                }
              />
              <BucketCard
                icon={CheckCircle2}
                label="Cobrado"
                legend="facturas pagadas"
                amount={hours.billing.paid.amount}
                currency={currency}
                tone={{ border: 'border-success/30 bg-success/5', icon: 'text-success', amount: 'text-success' }}
                open={openBucket === 'paid'}
                onToggle={
                  hours.billing.paid.invoices.length > 0
                    ? () => setOpenBucket((b) => (b === 'paid' ? null : 'paid'))
                    : undefined
                }
              />
            </div>
            {openBucket === 'invoiced' && (
              <StaffBucketInvoices
                clientId={clientId}
                title="Facturas emitidas que componen esta card"
                invoices={hours.billing.invoiced.invoices}
                currency={currency}
              />
            )}
            {openBucket === 'paid' && (
              <StaffBucketInvoices
                clientId={clientId}
                title="Facturas cobradas que componen esta card"
                invoices={hours.billing.paid.invoices}
                currency={currency}
              />
            )}
          </div>
        )}

        {/* Tarifas por hora */}
        {hours && (hours.developmentHourlyRate != null || hours.supportHourlyRate != null) && (
          <div className="mb-5 rounded-xl border border-border bg-muted/30 p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-3">
              Tarifas por hora ({hours.currency || 'PYG'})
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-muted-foreground">Desarrollo</p>
                <p className="text-lg font-bold text-foreground">
                  {hours.developmentHourlyRate != null
                    ? new Intl.NumberFormat('es-PY').format(Number(hours.developmentHourlyRate))
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Soporte</p>
                <p className="text-lg font-bold text-foreground">
                  {hours.supportHourlyRate != null
                    ? new Intl.NumberFormat('es-PY').format(Number(hours.supportHourlyRate))
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Progress bar */}
        {hours && hours.contractedHours > 0 && (
          <div className="mb-5">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-muted-foreground">{percentUsed}% consumido</span>
              <span className="text-muted-foreground">{formatHours(hours.usedHours)} / {formatHours(hours.contractedHours)}</span>
            </div>
            <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  percentUsed >= 100 ? 'bg-destructive' : percentUsed >= 80 ? 'bg-warning' : 'bg-primary'
                }`}
                style={{ width: `${percentUsed}%` }}
              />
            </div>
          </div>
        )}

        {/* Historial detallado + filtro de movimiento */}
        <Separator className="mb-4" />
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            Historial detallado de horas
          </p>
          <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/30 p-1">
            {MOVEMENT_FILTERS.map((opt) => (
              <button
                key={opt.label}
                onClick={() => handleFilterChange(opt.value)}
                disabled={loadingHours}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
                  movementFilter === opt.value
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filtro de rango de fechas (client-side, sobre la fecha efectiva). Convive con el de
            movimiento, que es server-side: los dos pueden estar activos al mismo tiempo. */}
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-muted/20 p-3">
          <CalendarRange className="mt-1 h-4 w-4 text-muted-foreground" />
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">Desde</label>
            <Input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 w-36 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">Hasta</label>
            <Input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 w-36 text-xs"
            />
          </div>
          {rangeActive && (
            <Button variant="outline" size="sm" className="h-8 rounded-full text-xs" onClick={clearRange}>
              <X className="mr-1 h-3 w-3" /> Limpiar rango
            </Button>
          )}
          <p className="ml-auto max-w-xs text-[11px] text-muted-foreground">
            Filtra por <strong>fecha de trabajo</strong> (no de registro). Los totales de cada mes
            reflejan sólo lo que entra en el rango.
          </p>
        </div>

        {/* Aviso de truncado: sólo si el backend tenía más movimientos de los que mandó.
            Redactado sobre LA VISTA y no sobre el cliente, igual que su hermano de #56 (abajo):
            `transactionsTotal` es el count CON el `where.type` de la píldora de movimiento, así que
            con "Descuento" activa el número es el del bucket y no el del cliente. Decir "del
            cliente" hacía que el total cambiara al filtrar y quien lo leyera concluyera que el
            cartel miente. Los dos carteles hablan el mismo idioma a propósito. */}
        {truncated && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <p className="text-[11px] text-warning">
              De esta vista se trajeron los últimos <strong>{allTxs.length}</strong> de{' '}
              <strong>{hours?.transactionsTotal}</strong> movimientos. El corte se hace por fecha de
              registro y los meses se agrupan por fecha de trabajo, así que puede faltar información
              en <strong>cualquier</strong> mes: ningún total de abajo es confiable.
            </p>
          </div>
        )}

        {/* #56: aviso preventivo, nunca junto al de truncado (ver `nearCeiling`). Dice qué pasa y
            qué hacer: la salida NO es subir el techo, es paginar por MES agrupando en SQL.
            Redactado sobre LA VISTA y no sobre el cliente: con una píldora de movimiento activa el
            conteo es el del bucket filtrado (ver `nearCeiling`). Decir "este cliente tiene N" hacía
            que el número bajara —y el aviso desapareciera— al filtrar, y el staff concluía que el
            aviso había sido un error. */}
        {nearCeiling && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-info/30 bg-info/10 p-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <p className="text-[11px] text-info">
              Esta vista ya trae <strong>{hours?.transactionsTotal}</strong> movimientos y se
              acerca al techo de <strong>{techoEfectivo}</strong> que devuelve el servidor. Los
              totales de abajo <strong>todavía son correctos</strong>, pero al pasar el techo dejarán
              de serlo sin avisar: los meses se suman en el navegador y necesitan el ledger completo.
              La solución <strong>no es subir el techo</strong> (solo mueve el problema y agranda la
              respuesta), es <strong>paginar por mes agrupando en SQL</strong>. Avisale al equipo de
              desarrollo antes de llegar al límite.
            </p>
          </div>
        )}

        {allTxs.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            {loadingHours ? 'Cargando movimientos...' : 'No hay movimientos para este filtro.'}
          </p>
        ) : months.length === 0 ? (
          // Distinto del vacío de arriba: hay movimientos, pero NINGUNO cae en el rango elegido.
          <div className="rounded-xl border border-border bg-muted/10 py-10 text-center">
            <CalendarRange className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
            {/* Bajo truncado no se puede afirmar que no existan: sólo que no están entre los
                movimientos que se trajeron. */}
            <p className="text-sm text-muted-foreground">
              {truncated
                ? 'Ninguno de los movimientos traídos cae en el rango de fechas seleccionado (pueden existir otros fuera de los traídos).'
                : 'Ningún movimiento cae en el rango de fechas seleccionado.'}
            </p>
            <Button variant="outline" size="sm" className="mt-3 rounded-full text-xs" onClick={clearRange}>
              <X className="mr-1 h-3 w-3" /> Limpiar rango
            </Button>
          </div>
        ) : (
          <div className={loadingHours ? 'opacity-60' : ''}>
            <div className="mb-3 flex items-center justify-end">
              <p className="text-[11px] text-muted-foreground">
                {rangeActive ? 'En el rango: ' : 'Total: '}
                <span className="font-semibold text-foreground">{filteredTxs.length}</span>{' '}
                {filteredTxs.length === 1 ? 'movimiento' : 'movimientos'} en {months.length}{' '}
                {months.length === 1 ? 'mes' : 'meses'}
              </p>
            </div>

            <div className="space-y-3">
              {months.map((mes) => {
                const open = openMonths.has(mes.key);
                // Mes 100% interno: mostrar "+0.00h / −0.00h" hace que se lea como un mes vacío
                // cuando en realidad el equipo sí trabajó, y los dos ceros obligatorios dominan
                // visualmente al único número con contenido. Se muestran sólo las internas.
                const soloInternas = mes.creditos === 0 && mes.debitos === 0 && mes.internas > 0;
                return (
                  <div key={mes.key} className="rounded-xl border border-border bg-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleMonth(mes.key)}
                      aria-expanded={open}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30"
                    >
                      <div className="flex items-center gap-3">
                        <ChevronDown
                          className={cn(
                            'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                            open && 'rotate-180',
                          )}
                        />
                        <div>
                          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            {monthLabelEs(mes.key)}
                            {/* El chip va EN EL HEADER, no sólo en la fila: la card se lee colapsada
                                y el chip de la fila recién aparece al desplegar. Que el mes contenga
                                filas que no suman tiene que verse antes de abrir. */}
                            {mes.espejos > 0 && (
                              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                {mes.espejos === 1 ? 'Con fila espejo' : `Con ${mes.espejos} filas espejo`}
                              </span>
                            )}
                          </p>
                          {/* Computadas vs. totales: el contador cuenta TODAS las filas renderizadas,
                              así que tiene que aclarar cuántas de ellas no producen los números de
                              al lado. Si no, invita a leer "estos N registros dan estos totales". */}
                          <p className="text-[11px] text-muted-foreground">
                            {mes.txs.length} {mes.txs.length === 1 ? 'registro' : 'registros'}
                            {mes.espejos > 0 &&
                              ` (${mes.espejos} ${mes.espejos === 1 ? 'espejo, no computado' : 'espejos, no computados'})`}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-right">
                        {/* Acumuladas y descuento separados: sumarlos en un neto escondería que un
                            mes con una recarga grande y mucho consumo "no movió nada". Las internas
                            van aparte (bucket propio, no mueven cupo) pero con el MISMO signo "−"
                            que pinta su fila: el color muted y el title ya dicen que no descuentan
                            cupo, y que header y fila usen signos distintos para el mismo movimiento
                            no se lee como matiz, se lee como error. */}
                        <div>
                          <p className="font-mono text-sm font-semibold">
                            {!soloInternas && (
                              <>
                                <span className="text-success">+{formatHours(mes.creditos)}</span>
                                <span className="mx-1 text-muted-foreground/50">/</span>
                                <span className="text-primary">−{formatHours(mes.debitos)}</span>
                              </>
                            )}
                            {mes.internas > 0 && (
                              <>
                                {!soloInternas && <span className="mx-1 text-muted-foreground/50">·</span>}
                                <span
                                  className="text-muted-foreground"
                                  title="Tiempo interno (tareas no facturables): queda registrado pero no descuenta cupo ni tiene costo."
                                >
                                  −{formatHours(mes.internas)}
                                </span>
                              </>
                            )}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {soloInternas
                              ? 'internas'
                              : `acumuladas / descuento${mes.internas > 0 ? ' · internas' : ''}`}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-sm font-semibold text-foreground">
                            {mes.costos.length === 0
                              ? (
                                // "—" y NO "Gs. 0": cero y "sin importe registrado" no son lo mismo.
                                // Si ninguna fila computada del mes tiene importe (cliente sin tarifas
                                // configuradas ⇒ el backend deja `priceAmount` null), al desplegar TODAS
                                // las celdas de Costo dicen "—" y un header con "Gs. 0" sería la única
                                // celda del bloque que inventa un número donde no hay ninguno: el mes se
                                // leería como trabajo sin costo en vez de trabajo sin tarifa cargada. Es
                                // además la convención que la propia pantalla ya usa en los otros dos
                                // lugares sin valor honesto: `formatCurrency(null)` (src/lib/utils.ts) y
                                // el caso multi-moneda de acá al lado.
                                <span title="Ninguna fila computada de este mes tiene importe registrado (no significa costo cero).">
                                  —
                                </span>
                              )
                              : mes.costos.length === 1
                                ? formatCurrency(mes.costos[0][1], mes.costos[0][0])
                                : (
                                  // Cada fila lleva su moneda CONGELADA y la del cliente es editable:
                                  // sumar importes de monedas distintas inventaría un número. El
                                  // desglose sale del MISMO acumulador redondeado por fila, así que
                                  // cada importe del tooltip también cuadra con sus filas visibles.
                                  <span
                                    title={`El mes mezcla monedas, no hay un único importe: ${mes.costos
                                      .map(([m, v]) => formatCurrency(v, m))
                                      .join(' · ')}`}
                                  >
                                    —
                                  </span>
                                )}
                          </p>
                          <p className="text-[10px] text-muted-foreground">costo</p>
                        </div>
                      </div>
                    </button>

                    {open && (
                      <div className="border-t border-border animate-fade-in overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/30 text-xs">
                            <tr>
                              <th className="text-left px-3 py-2.5 font-medium text-muted-foreground">Fecha</th>
                              <th className="text-left px-3 py-2.5 font-medium text-muted-foreground">Concepto</th>
                              <th className="text-left px-3 py-2.5 font-medium text-muted-foreground">Proyecto</th>
                              <th className="text-left px-3 py-2.5 font-medium text-muted-foreground">Movimiento</th>
                              <th className="text-right px-3 py-2.5 font-medium text-muted-foreground">Horas</th>
                              <th className="text-right px-3 py-2.5 font-medium text-muted-foreground">Tarifa</th>
                              <th className="text-right px-3 py-2.5 font-medium text-muted-foreground">Costo</th>
                              <th className="px-3 py-2.5 w-10"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {mes.txs.map((tx) => {
                              const conf = TYPE_LABELS[tx.type] || TYPE_LABELS.USAGE;
                              const Icon = conf.icon;
                              const isCredit = esCredito(tx.type);
                              // Fila espejo de una NC (H9b): se renderiza pero no entra en ningún
                              // total del header. Si sus celdas se pintan igual que las de una fila
                              // que sí suma, quien reconcilia la columna a mano obtiene el doble y no
                              // encuentra la diferencia.
                              const esEspejo = tx.rebilledFromTransactionId != null;
                              // #72 A3.1 — El badge de facturación de la fila. Sale del ESTADO DEL
                              // CICLO, no de `if (tx.billedCycleId)`: tener ciclo NO significa
                              // estar facturado, que es lo que #62 arregló en el portal. Sin esto,
                              // las cards de arriba y este badge serían dos fuentes de estado
                              // contradiciéndose a 200 píxeles de distancia.
                              //
                              // La fila ESPEJO no lo lleva: ya tiene su marca de nota de crédito y
                              // no suma en ningún total del header. Y las filas fuera del circuito
                              // de facturación (PROJECT, sin tarifa, sin fecha de trabajo) tampoco
                              // — la card de Pendiente no las cuenta, así que decirles "Pendiente"
                              // sería reintroducir la contradicción por otra puerta.
                              const estadoFact = billingStateOf(tx);
                              const badgeFact =
                                esEspejo || !enCircuitoDeFacturacion(tx)
                                  ? null
                                  : estadoFact === 'PAID'
                                    ? { label: 'Cobrado', className: 'bg-success/15 text-success', Icon: CheckCircle2 }
                                    : estadoFact === 'INVOICED'
                                      ? { label: 'Facturado', className: 'bg-info/15 text-info', Icon: Receipt }
                                      // Estampada Y todavía pendiente ⇒ su ciclo es un BORRADOR.
                                      // Es el par que el criterio viejo no podía expresar, y el
                                      // que reconcilia el badge con la card sin inventar un cuarto
                                      // valor: esta plata está arriba en "Facturado" porque ya no
                                      // se puede volver a facturar, y todavía no se le cobró a
                                      // nadie porque el borrador no salió.
                                      : tx.billedCycleId
                                        ? { label: 'Borrador', className: 'bg-muted text-muted-foreground', Icon: Receipt }
                                        : { label: 'Pendiente', className: 'text-muted-foreground', Icon: Circle };
                              const noComputaTitle =
                                'No se suma en los totales del mes: repite las horas y el costo del movimiento original de la nota de crédito.';
                              return (
                                <tr key={tx.id} className="hover:bg-muted/30 transition-colors">
                                  {/* Fecha EFECTIVA (workedOn con fallback a createdAt): es la que ve
                                      el cliente en su portal y la que corta la facturación. */}
                                  <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                                    {rowDateShort(tx)}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    {/* #72 C: ir al ticket que genero estas horas.
                                        El link es CONDICIONAL y no decorativo: `Ticket.taskId` es nullable,
                                        las tareas PROJECT nunca fueron un ticket y una carga manual no tiene
                                        tarea. Sin `ticketId` el titulo se queda EXACTAMENTE como estaba —un
                                        link muerto a un 404 es peor que no tener link—, y por eso solo la
                                        variante con ticket se pinta clickeable. */}
                                    {tx.task?.ticket?.id ? (
                                      <Link
                                        href={`/tickets/${tx.task.ticket.id}`}
                                        title="Ver el ticket que genero estas horas"
                                        className="block truncate max-w-[220px] text-sm text-primary underline-offset-2 transition-colors hover:underline"
                                      >
                                        {tx.task.title}
                                      </Link>
                                    ) : (
                                      <p className="text-sm text-foreground truncate max-w-[220px]">
                                        {tx.task?.title ?? tx.note ?? conf.label}
                                      </p>
                                    )}
                                    {tx.task && tx.note && tx.note !== tx.task.title && (
                                      <p className="text-[11px] text-muted-foreground truncate max-w-[220px]">{tx.note}</p>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-xs text-muted-foreground truncate max-w-[140px]">
                                    {tx.task?.project?.name ?? '—'}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                      tx.type === 'PURCHASE' ? 'bg-success/15 text-success' :
                                      tx.type === 'REFUND' ? 'bg-info/15 text-info' :
                                      tx.type === 'LOAN' ? 'bg-warning/15 text-warning' :
                                      tx.type === 'INTERNAL' ? 'bg-muted text-muted-foreground' :
                                      tx.task?.type === 'SUPPORT' ? 'bg-warning/15 text-warning' :
                                      tx.task?.type === 'PROJECT' ? 'bg-info/15 text-info' :
                                      'bg-primary/15 text-primary'
                                    }`}>
                                      <Icon className="h-3 w-3" />
                                      {tx.type === 'USAGE' && tx.task?.type === 'SUPPORT' ? 'Soporte' :
                                        tx.type === 'USAGE' && tx.task?.type === 'PROJECT' ? 'Desarrollo' :
                                        conf.label}
                                    </span>
                                    {/* Fila espejo de una nota de crédito (H9b): se muestra para que
                                        el ledger sea auditable, pero no suma en el header. */}
                                    {tx.rebilledFromTransactionId && (
                                      <span
                                        className="ml-1 inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                                        title="Fila espejo de una nota de crédito: repite las horas y el costo del movimiento original, por eso no se suma en los totales del mes."
                                      >
                                        Espejo
                                      </span>
                                    )}
                                  </td>
                                  <td
                                    className={cn(
                                      'px-3 py-2.5 text-right font-mono text-sm font-semibold whitespace-nowrap',
                                      isCredit ? 'text-success' : conf.color,
                                      esEspejo && 'line-through opacity-50',
                                    )}
                                    title={
                                      esEspejo
                                        ? `${isCredit ? '+' : '−'}${formatHours(tx.hours)} — ${noComputaTitle}`
                                        : undefined
                                    }
                                  >
                                    {isCredit ? '+' : '−'}{formatHours(tx.hours)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono text-xs text-muted-foreground whitespace-nowrap">
                                    {tx.priceRate
                                      ? formatCurrency(tx.priceRate, tx.priceCurrency ?? currency)
                                      : '—'}
                                  </td>
                                  <td
                                    className={cn(
                                      'px-3 py-2.5 text-right font-mono text-sm font-semibold text-foreground whitespace-nowrap',
                                      esEspejo && 'line-through opacity-50',
                                    )}
                                    title={
                                      esEspejo && tx.priceAmount
                                        ? `${formatCurrency(tx.priceAmount, tx.priceCurrency ?? currency)} — ${noComputaTitle}`
                                        : undefined
                                    }
                                  >
                                    <div className="flex flex-col items-end gap-1">
                                      <span>
                                        {tx.priceAmount
                                          ? formatCurrency(tx.priceAmount, tx.priceCurrency ?? currency)
                                          : '—'}
                                      </span>
                                      {badgeFact && (
                                        <span
                                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeFact.className}`}
                                          title={
                                            badgeFact.label === 'Borrador'
                                              ? 'Está dentro de un borrador de factura: ya no se puede volver a facturar, y al cliente todavía no se le cobró.'
                                              : undefined
                                          }
                                        >
                                          <badgeFact.Icon className="h-3 w-3" /> {badgeFact.label}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex items-center gap-1 justify-end">
                                      {/* Movimiento facturado (#25): TODO bloqueado hasta reabrir el ciclo. */}
                                      {tx.billedCycleId ? (
                                        <span
                                          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/40"
                                          title="Movimiento facturado (solo lectura). Reabrí el ciclo para editarlo."
                                        >
                                          <Lock className="h-3.5 w-3.5" />
                                        </span>
                                      ) : (
                                        <>
                                          {/* Fila espejo de una NC (H9b): el candado tapa SOLO el editar.
                                              Editarla la desincroniza del movimiento original que copia
                                              (y movería un contador que ella nunca tocó), pero eliminarla
                                              es la única forma de deshacer una devolución de horas emitida
                                              por error — no hay anulación ni reemisión de NC. El backend
                                              la borra sin revertir cupo (#54, deleteHoursTransaction). */}
                                          {esEspejo ? (
                                            <span
                                              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/40"
                                              title="Fila espejo de una nota de crédito: es una copia derivada del movimiento original y no se edita. Si la devolución de horas fue un error, eliminá la fila."
                                            >
                                              <Lock className="h-3.5 w-3.5" />
                                            </span>
                                          ) : (
                                            canEditHours && (tx.type === 'USAGE' || tx.type === 'LOAN') && (
                                              <button
                                                onClick={() => {
                                                  setEditTxConfirm(tx);
                                                  setEditTxHours(String(tx.hours));
                                                  setEditTxRate(tx.priceRate ? String(tx.priceRate) : '');
                                                }}
                                                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/50 hover:bg-primary/10 hover:text-primary transition-colors"
                                                title="Editar horas / tarifa"
                                              >
                                                <Pencil className="h-3.5 w-3.5" />
                                              </button>
                                            )
                                          )}
                                          {/* #65 B1.2/T7: la papelera no tenía NINGUNA condición — ni de permiso ni
                                              de tipo—, mientras el lápiz de al lado exigía las dos. Ahora:
                                                · REFUND  → candado. El backend lo rechaza siempre (REFUND_NOT_DELETABLE):
                                                  lo genera el revert de una carga y borrarlo dejaría el cargo original
                                                  tombstoneado para siempre. Ofrecer el botón era prometer una reversión
                                                  imposible — el mismo anti-patrón que A1.3 condena en "Anular".
                                                · sin manage:projects → no se muestra: la ruta ahora pide ese permiso. */}
                                          {tx.type === 'REFUND' ? (
                                            <span
                                              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/40"
                                              title="Una devolución de cupo la genera el sistema al revertir una carga y no se elimina a mano. Si la reversión fue un error, volvé a aprobar o cargar el tiempo en la tarea: eso emite un cargo nuevo."
                                            >
                                              <Lock className="h-3.5 w-3.5" />
                                            </span>
                                          ) : (
                                            canEditHours && (
                                              <button
                                                onClick={() => setDeleteTxConfirm({ id: tx.id, type: tx.type, hours: tx.hours, note: tx.note, esEspejo })}
                                                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/50 hover:bg-destructive/10 hover:text-destructive transition-colors"
                                                title={esEspejo ? 'Eliminar fila espejo (deshace la devolución de horas)' : 'Eliminar transacción'}
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                              </button>
                                            )
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="mt-3 text-[11px] text-muted-foreground italic">
              Las fechas y los meses son por <strong>fecha de trabajo</strong> (la misma que ve el
              cliente en su portal). El monto facturable refleja únicamente el tiempo trabajado con
              tarifa vigente al momento del descuento. Las recargas y reembolsos de horas no suman al
              costo, y las filas marcadas como <strong>Espejo</strong> (nota de crédito) tampoco suman
              a los totales del mes: repiten las horas y el costo del movimiento original, que sigue
              listado.
            </p>
          </div>
        )}
      </div>

      {/* Add Hours Dialog */}
      <Dialog open={showAddHours} onOpenChange={setShowAddHours}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Agregar Horas</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Carga horas contratadas para <strong>{client.name}</strong>.</p>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Cantidad de horas *</Label>
              <Input type="number" value={hoursForm.hours} onChange={(e) => setHoursForm({ ...hoursForm, hours: e.target.value })} placeholder="Ej: 40" min={1} />
            </div>
            <div className="space-y-2">
              <Label>Nota (opcional)</Label>
              <Input value={hoursForm.note} onChange={(e) => setHoursForm({ ...hoursForm, note: e.target.value })} placeholder="Ej: Contrato marzo 2026" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddHours(false)}>Cancelar</Button>
            <Button onClick={handleAddHours} disabled={savingHours || !hoursForm.hours || Number(hoursForm.hours) <= 0}>
              {savingHours ? 'Agregando...' : 'Agregar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Hours Transaction Dialog */}
      <Dialog open={!!deleteTxConfirm} onOpenChange={(open) => { if (!open) { setDeleteTxConfirm(null); setDeleteTxReason(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar transacción de horas</DialogTitle>
          </DialogHeader>
          {/* La fila espejo de una NC se borra por una rama distinta del backend (#54): solo soft-delete
              + auditoría, sin tocar el cupo del cliente, porque esa fila nunca lo movió (el movimiento
              original sigue vivo y es el que consumió las horas). Prometer acá una reversión de cupo
              haría que el admin vea el KPI "Consumidas" sin moverse y crea que el borrado falló. */}
          {deleteTxConfirm?.esEspejo ? (
            <p className="text-sm text-muted-foreground">
              Esta fila espejo (<strong>-{formatHours(deleteTxConfirm?.hours ?? 0)}</strong> — {deleteTxConfirm?.note || deleteTxConfirm?.type}) se quitará del pool re-facturable de la nota de crédito.
              {' '}<strong>Las horas del cliente no se modifican</strong>: esta fila nunca movió el cupo, solo copia el movimiento original.
            </p>
          ) : deleteTxConfirm?.type === 'INTERNAL' ? (
            /* Misma bifurcación que la fila espejo, por el mismo motivo: `deleteHoursTransaction`
               tiene ramas de contadores para PURCHASE/USAGE/LOAN/REFUND y NINGUNA para INTERNAL, así
               que acá sólo ocurre el soft-delete. Un INTERNAL nace de una tarea SUPPORT con
               billable=false: `recordHoursUsage` crea la fila SIN tocar `usedHours` (por eso el
               header la cuenta como "internas", fuera de los buckets). Prometer una reversión de
               cupo dejaría al admin esperando que "Consumidas" se mueva y creyendo que el borrado
               falló. */
            <p className="text-sm text-muted-foreground">
              Se eliminará este registro interno (<strong>-{formatHours(deleteTxConfirm?.hours ?? 0)}</strong> — {deleteTxConfirm?.note || deleteTxConfirm?.type}).
              {' '}<strong>Las horas del cliente no se modifican</strong>: un movimiento interno nunca consumió cupo (es tiempo no facturable del equipo).
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {/* El signo sale de `esCredito`, el MISMO helper que pinta la fila de la tabla, no de
                  comparar contra 'PURCHASE' a mano, para que el diálogo no se contradiga con la fila
                  que tiene arriba.

                  #65: el REFUND ya no llega hasta acá —la papelera es un candado para ese tipo
                  (B1.2/T7)—, así que `esCredito` sólo puede dar '+' por un PURCHASE. Se deja el
                  helper igual y no se hardcodea 'PURCHASE': si mañana vuelve a existir un tipo que
                  acredita cupo, el signo sigue saliendo de una sola fuente. */}
              Se revertirá el efecto de esta transacción (<strong>{esCredito(deleteTxConfirm?.type ?? '') ? '+' : '-'}{formatHours(deleteTxConfirm?.hours ?? 0)}</strong> — {deleteTxConfirm?.note || deleteTxConfirm?.type}) sobre las horas del cliente.
            </p>
          )}
          <div className="space-y-2 pt-2">
            <Label>Motivo de eliminación *</Label>
            <Textarea
              value={deleteTxReason}
              onChange={(e) => setDeleteTxReason(e.target.value)}
              placeholder="Ej: Carga duplicada, error de cálculo..."
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDeleteTxConfirm(null); setDeleteTxReason(''); }} disabled={deletingTx}>Cancelar</Button>
            <Button variant="destructive" onClick={handleDeleteTransaction} disabled={deletingTx || !deleteTxReason.trim()}>
              {deletingTx ? 'Eliminando...' : 'Eliminar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Hours Transaction Dialog (solo PO/PM/Owner, solo USAGE/LOAN) */}
      <Dialog open={!!editTxConfirm} onOpenChange={(open) => { if (!open) { setEditTxConfirm(null); setEditTxHours(''); setEditTxRate(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar transacción de horas</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Editás <strong>{editTxConfirm?.task?.title ?? editTxConfirm?.note ?? editTxConfirm?.type}</strong>.
            El costo se recalcula como Horas × Tarifa y el cupo del cliente se ajusta atómicamente.
          </p>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Horas *</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={editTxHours}
                onChange={(e) => setEditTxHours(e.target.value)}
              />
              {editTxConfirm && editTxHours !== '' && !Number.isNaN(Number(editTxHours)) && Number(editTxHours) !== editTxConfirm.hours && (
                <p className="text-[11px] text-warning">
                  Delta: {formatHours(Number(editTxHours) - editTxConfirm.hours)} se {Number(editTxHours) > editTxConfirm.hours ? 'descontarán del' : 'devolverán al'} cupo disponible del cliente.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Tarifa por hora ({editTxConfirm?.priceCurrency ?? currency})</Label>
              <Input
                type="number"
                step="1"
                min="0"
                placeholder="0 = sin tarifa"
                value={editTxRate}
                onChange={(e) => setEditTxRate(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Dejar vacío o 0 para limpiar la tarifa (el costo quedará como —).
              </p>
            </div>
            <div className="rounded-lg bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground mb-1">Nuevo costo calculado</p>
              <p className="font-mono font-semibold text-foreground">
                {(() => {
                  const h = Number(editTxHours);
                  const r = Number(editTxRate);
                  if (Number.isNaN(h) || h <= 0 || Number.isNaN(r) || r <= 0) return '—';
                  return formatCurrency(h * r, editTxConfirm?.priceCurrency ?? currency);
                })()}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditTxConfirm(null); setEditTxHours(''); setEditTxRate(''); }} disabled={editingTx}>
              Cancelar
            </Button>
            <Button onClick={handleEditTransaction} disabled={editingTx}>
              {editingTx ? 'Guardando...' : 'Guardar cambios'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
