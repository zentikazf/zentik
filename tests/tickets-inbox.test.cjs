// #80 C: reglas puras de la bandeja nueva de Soporte (`src/lib/tickets-inbox.ts`).
// El reloj del proceso no es el de Paraguay: si una regla usa la hora del dispositivo, estos tests fallan.
process.env.TZ = "Europe/Madrid";
const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const load = loader();
const inbox = load("src/lib/tickets-inbox.ts");
const { parseFiltersFromSearchParams, buildBackendQuery, emptyFilters } = load("src/lib/tickets-filters.ts");
const {
  counterFilterPatch,
  isCounterActive,
  countersQuery,
  countersFiltered,
  hasListFilters,
  slaChip,
  slaDeadlineCard,
  rowTime,
  emptyStateText,
  validateNewTicketDraft,
  kanbanLabel,
  formatDuration,
  businessHoursLabel,
  pageItems,
  createDebouncer,
} = inbox;

const parse = (qs) => parseFiltersFromSearchParams(new URLSearchParams(qs));
const apply = (filters, key) => ({ ...filters, ...counterFilterPatch(filters, key) });

// ─── Contadores ↔ filtros (R4.6, R4.7) ─────────────────────────────────────

test("clic en un contador: pasa a la vista Abiertos con el filtro del contador (R4.6)", () => {
  const start = parse("status=RESOLVED&sortBy=overshoot&sortOrder=desc&search=bot");
  const cases = [
    [{ kind: "total" }, { assignment: null, assigneeId: null }],
    [{ kind: "unassigned" }, { assignment: "UNASSIGNED", assigneeId: null }],
    [{ kind: "assigned" }, { assignment: "ASSIGNED", assigneeId: null }],
    [{ kind: "client", id: "c1" }, { clientId: "c1" }],
    [{ kind: "assignee", id: "u1" }, { assigneeId: "u1", assignment: null }],
  ];
  for (const [key, expected] of cases) {
    const next = apply(start, key);
    assert.equal(next.status, "ACTIVE", key.kind);
    // El orden de Resuelto no sigue en la vista Abiertos; la búsqueda sí.
    assert.equal(next.sortBy, null, key.kind);
    assert.equal(next.search, "bot", key.kind);
    for (const [field, value] of Object.entries(expected)) assert.equal(next[field], value, `${key.kind}.${field}`);
    assert.equal(isCounterActive(next, key), true, key.kind);
  }
});

test("asignación y asesor se excluyen: elegir uno quita el otro (R4.6)", () => {
  const byAssignee = apply(parse("status=ACTIVE&assignment=UNASSIGNED"), { kind: "assignee", id: "u1" });
  assert.equal(byAssignee.assignment, null);
  assert.equal(byAssignee.assigneeId, "u1");
  const byAssignment = apply(byAssignee, { kind: "assigned" });
  assert.equal(byAssignment.assigneeId, null);
  assert.equal(byAssignment.assignment, "ASSIGNED");
  assert.equal(isCounterActive(byAssignment, { kind: "assignee", id: "u1" }), false);
});

test("clic en el contador ya elegido lo quita y deja la vista Abiertos (R4.6)", () => {
  for (const [qs, key, field] of [
    ["status=ACTIVE&assignment=UNASSIGNED", { kind: "unassigned" }, "assignment"],
    ["status=ACTIVE&assignment=ASSIGNED", { kind: "assigned" }, "assignment"],
    ["status=ACTIVE&clientId=c1", { kind: "client", id: "c1" }, "clientId"],
    ["status=ACTIVE&assigneeId=u1", { kind: "assignee", id: "u1" }, "assigneeId"],
  ]) {
    const next = apply(parse(qs), key);
    assert.equal(next[field], null, qs);
    assert.equal(next.status, "ACTIVE", qs);
    assert.equal(isCounterActive(next, key), false, qs);
  }
  // Abiertos no tiene filtro propio: el segundo clic lo deja igual.
  const open = parse("status=ACTIVE");
  assert.deepEqual(apply(open, { kind: "total" }), open);
});

test("cliente y asesor no se pisan: otro cliente cambia sin limpiar nada (R9.5.4)", () => {
  const start = parse("status=ACTIVE&clientId=c1&assigneeId=u1&criticality=HIGH");
  const next = apply(start, { kind: "client", id: "c2" });
  assert.equal(next.clientId, "c2");
  assert.equal(next.assigneeId, "u1");
  assert.deepEqual(next.criticality, ["HIGH"]);
});

