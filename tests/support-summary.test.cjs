// T6: reglas puras del Resumen de Soporte (`src/lib/support-summary.ts`): el estado en la URL, el pedido al
// backend, los enlaces a la bandeja (FC5), los textos de los números y el "top 5 + otros".
// El reloj del proceso no es el de Paraguay: si una regla usa la hora del dispositivo, estos tests fallan.
process.env.TZ = "Europe/Madrid";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const load = loader();
const {
  parseResumenParams,
  resumenSearch,
  summaryQuery,
  drill,
  ticketsCsvPath,
  dailyCsvPath,
  slaChoice,
  slaOutcomesOf,
  rangeProblem,
  topClients,
  deltaLabel,
  formatCount,
  formatPercent,
  formatMinutes,
  resultLabel,
  updatedLabel,
  dayTitle,
  daySegments,
} = load("src/lib/support-summary.ts");
const { parseFiltersFromSearchParams, buildBackendQuery } = load("src/lib/tickets-filters.ts");

const TODAY = "2026-12-03";
const resumen = (qs) => parseResumenParams(new URLSearchParams(qs), TODAY);
// Resumen de noviembre con Tipo: Soporte, el ejemplo del mockup.
const NOV = resumen("createdFrom=2026-11-01&createdTo=2026-11-30&category=SUPPORT_REQUEST");

// ─── Estado en la URL ───────────────────────────────────────────────────────

test("sin query, el Resumen muestra los últimos 30 días de todos los estados y sin filtros", () => {
  const f = resumen("");
  assert.equal(f.status, "all");
  assert.equal(f.createdFrom, "2026-11-04");
  assert.equal(f.createdTo, "2026-12-03");
  assert.equal(f.clientId, null);
  assert.deepEqual(f.criticality, []);
  // Un borde solo no alcanza: el resumen pide los dos, así que vuelven los 30 días.
  assert.equal(resumen("createdFrom=2026-11-16").createdFrom, "2026-11-04");
});

test("los filtros del Resumen se leen con los nombres de la bandeja y se vuelven a escribir igual", () => {
  const qs =
    "status=RESOLVED&clientId=c1&projectId=p1&assigneeId=u1&criticality=HIGH&category=SUPPORT_REQUEST" +
    "&slaOutcome=NO_SLA&createdFrom=2026-11-01&createdTo=2026-11-30";
  const f = resumen(qs);
  assert.equal(f.status, "RESOLVED");
  assert.equal(f.clientId, "c1");
  assert.equal(f.projectId, "p1");
  assert.equal(f.assigneeId, "u1");
  assert.deepEqual(f.criticality, ["HIGH"]);
  assert.deepEqual(f.category, ["SUPPORT_REQUEST"]);
  assert.deepEqual(f.slaOutcome, ["NO_SLA"]);
  assert.equal(resumenSearch(f), qs);
  assert.deepEqual(resumen(resumenSearch(f)), f);
});

test("en el Resumen, sin estado es Todos y Nuevo se escribe: la bandeja lee al revés", () => {
  assert.equal(resumenSearch(resumen("createdFrom=2026-11-01&createdTo=2026-11-30")), "createdFrom=2026-11-01&createdTo=2026-11-30");
  const open = resumen("status=OPEN&createdFrom=2026-11-01&createdTo=2026-11-30");
  assert.equal(open.status, "OPEN");
  assert.equal(resumenSearch(open), "createdFrom=2026-11-01&createdTo=2026-11-30&status=OPEN");
});

test("lo que el Resumen no muestra no filtra: se descarta al leer la URL", () => {
  const f = resumen(
    "status=ACTIVE&search=x&categoryConfigId=k1&assignment=UNASSIGNED&overshootBucket=LT_1H" +
      "&resolvedFrom=2026-11-01&resolvedTo=2026-11-30&sortBy=overshoot&sortOrder=desc&criticality=HIGH,LOW" +
      "&category=SUPPORT_REQUEST,NEW_DEVELOPMENT&slaOutcome=COMPLIED,NO_SLA",
  );
  assert.equal(resumenSearch(f), "createdFrom=2026-11-04&createdTo=2026-12-03");
  assert.equal(resumen("status=NOPE").status, "all");
});

