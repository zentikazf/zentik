// esperando-cliente (front, T10 del ledger del backend): el lado de pantalla de TKWAIT-R1..R12. El backend valida y
// cambia los estados; acá se prueban los mapas, las transiciones que ofrece el selector, el SLA en pausa, el
// historial, la pestaña de la bandeja y el enlace del Resumen.
// El reloj del proceso no es el de Paraguay: si una regla usa la hora del dispositivo, estos tests fallan.
process.env.TZ = "Europe/Madrid";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const load = loader();
// Se cargan dentro de cada test: un módulo que todavía no existe falla solo los tests que lo usan.
const machine = () => load("src/components/tickets/ticket-status-machine.ts");
const inbox = () => load("src/lib/tickets-inbox.ts");
const filters = () => load("src/lib/tickets-filters.ts");
const summary = () => load("src/lib/support-summary.ts");
const events = () => load("src/lib/ticket-event-text.ts");

const statusEvent = (over) => ({
  id: "e1",
  ticketId: "t1",
  type: "STATUS_CHANGE",
  fromValue: "WAITING_CLIENT",
  toValue: "IN_PROGRESS",
  source: "SYSTEM",
  metadata: null,
  userId: "client-user",
  createdAt: "2026-12-02T12:00:00Z",
  ...over,
});

test("[TKWAIT-R1] el estado se llama «Esperando al cliente» y el selector lo ofrece desde Nuevo y En curso", () => {
  const m = machine();
  assert.equal(m.STATUS_LABEL.WAITING_CLIENT, "Esperando al cliente");
  assert.deepEqual(m.getSelectableTransitions("OPEN"), ["OPEN", "IN_PROGRESS", "WAITING_CLIENT"]);
  assert.deepEqual(m.getSelectableTransitions("IN_PROGRESS"), ["IN_PROGRESS", "RESOLVED", "OPEN", "WAITING_CLIENT"]);
  assert.equal(m.canTransition("OPEN", "WAITING_CLIENT"), true);
  assert.equal(m.canTransition("IN_PROGRESS", "WAITING_CLIENT"), true);
  // Mientras espera, la tarea del kanban sigue En desarrollo (el backend la mapea a IN_PROGRESS): sin "Kanban: X".
  assert.equal(inbox().kanbanLabel("WAITING_CLIENT", "IN_PROGRESS"), null);
  assert.equal(inbox().kanbanLabel("WAITING_CLIENT", "DONE"), "Completada");
});

test("[TKWAIT-R2] desde Resuelto y Cancelado el selector no ofrece la espera", () => {
  const m = machine();
  assert.deepEqual(m.getSelectableTransitions("RESOLVED"), ["RESOLVED", "IN_PROGRESS"]);
  assert.deepEqual(m.getSelectableTransitions("CLOSED"), ["CLOSED", "OPEN"]);
  assert.equal(m.canTransition("RESOLVED", "WAITING_CLIENT"), false);
  assert.equal(m.canTransition("CLOSED", "WAITING_CLIENT"), false);
});

test("[TKWAIT-R5] un ticket en espera sale a En curso o Resuelto desde el selector, o con «Cancelar ticket»", () => {
  const m = machine();
  assert.deepEqual(m.getSelectableTransitions("WAITING_CLIENT"), ["WAITING_CLIENT", "IN_PROGRESS", "RESOLVED"]);
  assert.equal(m.canTransition("WAITING_CLIENT", "OPEN"), false);
  assert.equal(m.canCancel("WAITING_CLIENT"), true);
  // como antes
  assert.equal(m.canCancel("RESOLVED"), false);
  assert.equal(m.canCancel("IN_PROGRESS"), true);
});