test("un contador solo está elegido en la vista Abiertos", () => {
  const f = parse("status=OPEN&assigneeId=u1");
  assert.equal(isCounterActive(f, { kind: "assignee", id: "u1" }), false);
  assert.equal(isCounterActive(f, { kind: "total" }), false);
  assert.equal(isCounterActive(parse("status=ACTIVE"), { kind: "total" }), true);
  assert.equal(isCounterActive(parse("status=ACTIVE&assignment=ASSIGNED"), { kind: "total" }), false);
});

test("los contadores piden los filtros de la lista sin estado ni orden (R4.4, R4.10)", () => {
  const f = parse("status=RESOLVED&search=bot&criticality=HIGH&sortBy=resolvedAt&sortOrder=desc&assigneeId=u1");
  assert.deepEqual(countersQuery(f), { search: "bot", criticality: "HIGH", assigneeId: "u1" });
  // Sin asignación elegida no se manda el parámetro (O4).
  assert.equal("assignment" in countersQuery(parse("status=ACTIVE")), false);
});

test("invariante R4.7: después del clic la lista pide lo mismo que el contador, más su filtro", () => {
  const base = parse("status=OPEN&search=bot&criticality=HIGH,LOW&projectId=p1");
  const groupFilter = {
    total: {},
    unassigned: { assignment: "UNASSIGNED" },
    assigned: { assignment: "ASSIGNED" },
    client: { clientId: "c1" },
    assignee: { assigneeId: "u1" },
  };
  for (const key of [
    { kind: "total" },
    { kind: "unassigned" },
    { kind: "assigned" },
    { kind: "client", id: "c1" },
    { kind: "assignee", id: "u1" },
  ]) {
    const list = buildBackendQuery(apply(base, key));
    assert.equal(list.status, "OPEN,IN_PROGRESS", key.kind);
    const { status, ...rest } = list;
    assert.deepEqual(rest, { ...countersQuery(base), ...groupFilter[key.kind] }, key.kind);
  }
});

test("'con filtros': la búsqueda y las facetas, no las elecciones de los contadores (D1)", () => {
  assert.equal(countersFiltered(parse("status=ACTIVE&assignment=UNASSIGNED&clientId=c1&assigneeId=u1")), false);
  assert.equal(countersFiltered(parse("status=OPEN&search=x")), true);
  assert.equal(countersFiltered(parse("status=OPEN&criticality=LOW")), true);
  assert.equal(hasListFilters(parse("status=ACTIVE&assignment=UNASSIGNED")), true);
  assert.equal(hasListFilters(parse("status=RESOLVED&sortBy=overshoot")), false);
  assert.equal(hasListFilters(emptyFilters("CLOSED")), false);
});

// ─── Chip de SLA de la fila (R2.7) ─────────────────────────────────────────

const NOW = new Date("2026-12-01T15:00:00.000Z"); // 12:00 en Paraguay
const minutesAgo = (m) => new Date(NOW.getTime() - m * 60000).toISOString();
const inMinutes = (m) => new Date(NOW.getTime() + m * 60000).toISOString();
const open = (fields) => ({ status: "OPEN", createdAt: minutesAgo(100), ...fields });

test("chip de SLA: sin plazos no hay chip", () => {
  assert.deepEqual(slaChip(open({}), NOW), { state: "none", label: "", which: null });
  assert.equal(slaChip(open({ responseDeadline: null, resolutionDeadline: null }), NOW).state, "none");
});

test("chip de SLA: plazo de respuesta mientras no hay primera respuesta; después, resolución", () => {
  const t = { responseDeadline: inMinutes(400), resolutionDeadline: inMinutes(2000) };
  assert.deepEqual(slaChip(open(t), NOW), { state: "ok", label: "6h 40m", which: "response" });
  const answered = open({ ...t, firstResponseAt: minutesAgo(10) });
  assert.deepEqual(slaChip(answered, NOW), { state: "ok", label: "1d 9h", which: "resolution" });
  // Sin plazo de respuesta, rige el de resolución.
  assert.equal(slaChip(open({ resolutionDeadline: inMinutes(60) }), NOW).which, "resolution");
});

test("chip de SLA: vencido por la marca del cron, aunque el plazo vigente no pasó", () => {
  const t = open({
    responseDeadline: minutesAgo(30),
    firstResponseAt: minutesAgo(10), // respondió 20m tarde
    resolutionDeadline: inMinutes(600),
    slaResponseBreached: true,
  });
  assert.deepEqual(slaChip(t, NOW), { state: "breach", label: "Vencido +20m", which: "response" });
  assert.equal(slaChip(open({ resolutionDeadline: inMinutes(600), slaResolutionBreached: true }), NOW).state, "breach");
});