test("SLA del Resumen: Todos, Cumplido, Vencido (los tres vencimientos) y Sin SLA", () => {
  assert.equal(slaChoice([]), "all");
  assert.equal(slaChoice(["COMPLIED"]), "COMPLIED");
  assert.equal(slaChoice(["BREACHED_BOTH", "BREACHED_RESPONSE", "BREACHED_RESOLUTION"]), "BREACHED");
  assert.equal(slaChoice(["NO_SLA"]), "NO_SLA");
  assert.equal(slaChoice(["BREACHED_RESPONSE"]), null);
  assert.deepEqual(slaOutcomesOf("BREACHED"), ["BREACHED_RESPONSE", "BREACHED_RESOLUTION", "BREACHED_BOTH"]);
  assert.deepEqual(slaOutcomesOf("all"), []);
  assert.deepEqual(
    resumen("slaOutcome=BREACHED_RESPONSE,BREACHED_RESOLUTION,BREACHED_BOTH").slaOutcome,
    ["BREACHED_RESPONSE", "BREACHED_RESOLUTION", "BREACHED_BOTH"],
  );
});

// ─── Pedido al backend y CSV ────────────────────────────────────────────────

test("el resumen se pide con los filtros y el período, sin orden ni página", () => {
  assert.deepEqual(summaryQuery(NOV), { category: "SUPPORT_REQUEST", createdFrom: "2026-11-01", createdTo: "2026-11-30" });
  assert.deepEqual(summaryQuery({ ...NOV, status: "RESOLVED", sortBy: "overshoot", sortOrder: "desc" }), {
    status: "RESOLVED",
    category: "SUPPORT_REQUEST",
    createdFrom: "2026-11-01",
    createdTo: "2026-11-30",
  });
});

test("Exportar CSV: los tickets del período con los mismos filtros, y los ingresos por cliente y día del período", () => {
  assert.equal(
    ticketsCsvPath("o1", NOV),
    "/organizations/o1/tickets/export-csv?category=SUPPORT_REQUEST&createdFrom=2026-11-01&createdTo=2026-11-30",
  );
  assert.equal(dailyCsvPath("o1", NOV), "/organizations/o1/reports/tickets-daily/export?from=2026-11-01&to=2026-11-30");
});

// ─── Enlaces a la bandeja (FC5) ─────────────────────────────────────────────

const P = "createdFrom=2026-11-01&createdTo=2026-11-30";
const BREACHED = "slaOutcome=BREACHED_RESPONSE%2CBREACHED_RESOLUTION%2CBREACHED_BOTH";

