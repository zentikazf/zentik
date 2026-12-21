// Dueño, 2026-12-21 (1A, 2A, 3A): los contadores de abiertos (Abiertos, Sin asignar, Asignados, Por cliente y
// Por asesor) pasan de Soporte al Resumen y no dependen de sus filtros; la fila de la bandeja ya no muestra la
// cuenta regresiva del SLA, pero sí el vencido y el resultado de un resuelto.
// Dueño, 2026-12-21, más tarde: Abiertos y Asignados pasan a ser tarjetas junto a los indicadores; queda
// "Falta por asignar" y no hay "Sin asignar" (es lo mismo). Por cliente y Por asesor salen (2A).
// El reloj del proceso no es el de Paraguay: si una regla usa la hora del dispositivo, estos tests fallan.
process.env.TZ = "Europe/Madrid";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const loader = require("./load-typescript.cjs");
const load = loader();
const { rowSlaChip, slaChip } = load("src/lib/tickets-inbox.ts");
const { drill } = load("src/lib/support-summary.ts");

const NOW = new Date("2026-12-21T15:00:00Z");
const NO_CHIP = { state: "none", label: "", which: null };
const openTicket = (over = {}) => ({
  status: "IN_PROGRESS",
  createdAt: "2026-12-19T15:00:00Z",
  firstResponseAt: "2026-12-19T16:00:00Z",
  responseDeadline: "2026-12-19T19:00:00Z",
  resolutionDeadline: "2026-12-23T16:00:00Z",
  slaResponseBreached: false,
  slaResolutionBreached: false,
  closedAt: null,
  ...over,
});

test("la fila no muestra la cuenta regresiva del SLA, ni lejos ni cerca del plazo", () => {
  const far = openTicket();
  assert.equal(slaChip(far, NOW).state, "ok"); // el "2d 1h" de la captura
  assert.deepEqual(rowSlaChip(far, NOW), NO_CHIP);

  const near = openTicket({ createdAt: "2026-12-11T15:00:00Z", resolutionDeadline: "2026-12-21T17:00:00Z" });
  assert.equal(slaChip(near, NOW).state, "risk"); // "Vence en 2h"
  assert.deepEqual(rowSlaChip(near, NOW), NO_CHIP);
});

test("la fila sigue mostrando el vencido y el resultado de un resuelto", () => {
  const late = openTicket({ resolutionDeadline: "2026-12-20T15:00:00Z" });
  assert.equal(rowSlaChip(late, NOW).state, "breach");
  assert.match(rowSlaChip(late, NOW).label, /^Vencido \+/);
  assert.deepEqual(rowSlaChip(late, NOW), slaChip(late, NOW));

  const resolved = openTicket({ status: "RESOLVED", closedAt: "2026-12-20T15:00:00Z" });
  assert.deepEqual(rowSlaChip(resolved, NOW), { state: "met", label: "Cumplido", which: null });
  const missed = openTicket({ status: "RESOLVED", closedAt: "2026-12-24T16:00:00Z", slaResolutionBreached: true });
  assert.deepEqual(rowSlaChip(missed, NOW), slaChip(missed, NOW));
  assert.equal(rowSlaChip(missed, NOW).state, "missed");
});

test("el detalle del ticket conserva la cuenta regresiva", () => {
  assert.equal(slaChip(openTicket(), NOW, { long: true }).state, "ok");
});

test("cada contador del Resumen abre la vista Abiertos de Soporte con su filtro, sin los filtros del Resumen", () => {
  const query = (href) => {
    const [base, qs] = href.split("?");
    assert.equal(base, "/tickets");
    return Object.fromEntries(new URLSearchParams(qs));
  };
  assert.deepEqual(query(drill.openCounter({ kind: "total" })), { status: "ACTIVE" });
  assert.deepEqual(query(drill.openCounter({ kind: "unassigned" })), { status: "ACTIVE", assignment: "UNASSIGNED" });
  assert.deepEqual(query(drill.openCounter({ kind: "assigned" })), { status: "ACTIVE", assignment: "ASSIGNED" });
  assert.deepEqual(query(drill.openCounter({ kind: "client", id: "c1" })), { status: "ACTIVE", clientId: "c1" });
  assert.deepEqual(query(drill.openCounter({ kind: "assignee", id: "u1" })), { status: "ACTIVE", assigneeId: "u1" });
});

test("Abiertos y Asignados son tarjetas del Resumen, sin sus filtros, y ya no están en Soporte", () => {
  const src = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
  const inbox = src("src/components/soporte/soporte-inbox.tsx");
  const resumen = src("src/components/soporte/resumen/soporte-resumen.tsx");
  const parts = src("src/components/soporte/resumen/resumen-parts.tsx");
  assert.doesNotMatch(inbox, /InboxCounters|ticketService\s*\.counters/);
  assert.match(resumen, /ticketService\s*\.counters\(orgId\)/); // sin filtros del Resumen (2A)
  // Ni el bloque "Abiertos ahora" ni los desplegables Por cliente / Por asesor.
  assert.doesNotMatch(resumen, /InboxCounters|Abiertos ahora/);
  assert.match(resumen, /<ResumenKpis\b[^>]*\bopen=/);
  assert.match(parts, /label="Abiertos"[\s\S]*?drill\.openCounter\(\{ kind: 'total' \}\)/);
  assert.match(parts, /label="Asignados"[\s\S]*?drill\.openCounter\(\{ kind: 'assigned' \}\)/);
  assert.match(parts, /label="Falta por asignar"/);
  assert.doesNotMatch(parts, /label="Sin asignar"/);
  assert.match(src("src/components/soporte/ticket-row.tsx"), /rowSlaChip\(ticket, now\)/);
});