test("chip de SLA: vencido por hora, sin esperar al cron", () => {
  const t = open({ responseDeadline: minutesAgo(187), createdAt: minutesAgo(300) });
  assert.deepEqual(slaChip(t, NOW), { state: "breach", label: "Vencido +3h 07m", which: "response" });
});

test("chip de SLA: en riesgo desde el 80 % del plazo vigente, también en resolución (4A)", () => {
  // 100 min de plazo: 80 consumidos → riesgo; 79 → normal. Se mide desde la creación, como el cron.
  const at80 = open({ createdAt: minutesAgo(80), responseDeadline: inMinutes(20) });
  assert.deepEqual(slaChip(at80, NOW), { state: "risk", label: "Vence en 20m", which: "response" });
  const at79 = open({ createdAt: minutesAgo(79), responseDeadline: inMinutes(21) });
  assert.deepEqual(slaChip(at79, NOW), { state: "ok", label: "21m", which: "response" });
  const resolution = open({
    status: "IN_PROGRESS",
    createdAt: minutesAgo(1000),
    firstResponseAt: minutesAgo(900),
    responseDeadline: minutesAgo(800),
    resolutionDeadline: inMinutes(28),
  });
  assert.deepEqual(slaChip(resolution, NOW), { state: "risk", label: "Vence en 28m", which: "resolution" });
  // La cabecera del ticket aclara el plazo.
  assert.equal(slaChip(resolution, NOW, { long: true }).label, "Resolución vence en 28m");
  assert.equal(slaChip(at80, NOW, { long: true }).label, "Respuesta vence en 20m");
});

test("chip de SLA en Resuelto: Cumplido, Breach +X o Sin SLA (R2.5)", () => {
  const resolved = { status: "RESOLVED", createdAt: minutesAgo(600), closedAt: minutesAgo(10) };
  assert.deepEqual(slaChip(resolved, NOW), { state: "nosla", label: "Sin SLA", which: null });
  assert.deepEqual(slaChip({ ...resolved, resolutionDeadline: minutesAgo(5) }, NOW), {
    state: "met",
    label: "Cumplido",
    which: null,
  });
  assert.deepEqual(
    slaChip({ ...resolved, resolutionDeadline: minutesAgo(140), slaResolutionBreached: true }, NOW),
    { state: "missed", label: "Breach +2h 10m", which: null },
  );
});

test("chip de SLA en Cancelado: solo avisa si quedó vencido, sin seguir contando", () => {
  const closed = { status: "CLOSED", createdAt: minutesAgo(600), responseDeadline: minutesAgo(500) };
  assert.equal(slaChip(closed, NOW).state, "none");
  assert.deepEqual(slaChip({ ...closed, slaResponseBreached: true }, NOW), {
    state: "breach",
    label: "Vencido",
    which: null,
  });
});

// ─── Tarjeta SLA del ticket (R3.6) ─────────────────────────────────────────

test("tarjeta SLA: cumplida, vence, en riesgo y vencida, con la barra de consumo", () => {
  const card = slaDeadlineCard(
    {
      status: "IN_PROGRESS",
      createdAt: minutesAgo(100),
      responseDeadline: minutesAgo(40),
      firstResponseAt: minutesAgo(72), // 28m después de crear
      resolutionDeadline: inMinutes(25),
    },
    NOW,
  );
  assert.deepEqual(card.response, {
    state: "met",
    label: "Cumplida en 28m",
    progress: 28 / 60,
    deadline: minutesAgo(40),
    doneAt: minutesAgo(72),
  });
  assert.deepEqual(card.resolution, {
    state: "risk",
    label: "Vence en 25m",
    progress: 100 / 125,
    deadline: inMinutes(25),
    doneAt: null,
  });
  const late = slaDeadlineCard({ status: "OPEN", createdAt: minutesAgo(100), responseDeadline: minutesAgo(30) }, NOW);
  assert.equal(late.response.state, "breach");
  assert.equal(late.response.label, "Vencida +30m");
  assert.equal(late.response.progress, 1);
  assert.equal(late.resolution, null);
  const respondedLate = slaDeadlineCard(
    { status: "IN_PROGRESS", createdAt: minutesAgo(100), responseDeadline: minutesAgo(50), firstResponseAt: minutesAgo(20) },
    NOW,
  );
  assert.equal(respondedLate.response.label, "Vencida +30m");
});