test("FC5: cada número del Resumen abre la bandeja con sus filtros y los del Resumen", () => {
  assert.equal(drill.created(NOV), `/tickets?status=all&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.resolved(NOV), `/tickets?status=RESOLVED&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.breached(NOV), `/tickets?status=all&category=SUPPORT_REQUEST&${BREACHED}&${P}`);
  assert.equal(drill.breachedOpen(NOV), `/tickets?status=ACTIVE_OR_WAITING&category=SUPPORT_REQUEST&${BREACHED}&${P}`);
  assert.equal(
    drill.day(NOV, "2026-11-16"),
    "/tickets?status=all&category=SUPPORT_REQUEST&createdFrom=2026-11-16&createdTo=2026-11-16",
  );
  assert.equal(drill.status(NOV, "IN_PROGRESS"), `/tickets?status=IN_PROGRESS&category=SUPPORT_REQUEST&${P}`);
  // Nuevo es la pestaña por defecto de la bandeja: no lleva `status`.
  assert.equal(drill.status(NOV, "OPEN"), `/tickets?category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.client(NOV, "c9"), `/tickets?status=all&clientId=c9&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.assignee(NOV, "u7"), `/tickets?status=all&assigneeId=u7&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.assignee(NOV, null), `/tickets?status=all&assignment=UNASSIGNED&category=SUPPORT_REQUEST&${P}`);
});

test("FC5: la bandeja lee el enlace con los mismos filtros que contó el Resumen", () => {
  const f = parseFiltersFromSearchParams(new URLSearchParams(drill.breachedOpen(NOV).split("?")[1]));
  assert.equal(f.status, "ACTIVE_OR_WAITING");
  assert.deepEqual(f.category, ["SUPPORT_REQUEST"]);
  assert.deepEqual(f.slaOutcome, ["BREACHED_RESPONSE", "BREACHED_RESOLUTION", "BREACHED_BOTH"]);
  assert.equal(f.createdFrom, "2026-11-01");
  assert.equal(f.createdTo, "2026-11-30");
});

test("FC5: con un Estado elegido en el Resumen, los enlaces lo conservan", () => {
  const resolved = { ...NOV, status: "RESOLVED" };
  assert.equal(drill.created(resolved), `/tickets?status=RESOLVED&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.client(resolved, "c9"), `/tickets?status=RESOLVED&clientId=c9&category=SUPPORT_REQUEST&${P}`);
});

const backendStatusOf = (href) =>
  buildBackendQuery(parseFiltersFromSearchParams(new URLSearchParams(href.split("?")[1]))).status;

test("'siguen abiertos' conserva el Estado elegido: lista lo mismo que contó el Resumen (spec-1)", () => {
  assert.equal(backendStatusOf(drill.breachedOpen({ ...NOV, status: "OPEN" })), "OPEN");
  assert.equal(backendStatusOf(drill.breachedOpen({ ...NOV, status: "IN_PROGRESS" })), "IN_PROGRESS");
  // Con Estado "Todos": Nuevo + En curso + Esperando al cliente (esperando-cliente S10 3A; antes, la vista Abiertos).
  assert.equal(backendStatusOf(drill.breachedOpen(NOV)), "OPEN,IN_PROGRESS,WAITING_CLIENT");
  const f = parseFiltersFromSearchParams(new URLSearchParams(drill.breachedOpen({ ...NOV, status: "OPEN" }).split("?")[1]));
  assert.deepEqual(f.slaOutcome, ["BREACHED_RESPONSE", "BREACHED_RESOLUTION", "BREACHED_BOTH"]);
});

test("'Falta por asignar' abre los abiertos sin responsable que contó el Resumen", () => {
  assert.equal(drill.unassignedOpen(NOV), `/tickets?status=ACTIVE_OR_WAITING&assignment=UNASSIGNED&category=SUPPORT_REQUEST&${P}`);
  assert.equal(backendStatusOf(drill.unassignedOpen(NOV)), "OPEN,IN_PROGRESS,WAITING_CLIENT");
  // Con un Estado elegido, el Resumen contó solo ese estado.
  assert.equal(backendStatusOf(drill.unassignedOpen({ ...NOV, status: "IN_PROGRESS" })), "IN_PROGRESS");
});

test("'Resueltos' y la franja por estado no enlazan un estado que el Estado elegido deja en 0 (spec-2)", () => {
  const nuevo = { ...NOV, status: "OPEN" };
  assert.equal(drill.resolved(nuevo), null);
  assert.equal(drill.status(nuevo, "IN_PROGRESS"), null);
  assert.equal(drill.status(nuevo, "RESOLVED"), null);
  assert.equal(drill.status(nuevo, "OPEN"), `/tickets?category=SUPPORT_REQUEST&${P}`);
  // Con el mismo estado elegido, o con "Todos", siguen siendo enlaces.
  const resolved = { ...NOV, status: "RESOLVED" };
  assert.equal(drill.resolved(resolved), `/tickets?status=RESOLVED&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.status(resolved, "RESOLVED"), `/tickets?status=RESOLVED&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.resolved(NOV), `/tickets?status=RESOLVED&category=SUPPORT_REQUEST&${P}`);
  assert.equal(drill.status(NOV, "CLOSED"), `/tickets?status=CLOSED&category=SUPPORT_REQUEST&${P}`);
});

