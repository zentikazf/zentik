// #80 C: las funciones puras de los filtros de la bandeja (/tickets). Viven en `src/lib/tickets-filters.ts`
// porque el hook importa `next/navigation` y este runner no lo puede cargar.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const {
  parseFiltersFromSearchParams,
  serializeFilters,
  buildBackendQuery,
  emptyFilters,
} = loader()("src/lib/tickets-filters.ts");

const parse = (qs) => parseFiltersFromSearchParams(new URLSearchParams(qs));

// Query completo que ya escribía la bandeja vieja (todas las facetas de hoy).
const OLD_FULL =
  "status=RESOLVED&search=factura&clientId=c1&projectId=p1&categoryConfigId=k1&assigneeId=u1" +
  "&criticality=HIGH%2CLOW&category=SUPPORT_REQUEST&slaOutcome=COMPLIED%2CNO_SLA&overshootBucket=LT_1H" +
  "&resolvedFrom=2026-11-01&resolvedTo=2026-11-30&sortBy=overshoot&sortOrder=desc";

test("como antes: un query de la bandeja vieja se lee igual, sin asignación (R1.2)", () => {
  assert.deepEqual(parse(OLD_FULL), {
    status: "RESOLVED",
    search: "factura",
    clientId: "c1",
    projectId: "p1",
    categoryConfigId: "k1",
    assigneeId: "u1",
    assignment: null,
    criticality: ["HIGH", "LOW"],
    category: ["SUPPORT_REQUEST"],
    slaOutcome: ["COMPLIED", "NO_SLA"],
    overshootBucket: "LT_1H",
    resolvedFrom: "2026-11-01",
    resolvedTo: "2026-11-30",
    sortBy: "overshoot",
    sortOrder: "desc",
  });
});

test("como antes: sin query, la pestaña es Nuevo y no hay filtros; basura se descarta", () => {
  assert.deepEqual(parse(""), emptyFilters("OPEN"));
  const junk = parse("status=FOO&criticality=HIGH,NOPE&overshootBucket=XX&sortBy=zzz");
  assert.equal(junk.status, "OPEN");
  assert.deepEqual(junk.criticality, ["HIGH"]);
  assert.equal(junk.overshootBucket, null);
  assert.equal(junk.sortBy, null);
});

test("como antes: escribir los filtros de la bandeja vieja da el mismo query (cookie y URL, R1.3)", () => {
  assert.equal(serializeFilters(parse(OLD_FULL)).toString(), OLD_FULL);
  // Nuevo es la pestaña por defecto: no se escribe.
  assert.equal(serializeFilters(parse("status=OPEN&search=x")).toString(), "search=x");
});

test("como antes: el pedido al backend de una pestaña de hoy no cambia", () => {
  assert.deepEqual(buildBackendQuery(parse(OLD_FULL)), {
    status: "RESOLVED",
    search: "factura",
    clientId: "c1",
    projectId: "p1",
    categoryConfigId: "k1",
    assigneeId: "u1",
    criticality: "HIGH,LOW",
    category: "SUPPORT_REQUEST",
    slaOutcome: "COMPLIED,NO_SLA",
    overshootBucket: "LT_1H",
    resolvedFrom: "2026-11-01",
    resolvedTo: "2026-11-30",
    sortBy: "overshoot",
    sortOrder: "desc",
  });
  // "Ver todos los tickets" no manda estado.
  assert.deepEqual(buildBackendQuery(parse("status=all")), {});
});

test("una cookie guardada por la bandeja vieja abre la nueva con los mismos filtros (R1.3)", () => {
  const oldCookie = "status=IN_PROGRESS&clientId=c9&criticality=CRITICAL";
  const filters = parse(oldCookie);
  assert.equal(filters.status, "IN_PROGRESS");
  assert.equal(filters.clientId, "c9");
  assert.deepEqual(filters.criticality, ["CRITICAL"]);
  assert.equal(filters.assignment, null);
  assert.equal(serializeFilters(filters).toString(), oldCookie);
});

test("vista Abiertos: ACTIVE se lee, se guarda y pide Nuevo + En curso (R4.8, D2)", () => {
  const f = parse("status=ACTIVE");
  assert.equal(f.status, "ACTIVE");
  assert.equal(serializeFilters(f).toString(), "status=ACTIVE");
  assert.deepEqual(buildBackendQuery(f), { status: "OPEN,IN_PROGRESS" });
});

test("assignment: se lee, se guarda y llega al backend; un valor inválido se descarta (R4.6)", () => {
  for (const value of ["UNASSIGNED", "ASSIGNED"]) {
    const f = parse(`status=ACTIVE&assignment=${value}`);
    assert.equal(f.assignment, value);
    assert.equal(serializeFilters(f).toString(), `status=ACTIVE&assignment=${value}`);
    assert.deepEqual(buildBackendQuery(f), { status: "OPEN,IN_PROGRESS", assignment: value });
  }
  assert.equal(parse("assignment=OTRO").assignment, null);
});

test("assignment vacío no viaja al backend: el backend responde 400 (O4)", () => {
  const f = { ...parse("status=ACTIVE"), assignment: null };
  assert.equal("assignment" in buildBackendQuery(f), false);
  assert.equal(serializeFilters(f).has("assignment"), false);
});

test("assigneeId: se lee, se guarda y llega al backend (R4.6)", () => {
  const f = parse("status=ACTIVE&assigneeId=u7");
  assert.equal(f.assigneeId, "u7");
  assert.equal(serializeFilters(f).toString(), "status=ACTIVE&assigneeId=u7");
  assert.deepEqual(buildBackendQuery(f), { status: "OPEN,IN_PROGRESS", assigneeId: "u7" });
});

test("Limpiar filtros deja la pestaña activa y nada más (D15)", () => {
  const cleared = emptyFilters("RESOLVED");
  assert.equal(serializeFilters(cleared).toString(), "status=RESOLVED");
  assert.deepEqual(buildBackendQuery(cleared), { status: "RESOLVED" });
  assert.deepEqual(parse(serializeFilters(cleared).toString()), cleared);
});