test("tarjeta SLA: sin plazos no hay líneas; un ticket cerrado deja de contar", () => {
  assert.deepEqual(slaDeadlineCard({ status: "OPEN", createdAt: minutesAgo(5) }, NOW), {
    response: null,
    resolution: null,
  });
  const cancelled = slaDeadlineCard(
    { status: "CLOSED", createdAt: minutesAgo(100), closedAt: minutesAgo(90), resolutionDeadline: inMinutes(300) },
    NOW,
  );
  assert.equal(cancelled.resolution.state, "none");
  assert.equal(cancelled.resolution.label, "Sin resolver");
  assert.equal(cancelled.resolution.progress, 10 / 400);
});

// ─── Hora de la fila (R2.6) ────────────────────────────────────────────────

test("hora de la fila: HH:mm hoy, 'ayer' y día con mes corto, en hora de Paraguay", () => {
  const now = new Date("2026-12-01T18:00:00.000Z"); // 15:00 del 01/12 en Paraguay
  assert.equal(rowTime("2026-12-01T16:48:00.000Z", now), "13:48");
  assert.equal(rowTime("2026-11-30T15:00:00.000Z", now), "ayer");
  assert.equal(rowTime("2026-11-29T15:00:00.000Z", now), "29 nov");
  assert.equal(rowTime("2026-09-03T15:00:00.000Z", now), "3 sep");
});

test("hora de la fila: los bordes de 21:00 a 24:00 de Paraguay (ya es otro día en UTC)", () => {
  const now = new Date("2026-12-02T02:30:00.000Z"); // 23:30 del 01/12 en Paraguay
  assert.equal(rowTime("2026-12-02T00:15:00.000Z", now), "21:15"); // hoy, aunque en UTC sea el 02
  assert.equal(rowTime("2026-12-01T02:59:00.000Z", now), "ayer"); // 23:59 del 30/11
  assert.equal(rowTime("2026-11-30T02:59:00.000Z", now), "29 nov"); // 23:59 del 29/11
  const justAfterMidnight = new Date("2026-12-02T03:05:00.000Z"); // 00:05 del 02/12
  assert.equal(rowTime("2026-12-02T02:30:00.000Z", justAfterMidnight), "ayer");
  assert.equal(rowTime("2026-12-02T03:01:00.000Z", justAfterMidnight), "00:01");
});

// ─── Estado vacío (R2.8) ───────────────────────────────────────────────────

test("estado vacío: texto por pestaña, y con filtros el de 'Limpiá los filtros'", () => {
  const expected = {
    OPEN: "No hay tickets nuevos",
    IN_PROGRESS: "No hay tickets en curso",
    RESOLVED: "No hay tickets resueltos",
    CLOSED: "No hay tickets cancelados",
    ACTIVE: "No hay tickets abiertos",
  };
  for (const [tab, title] of Object.entries(expected)) {
    assert.deepEqual(emptyStateText(tab, false), { title, hint: null }, tab);
    assert.deepEqual(
      emptyStateText(tab, true),
      { title: "Ningún ticket coincide con los filtros.", hint: "Limpiá los filtros para ver todos." },
      tab,
    );
  }
  assert.equal(emptyStateText("OPEN", false).title.includes("nuevo "), false); // la falla de hoy
});

// ─── "Nuevo ticket" (R0.2) ─────────────────────────────────────────────────

test("Nuevo ticket: título, cliente y proyecto obligatorios", () => {
  const draft = { clientId: "c", projectId: "p", title: "  ", ticketTypeId: "", categoryConfigId: "" };
  const ctx = { hasTypes: false, hasCategories: false };
  const missing = { ok: false, title: "Error", message: "Completa todos los campos requeridos" };
  assert.deepEqual(validateNewTicketDraft(draft, ctx), missing);
  assert.deepEqual(validateNewTicketDraft({ ...draft, title: "x", clientId: "" }, ctx), missing);
  assert.deepEqual(validateNewTicketDraft({ ...draft, title: "x", projectId: "" }, ctx), missing);
  assert.deepEqual(validateNewTicketDraft({ ...draft, title: "x" }, ctx), { ok: true });
});