// ─── Rango ──────────────────────────────────────────────────────────────────

test("Rango: pide las dos fechas, en orden y de hasta 366 días", () => {
  assert.equal(rangeProblem("2026-11-01", "2026-11-30"), null);
  assert.equal(rangeProblem("2026-11-16", "2026-11-16"), null);
  assert.equal(rangeProblem("", "2026-11-30"), "Elegí las dos fechas del rango.");
  assert.equal(rangeProblem("2026-11-30", "2026-11-01"), "«Desde» no puede ser posterior a «Hasta».");
  assert.equal(rangeProblem("2025-12-01", "2026-12-01"), null);
  assert.equal(rangeProblem("2025-11-30", "2026-12-01"), "El rango puede tener hasta 366 días.");
});

// ─── Números ────────────────────────────────────────────────────────────────

test("números y porcentajes con el formato de Paraguay", () => {
  assert.equal(formatCount(1204), "1.204");
  assert.equal(formatCount(128), "128");
  assert.equal(formatPercent((121 / 128) * 100, 1), "94,5 %");
  assert.equal(formatPercent((94 / 128) * 100), "73 %");
  assert.equal(formatPercent(100, 1), "100 %");
});

test("minutos de las medianas: 18m, 6h 40m, 2d 5h; sin dato es —", () => {
  assert.equal(formatMinutes(18), "18m");
  assert.equal(formatMinutes(400), "6h 40m");
  assert.equal(formatMinutes(3180), "2d 5h");
  assert.equal(formatMinutes(0), "0m");
  assert.equal(formatMinutes(null), "—");
});

test("Ingresados: +x % vs el mes anterior o vs período anterior; sin ingresos antes, no hay comparación", () => {
  assert.equal(deltaLabel({ created: 128, previousCreated: 114 }, "prev-month", "2026-11-01"), "+12 % vs octubre");
  assert.equal(deltaLabel({ created: 92, previousCreated: 100 }, "30d", "2026-11-04"), "-8 % vs período anterior");
  assert.equal(deltaLabel({ created: 10, previousCreated: 10 }, "7d", "2026-11-27"), "0 % vs período anterior");
  assert.equal(deltaLabel({ created: 1, previousCreated: 0 }, "today", TODAY), null);
  // Mes anterior en enero compara con diciembre.
  assert.equal(deltaLabel({ created: 5, previousCreated: 4 }, "prev-month", "2026-12-01"), "+25 % vs noviembre");
});

test("tickets y mensajes del período, en singular y en plural", () => {
  assert.equal(resultLabel({ created: 128, messages: 1204 }), "128 tickets · 1.204 mensajes");
  assert.equal(resultLabel({ created: 1, messages: 1 }), "1 ticket · 1 mensaje");
});

test("Actualizado: día y hora de Paraguay, no del dispositivo", () => {
  assert.equal(updatedLabel(new Date("2026-12-03T17:49:00Z")), "Actualizado 03.12 14:49");
  // 02:10 UTC del 4 es todavía el 3 en Paraguay.
  assert.equal(updatedLabel(new Date("2026-12-04T02:10:00Z")), "Actualizado 03.12 23:10");
});

test("título del día del gráfico: LUN 16.11.2026", () => {
  assert.equal(dayTitle("2026-11-16"), "LUN 16.11.2026");
  assert.equal(dayTitle("2026-11-18"), "MIÉ 18.11.2026");
  assert.equal(dayTitle("2026-11-21"), "SÁB 21.11.2026");
});

// ─── Por cliente ────────────────────────────────────────────────────────────

const client = (n, count) => ({ clientId: `c${n}`, name: `Cliente ${n}`, count });