test("[TKWAIT-R4] en espera el SLA queda en pausa: no vence mientras espera, y lo vencido antes sigue vencido", () => {
  const i = inbox();
  const waiting = {
    status: "WAITING_CLIENT",
    createdAt: "2026-12-01T12:00:00Z",
    responseDeadline: "2026-12-01T14:00:00Z",
    firstResponseAt: "2026-12-01T13:00:00Z",
    resolutionDeadline: "2026-12-02T12:00:00Z",
    waitingSince: "2026-12-01T18:00:00Z",
    slaResponseBreached: false,
    slaResolutionBreached: false,
  };
  const now = new Date("2026-12-04T12:00:00Z"); // el plazo de resolución ya pasó, durante la espera
  const card = i.slaDeadlineCard(waiting, now);
  assert.equal(card.response.state, "met");
  assert.equal(card.resolution.state, "none");
  assert.equal(card.resolution.label, "En pausa");
  // El consumo se congela al entrar en la espera: 6 h de un plazo de 24 h.
  assert.equal(card.resolution.progress, 0.25);
  assert.deepEqual(i.slaChip(waiting, now), { state: "none", label: "", which: null });

  // Vencido antes de entrar en la espera: sigue vencido.
  const breached = { ...waiting, waitingSince: "2026-12-03T12:00:00Z", slaResolutionBreached: true };
  assert.equal(i.slaDeadlineCard(breached, now).resolution.state, "breach");
  assert.equal(i.slaChip(breached, now).state, "breach");

  // como antes: En curso sin espera vence con el reloj.
  const open = { ...waiting, status: "IN_PROGRESS", waitingSince: null };
  assert.equal(i.slaDeadlineCard(open, now).resolution.state, "breach");
});

test("[TKWAIT-R6] el historial muestra que la respuesta del cliente sacó el ticket de la espera", () => {
  const { describeEvent } = events();
  assert.equal(describeEvent(statusEvent()), "Estado: Esperando al cliente → En curso · respondió el cliente");
  // Un cambio del equipo (fuente Tickets) no dice que respondió el cliente.
  assert.equal(describeEvent(statusEvent({ source: "TICKET", userId: "u1" })), "Estado: Esperando al cliente → En curso");
  // como antes
  assert.equal(describeEvent(statusEvent({ fromValue: "OPEN", source: "TICKET" })), "Estado: Nuevo → En curso");
});

test("[TKWAIT-R8] un ticket cerrado por inactividad se muestra como «Cerrado por inactividad del cliente»", () => {
  const m = machine();
  assert.equal(
    m.ticketStatusLabel({ status: "CLOSED", closeReason: "CLIENT_INACTIVITY" }),
    "Cerrado por inactividad del cliente",
  );
  assert.equal(m.ticketStatusLabel({ status: "CLOSED", closeReason: "DUPLICATE" }), "Cancelado");
  assert.equal(m.ticketStatusLabel({ status: "CLOSED", closeReason: null }), "Cancelado");
  // Reabrir no borra `closeReason`: manda el estado.
  assert.equal(m.ticketStatusLabel({ status: "OPEN", closeReason: "CLIENT_INACTIVITY" }), "Nuevo");

  const { describeEvent } = events();
  const close = statusEvent({ toValue: "CLOSED", metadata: { reason: "CLIENT_INACTIVITY" }, userId: null });
  assert.equal(describeEvent(close), "Estado: Esperando al cliente → Cerrado por inactividad del cliente");
  // como antes: el cierre automático por cliente deshabilitado sigue diciendo Cancelado.
  assert.equal(
    describeEvent({ ...close, fromValue: "IN_PROGRESS", metadata: { reason: "CLIENT_DISABLED" } }),
    "Estado: En curso → Cancelado",
  );
});

test("[TKWAIT-R12] el Resumen filtra «Esperando al cliente» y su número lleva a esa pestaña de la bandeja", () => {
  const s = summary();
  const f = filters();
  const i = inbox();
  const period = "createdFrom=2026-11-01&createdTo=2026-11-30";
  assert.equal(s.parseResumenParams(new URLSearchParams(`status=WAITING_CLIENT&${period}`), "2026-12-03").status, "WAITING_CLIENT");

  const all = s.parseResumenParams(new URLSearchParams(period), "2026-12-03");
  const href = s.drill.status(all, "WAITING_CLIENT");
  assert.equal(href, `/tickets?status=WAITING_CLIENT&${period}`);
  const landed = f.parseFiltersFromSearchParams(new URLSearchParams(href.split("?")[1]));
  assert.equal(landed.status, "WAITING_CLIENT");
  assert.equal(f.buildBackendQuery(landed).status, "WAITING_CLIENT");

  // La pestaña de la bandeja, con el conteo de /stats, aparece si hay tickets en espera o si está elegida. Dice
  // «En espera» para que las seis pestañas entren en una línea (dueño, 2026-12-21: 3A); el estado sigue llamándose
  // «Esperando al cliente».
  const STATS = { OPEN: 9, IN_PROGRESS: 22, IN_REVIEW: 0, RESOLVED: 94, CLOSED: 3, WAITING_CLIENT: 4, TOTAL: 132 };
  const tabs = i.statusTabs("OPEN", STATS).map((t) => [t.value, t.label, t.count]);
  assert.deepEqual(tabs[2], ["WAITING_CLIENT", "En espera", 4]);
  const none = { ...STATS, WAITING_CLIENT: 0 };
  assert.equal(i.statusTabs("OPEN", none).some((t) => t.value === "WAITING_CLIENT"), false);
  assert.equal(i.statusTabs("WAITING_CLIENT", none).some((t) => t.value === "WAITING_CLIENT"), true);
  assert.deepEqual(i.emptyStateText("WAITING_CLIENT", false), { title: "No hay tickets esperando al cliente", hint: null });
});