test("Nuevo ticket: tipo obligatorio si el proyecto tiene tipos; categoría si la org tiene", () => {
  const draft = { clientId: "c", projectId: "p", title: "x", ticketTypeId: "", categoryConfigId: "" };
  assert.deepEqual(validateNewTicketDraft(draft, { hasTypes: true, hasCategories: false }), {
    ok: false,
    title: "Falta el tipo",
    message: "Elegí el tipo de solicitud para que el ticket se pueda resolver",
  });
  assert.deepEqual(validateNewTicketDraft(draft, { hasTypes: false, hasCategories: true }), {
    ok: false,
    title: "Falta la categoría interna",
    message: "Sin categoría interna el ticket no se va a poder resolver (candado de tipificación)",
  });
  assert.deepEqual(
    validateNewTicketDraft({ ...draft, ticketTypeId: "t", categoryConfigId: "k" }, { hasTypes: true, hasCategories: true }),
    { ok: true },
  );
});

// ─── "Kanban: X" (2A) ──────────────────────────────────────────────────────

test("Kanban: X se muestra solo si la columna no corresponde al estado del ticket (2A)", () => {
  // Corresponden (mapeo de ticket.service.ts en los dos sentidos): se oculta.
  assert.equal(kanbanLabel("OPEN", "BACKLOG"), null);
  assert.equal(kanbanLabel("OPEN", "TODO"), null);
  assert.equal(kanbanLabel("IN_PROGRESS", "IN_PROGRESS"), null);
  assert.equal(kanbanLabel("RESOLVED", "IN_REVIEW"), null);
  assert.equal(kanbanLabel("RESOLVED", "DONE"), null);
  assert.equal(kanbanLabel("CLOSED", "DONE"), null);
  // No corresponden: se muestra con la etiqueta del kanban.
  assert.equal(kanbanLabel("IN_PROGRESS", "IN_REVIEW"), "En revision");
  assert.equal(kanbanLabel("OPEN", "IN_PROGRESS"), "En desarrollo");
  assert.equal(kanbanLabel("IN_PROGRESS", "TODO"), "Pendiente");
  // Sin columna mapeada no hay nada que decir.
  assert.equal(kanbanLabel("OPEN", null), null);
  assert.equal(kanbanLabel("OPEN", undefined), null);
});

// ─── Formatos ──────────────────────────────────────────────────────────────

test("duraciones como en el mockup: 36m, 1h 40m, 3h 07m, 5h, 1d 2h, 2d", () => {
  assert.equal(formatDuration(36), "36m");
  assert.equal(formatDuration(100), "1h 40m");
  assert.equal(formatDuration(187), "3h 07m");
  assert.equal(formatDuration(300), "5h");
  assert.equal(formatDuration(1560), "1d 2h");
  assert.equal(formatDuration(2880), "2d");
  assert.equal(formatDuration(0.4), "0m");
});

test("horario hábil de la org en palabras (R3.6)", () => {
  const bh = { businessHoursStart: "08:30", businessHoursEnd: "17:30", businessDays: "1,2,3,4,5" };
  assert.equal(businessHoursLabel(bh), "lunes a viernes, 08:30 a 17:30");
  assert.equal(businessHoursLabel({ ...bh, businessDays: "1,3,5" }), "lunes, miércoles y viernes, 08:30 a 17:30");
  assert.equal(businessHoursLabel({ ...bh, businessDays: "6" }), "sábado, 08:30 a 17:30");
  assert.equal(businessHoursLabel(null), null);
});

test("páginas del pie: todas hasta 7, con elipsis después", () => {
  assert.deepEqual(pageItems(1, 1), []);
  assert.deepEqual(pageItems(3, 2), [1, 2, 3]);
  assert.deepEqual(pageItems(9, 1), [1, 2, "ellipsis", 9]);
  assert.deepEqual(pageItems(9, 5), [1, "ellipsis", 4, 5, 6, "ellipsis", 9]);
});

// ─── Espera de 300 ms (R4.9, O1) ───────────────────────────────────────────

test("una ráfaga de eventos dentro de 300 ms es un solo pedido (R4.9)", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let calls = 0;
    const d = createDebouncer(() => calls++, 300);
    for (let i = 0; i < 5; i++) {
      d.trigger();
      mock.timers.tick(100);
    }
    assert.equal(calls, 0);
    mock.timers.tick(300);
    assert.equal(calls, 1);
    d.trigger();
    mock.timers.tick(300);
    assert.equal(calls, 2);
    d.trigger();
    d.cancel();
    mock.timers.tick(1000);
    assert.equal(calls, 2);
  } finally {
    mock.timers.reset();
  }
});