test("Por cliente: los 5 primeros y Otros <n> clientes con la suma; la barra es relativa al mayor", () => {
  const rows = [31, 24, 19, 17, 14, 5, 4, 3, 3, 2, 2, 2, 2].map((count, i) => client(i + 1, count));
  const { rows: top, others } = topClients(rows);
  assert.deepEqual(top.map((r) => [r.clientId, r.count, r.pct]), [
    ["c1", 31, 100],
    ["c2", 24, 77],
    ["c3", 19, 61],
    ["c4", 17, 55],
    ["c5", 14, 45],
  ]);
  assert.deepEqual(others, { clients: 8, count: 23, pct: 74 });
});

test("Por cliente: con 6 o menos se ven todos (un 'Otros 1 clientes' escondería un nombre)", () => {
  const six = [9, 8, 7, 6, 5, 4].map((count, i) => client(i + 1, count));
  const { rows, others } = topClients(six);
  assert.equal(rows.length, 6);
  assert.equal(others, null);
  assert.deepEqual(topClients([]), { rows: [], others: null });
});

test("Por cliente: si Otros suma más que el primero, la barra más larga es la de Otros", () => {
  const rows = [10, 1, 1, 1, 1, ...Array(20).fill(1)].map((count, i) => client(i + 1, count));
  const { rows: top, others } = topClients(rows);
  assert.equal(others.count, 20);
  assert.equal(others.pct, 100);
  assert.equal(top[0].pct, 50);
});

test("un enlace del Resumen por asesor sigue filtrando después de cambiar de pestaña: lista y conteos coinciden", () => {
  const { tabChangePatch, filterChips, countersQuery } = load("src/lib/tickets-inbox.ts");
  const resumen = parseResumenParams(new URLSearchParams("createdFrom=2026-11-04&createdTo=2026-12-03"), "2026-12-03");
  const landed = parseFiltersFromSearchParams(new URLSearchParams(drill.assignee(resumen, "u-ana").split("?")[1]));
  const resolved = { ...landed, ...tabChangePatch("RESOLVED") };
  // La lista y las pestañas (stats con countersQuery) cuentan los tickets de Ana.
  assert.deepEqual(buildBackendQuery(resolved), {
    status: "RESOLVED",
    assigneeId: "u-ana",
    createdFrom: "2026-11-04",
    createdTo: "2026-12-03",
  });
  assert.deepEqual(countersQuery(resolved), countersQuery(landed));
  assert.deepEqual(filterChips(resolved).map((c) => c.name), ["Período", "Asesor"]);
});

test("Ingresos por día: la barra se parte en vencidos, resueltos y el resto, y las tres partes suman lo ingresado", () => {
  // El ejemplo del pedido: 3 vencidos y 2 resueltos en la misma barra.
  assert.deepEqual(daySegments({ day: "2026-12-01", created: 5, resolved: 2, breached: 3, resolvedNotBreached: 2 }), {
    breached: 3,
    resolved: 2,
    rest: 0,
  });
  assert.deepEqual(daySegments({ day: "2026-12-02", created: 7, resolved: 1, breached: 2, resolvedNotBreached: 1 }), {
    breached: 2,
    resolved: 1,
    rest: 4,
  });
});

test("Ingresos por día: un ticket resuelto tarde cuenta como vencido y no se suma dos veces", () => {
  const seg = daySegments({ day: "2026-12-01", created: 2, resolved: 1, breached: 2, resolvedNotBreached: 0 });
  assert.deepEqual(seg, { breached: 2, resolved: 0, rest: 0 });
  assert.equal(seg.breached + seg.resolved + seg.rest, 2);
});

test("Ingresos por día: con un backend que todavía no manda resolvedNotBreached, lo no vencido queda en el resto", () => {
  assert.deepEqual(daySegments({ day: "2026-12-01", created: 4, resolved: 1, breached: 1 }), { breached: 1, resolved: 0, rest: 3 });
});