// ─── Decisión del dueño S10 (ledger del backend, 2026-12-11) ────────────────

test("[TKWAIT-R21] el portal muestra el cierre por inactividad con el dato sí/no del backend, sin el motivo", () => {
  const m = machine();
  assert.equal(m.isInactivityClose({ status: "CLOSED", closedByInactivity: true }), true);
  assert.equal(m.portalStatusLabel({ status: "CLOSED", closedByInactivity: true }), "Cerrado por inactividad del cliente");
  assert.equal(m.portalStatusLabel({ status: "CLOSED", closedByInactivity: false }), "Cancelado");
  // como antes: sin el dato (backend viejo) un cancelado sigue diciendo Cancelado.
  assert.equal(m.portalStatusLabel({ status: "CLOSED" }), "Cancelado");
  // Reabierto: manda el estado.
  assert.equal(m.isInactivityClose({ status: "OPEN", closedByInactivity: true }), false);
});

test("[S10 2A] el portal le dice al cliente «Esperando tu respuesta»; el equipo sigue viendo «Esperando al cliente»", () => {
  const m = machine();
  assert.equal(m.portalStatusLabel({ status: "WAITING_CLIENT" }), "Esperando tu respuesta");
  assert.equal(m.PORTAL_STATUS_LABEL.WAITING_CLIENT, "Esperando tu respuesta");
  assert.equal(m.STATUS_LABEL.WAITING_CLIENT, "Esperando al cliente");
  assert.equal(m.portalStatusLabel({ status: "IN_PROGRESS" }), "En curso");
});

test("[S10 3A] «siguen abiertos» con Estado Todos lista Nuevo, En curso y En espera; la pestaña Abiertos no cambia", () => {
  const s = summary();
  const f = filters();
  const i = inbox();
  const period = "createdFrom=2026-11-01&createdTo=2026-11-30";
  const all = s.parseResumenParams(new URLSearchParams(period), "2026-12-03");
  const href = s.drill.breachedOpen(all);
  const landed = f.parseFiltersFromSearchParams(new URLSearchParams(href.split("?")[1]));
  assert.equal(landed.status, "ACTIVE_OR_WAITING");
  assert.equal(f.buildBackendQuery(landed).status, "OPEN,IN_PROGRESS,WAITING_CLIENT");
  assert.deepEqual(landed.slaOutcome, ["BREACHED_RESPONSE", "BREACHED_RESOLUTION", "BREACHED_BOTH"]);
  // como antes: la pestaña Abiertos pide Nuevo + En curso.
  const active = f.parseFiltersFromSearchParams(new URLSearchParams("status=ACTIVE"));
  assert.equal(f.buildBackendQuery(active).status, "OPEN,IN_PROGRESS");
  // Como "Todos" y "Abiertos": su pestaña aparece solo mientras está elegida, con el conteo de /stats.
  const STATS = { OPEN: 1, IN_PROGRESS: 2, IN_REVIEW: 0, RESOLVED: 0, CLOSED: 0, WAITING_CLIENT: 4, TOTAL: 7 };
  const tab = i.statusTabs("ACTIVE_OR_WAITING", STATS).find((t) => t.value === "ACTIVE_OR_WAITING");
  assert.deepEqual(tab, { value: "ACTIVE_OR_WAITING", label: "Abiertos y en espera", count: 7 });
  assert.equal(i.statusTabs("OPEN", STATS).some((t) => t.value === "ACTIVE_OR_WAITING"), false);
  assert.deepEqual(i.emptyStateText("ACTIVE_OR_WAITING", false), {
    title: "No hay tickets abiertos ni esperando al cliente",
    hint: null,
  });
});