// ─── Contadores caídos (#80 B2, R4.9, R4.11) ───────────────────────────────

test("B2: solo un 403 esconde los contadores para siempre; otro error se reintenta", () => {
  const { countersFailure } = inbox;
  assert.equal(countersFailure(403), "forbidden");
  for (const status of [500, 502, 503, 404, 429, 0, undefined]) assert.equal(countersFailure(status), "retry", String(status));
});

// ─── Pestañas y filtros de los contadores (#80 B3, R2.4, D1) ───────────────

test("cambiar de pestaña conserva asesor y asignación (ahora los muestran los chips); el orden se limpia", () => {
  const { tabChangePatch, filterChips } = inbox;
  const unassigned = apply(parse("status=RESOLVED&search=bot&clientId=c1"), { kind: "unassigned" });
  const toNew = { ...unassigned, ...tabChangePatch("OPEN") };
  assert.deepEqual(buildBackendQuery(toNew), { status: "OPEN", search: "bot", clientId: "c1", assignment: "UNASSIGNED" });
  assert.equal(filterChips(toNew).some((c) => c.name === "Asignación"), true);
  const byAssignee = apply(parse("status=ACTIVE"), { kind: "assignee", id: "u1" });
  for (const tab of ["ACTIVE", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", "IN_REVIEW", "all"]) {
    assert.deepEqual(tabChangePatch(tab), { status: tab, sortBy: null, sortOrder: null }, tab);
    const next = { ...byAssignee, ...tabChangePatch(tab) };
    assert.equal(next.assigneeId, "u1", tab);
    assert.equal(next.status, tab, tab);
  }
});

test("B3: fuera de Abiertos, cliente, asesor y asignación cuentan como 'con filtros' (D1)", () => {
  assert.equal(countersFiltered(parse("status=OPEN&clientId=X")), true); // "Ver listado" del dashboard
  assert.equal(countersFiltered(parse("status=RESOLVED&assigneeId=u1")), true);
  assert.equal(countersFiltered(parse("status=all&assignment=ASSIGNED")), true);
  assert.equal(countersFiltered(parse("status=ACTIVE&clientId=X&assigneeId=u1")), false);
  assert.equal(countersFiltered(parse("status=OPEN")), false);
});

// ─── Filtros detrás del ícono: insignia, chips y pestañas (S4, S5, FC5) ─────

const ALL_FILTERS =
  "status=ACTIVE&search=bot&sortBy=createdAt&sortOrder=asc&createdFrom=2026-11-01&createdTo=2026-11-30" +
  "&clientId=c1&projectId=p1&assigneeId=u1&assignment=UNASSIGNED&criticality=HIGH,LOW&category=SUPPORT_REQUEST" +
  "&slaOutcome=COMPLIED,BREACHED_BOTH&overshootBucket=LT_1H&resolvedFrom=2026-11-16&resolvedTo=2026-11-16" +
  "&categoryConfigId=k1";

test("S5: el período de ingreso cuenta como 'con filtros' y para el estado vacío", () => {
  assert.equal(countersFiltered(parse("status=ACTIVE&createdFrom=2026-11-01&createdTo=2026-11-30")), true);
  assert.equal(countersFiltered(parse("status=OPEN&createdTo=2026-11-30")), true);
  assert.equal(hasListFilters(parse("status=ACTIVE&createdFrom=2026-11-01")), true);
});

test("S5: las pestañas piden stats con los filtros de la lista, salvo estado y orden", () => {
  // La bandeja manda a /stats los mismos parámetros que a /counters.
  const f = parse("status=all&createdFrom=2026-11-01&createdTo=2026-11-30&clientId=c1&sortBy=createdAt&sortOrder=asc");
  assert.deepEqual(countersQuery(f), { clientId: "c1", createdFrom: "2026-11-01", createdTo: "2026-11-30" });
});

test("S4: la insignia del ícono no cuenta estado, búsqueda ni orden", () => {
  const { filterChips } = inbox;
  assert.deepEqual(filterChips(parse("status=RESOLVED&search=bot&sortBy=overshoot&sortOrder=desc")), []);
  assert.deepEqual(filterChips(emptyFilters("all")), []);
  assert.equal(filterChips(parse("status=OPEN&category=SUPPORT_REQUEST&createdFrom=2026-11-01")).length, 2);
});

test("S4: un chip por filtro activo, con el nombre del filtro y lo que filtra", () => {
  const { filterChips } = inbox;
  const names = { client: "Lapacho", project: "Portal", assignee: "María Benítez" };
  assert.deepEqual(
    filterChips(parse(ALL_FILTERS), names).map((c) => [c.name, c.label]),
    [
      ["Período", "Noviembre 2026"],
      ["Cliente", "Cliente: Lapacho"],
      ["Proyecto", "Proyecto: Portal"],
      ["Asesor", "Asesor: María Benítez"],
      ["Asignación", "Sin asignar"],
      ["Criticidad", "Criticidad: Alta, Baja"],
      ["Tipo", "Tipo: Soporte"],
      ["SLA", "SLA: Cumplido, Breach Ambos"],
      ["Overshoot", "Overshoot: <1h"],
      ["Fecha de resolución", "Resolución: 16.11.2026"],
      ["Categoría interna", "Categoría interna"],
    ],
  );
  // Sin el nombre cargado todavía, el chip dice solo el filtro.
  const unnamed = filterChips(parse("clientId=c1&projectId=p1&assigneeId=u1&assignment=ASSIGNED"));
  assert.deepEqual(unnamed.map((c) => c.label), ["Cliente", "Proyecto", "Asesor", "Asignados"]);
  assert.equal(filterChips(parse("createdFrom=2026-11-16"))[0].label, "Desde 16.11.2026");
});

test("chip de SLA: los tres vencimientos juntos (enlace 'Vencidos' del Resumen) dicen 'SLA: Vencido'", () => {
  const { filterChips } = inbox;
  const sla = (qs) => filterChips(parse(qs)).find((c) => c.name === "SLA").label;
  assert.equal(sla("slaOutcome=BREACHED_RESPONSE,BREACHED_RESOLUTION,BREACHED_BOTH"), "SLA: Vencido");
  assert.equal(sla("slaOutcome=BREACHED_BOTH,BREACHED_RESPONSE,BREACHED_RESOLUTION"), "SLA: Vencido");
  // Otra combinación sigue mostrando cada resultado.
  assert.equal(sla("slaOutcome=BREACHED_RESPONSE,BREACHED_BOTH"), "SLA: Breach Respuesta, Breach Ambos");
  assert.equal(
    sla("slaOutcome=BREACHED_RESPONSE,BREACHED_RESOLUTION,BREACHED_BOTH,NO_SLA"),
    "SLA: Breach Respuesta, Breach Resolucion, Breach Ambos, Sin SLA",
  );
});

test("W3: un rango de resolución mal escrito en la URL da su chip sin romper la bandeja ni decir 'undefined'", () => {
  const { filterChips, clearFilterChips } = inbox;
  // El parser lo deja crudo (lo comparte con la bandeja vieja y el backend): el chip no puede suponer un día real.
  for (const qs of [
    "resolvedFrom=2026-11-01&resolvedTo=2026-11-99", // mismo año y mes que un -01: antes tiraba RangeError
    "resolvedFrom=2026-13-01&resolvedTo=2026-13-31",
    "resolvedFrom=2026-11-01&resolvedTo=basura",
    "resolvedFrom=noviembre",
    "resolvedTo=2026/11/30",
  ]) {
    const start = parse(qs);
    let chips;
    assert.doesNotThrow(() => {
      chips = filterChips(start);
    }, qs);
    const chip = chips.find((c) => c.name === "Fecha de resolución");
    assert.ok(chip, qs);
    assert.equal(chip.label.includes("undefined"), false, `${qs} → ${chip.label}`);
    // Se puede quitar como cualquier otro.
    assert.deepEqual(filterChips({ ...start, ...clearFilterChips(start) }), [], qs);
  }
  assert.equal(
    filterChips(parse("resolvedFrom=2026-11-01&resolvedTo=2026-11-99"))[0].label,
    "Resolución: 01.11.2026 – 2026-11-99",
  );
});

test("como antes: un rango de resolución válido da el mismo chip", () => {
  const { filterChips } = inbox;
  const label = (qs) => filterChips(parse(qs)).find((c) => c.name === "Fecha de resolución").label;
  assert.equal(label("resolvedFrom=2026-11-01&resolvedTo=2026-11-30"), "Resolución: Noviembre 2026");
  assert.equal(label("resolvedFrom=2026-11-01&resolvedTo=2026-11-15"), "Resolución: 01.11.2026 – 15.11.2026");
  assert.equal(label("resolvedFrom=2026-11-16&resolvedTo=2026-11-16"), "Resolución: 16.11.2026");
  assert.equal(label("resolvedFrom=2026-11-16"), "Resolución: Desde 16.11.2026");
  assert.equal(label("resolvedTo=2026-11-16"), "Resolución: Hasta 16.11.2026");
});

test("S4: quitar un chip quita solo ese filtro; pestaña, búsqueda y orden quedan", () => {
  const { filterChips } = inbox;
  const start = parse(ALL_FILTERS);
  const chips = filterChips(start);
  for (const chip of chips) {
    const next = { ...start, ...chip.remove };
    assert.deepEqual(
      filterChips(next).map((c) => c.name),
      chips.filter((c) => c !== chip).map((c) => c.name),
      chip.name,
    );
    for (const field of ["status", "search", "sortBy", "sortOrder"]) assert.equal(next[field], start[field], chip.name);
  }
});

test("S4: Limpiar quita todos los chips y deja pestaña, búsqueda y orden", () => {
  const { filterChips, clearFilterChips } = inbox;
  const start = parse(ALL_FILTERS);
  const next = { ...start, ...clearFilterChips(start) };
  assert.deepEqual(filterChips(next), []);
  assert.deepEqual(buildBackendQuery(next), {
    status: "OPEN,IN_PROGRESS",
    search: "bot",
    sortBy: "createdAt",
    sortOrder: "asc",
  });
});

const STATS = { OPEN: 9, IN_PROGRESS: 22, IN_REVIEW: 0, RESOLVED: 94, CLOSED: 3, TOTAL: 128 };
const tabsOf = (active, stats) => inbox.statusTabs(active, stats).map((t) => [t.value, t.label, t.count]);

test("FC5: la pestaña 'Todos' con el total aparece solo mientras status=all está activo", () => {
  assert.deepEqual(tabsOf("all", STATS)[0], ["all", "Todos", 128]);
  for (const active of ["ACTIVE", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]) {
    assert.equal(tabsOf(active, STATS).some(([value]) => value === "all"), false, active);
  }
});

test("como antes: Abiertos solo activa, En revisión si tiene tickets o está activa, conteos de /stats", () => {
  assert.deepEqual(tabsOf("OPEN", STATS), [
    ["OPEN", "Nuevo", 9],
    ["IN_PROGRESS", "En curso", 22],
    ["RESOLVED", "Resuelto", 94],
    ["CLOSED", "Cancelados", 3],
  ]);
  assert.deepEqual(tabsOf("ACTIVE", STATS)[0], ["ACTIVE", "Abiertos", 31]);
  assert.equal(tabsOf("OPEN", { ...STATS, IN_REVIEW: 2 }).some(([value]) => value === "IN_REVIEW"), true);
  assert.equal(tabsOf("IN_REVIEW", STATS).some(([value]) => value === "IN_REVIEW"), true);
  // Mientras /stats no responde, las pestañas van sin número.
  assert.deepEqual(
    tabsOf("OPEN", null).map(([, , count]) => count),
    [null, null, null, null],
  );
});

// ─── Conteos de las pestañas cuando falla /stats (W1, S5) ──────────────────

test("W1: si /stats falla con los mismos filtros, las pestañas conservan los últimos conteos", () => {
  const { statsAfterFailure } = inbox;
  const last = { key: 'o1|{"clientId":"c1"}', data: { ...STATS, IN_REVIEW: 2 } };
  const kept = statsAfterFailure(last, 'o1|{"clientId":"c1"}');
  assert.equal(kept, last);
  // Cada pestaña sigue con su número, y "En revisión" no desaparece.
  assert.deepEqual(tabsOf("OPEN", kept.data), [
    ["OPEN", "Nuevo", 9],
    ["IN_PROGRESS", "En curso", 22],
    ["IN_REVIEW", "En revisión", 2],
    ["RESOLVED", "Resuelto", 94],
    ["CLOSED", "Cancelados", 3],
  ]);
});

test("como antes (L7): si /stats falla después de cambiar los filtros u org, las pestañas quedan sin número", () => {
  const { statsAfterFailure } = inbox;
  const last = { key: 'o1|{"clientId":"c1"}', data: STATS };
  assert.equal(statsAfterFailure(last, 'o1|{"clientId":"c2"}'), null);
  assert.equal(statsAfterFailure(last, 'o2|{"clientId":"c1"}'), null);
  assert.equal(statsAfterFailure(null, 'o1|{}'), null);
  assert.deepEqual(
    tabsOf("OPEN", statsAfterFailure(last, "o1|{}")?.data ?? null).map(([, , count]) => count),
    [null, null, null, null],
  );
});
