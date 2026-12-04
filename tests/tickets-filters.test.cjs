// #80 C: las funciones puras de los filtros de la bandeja (/tickets). Viven en `src/lib/tickets-filters.ts`
// porque el hook importa `next/navigation` y este runner no lo puede cargar.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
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

test("como antes: un query de la bandeja vieja se lee igual, sin asignación ni período de ingreso (R1.2, FC1)", () => {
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
    createdFrom: null,
    createdTo: null,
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

// ─── Período de ingreso: createdFrom / createdTo (FC1) ─────────────────────

const CREATED = "status=all&createdFrom=2026-11-01&createdTo=2026-11-30";

test("FC1: el período de ingreso se lee y se vuelve a escribir igual en la URL", () => {
  const f = parse(CREATED);
  assert.equal(f.createdFrom, "2026-11-01");
  assert.equal(f.createdTo, "2026-11-30");
  assert.equal(serializeFilters(f).toString(), CREATED);
  // Cada borde viaja solo: "Desde" sin "Hasta" y al revés.
  assert.equal(serializeFilters(parse("createdFrom=2026-11-16")).toString(), "createdFrom=2026-11-16");
  assert.equal(serializeFilters(parse("createdTo=2026-11-16")).toString(), "createdTo=2026-11-16");
});

test("FC1: un período de ingreso que no es YYYY-MM-DD se descarta", () => {
  for (const bad of ["ayer", "2026-1-05", "2026-13-01", "2026-02-30", "2026-11-01T00:00:00Z", "16.11.2026", ""]) {
    const f = parse(`createdFrom=${encodeURIComponent(bad)}&createdTo=${encodeURIComponent(bad)}`);
    assert.equal(f.createdFrom, null, `createdFrom=${bad}`);
    assert.equal(f.createdTo, null, `createdTo=${bad}`);
    assert.equal(serializeFilters(f).toString(), "", `serializado de ${bad}`);
  }
  // Un día que existe solo en año bisiesto se acepta.
  assert.equal(parse("createdFrom=2028-02-29").createdFrom, "2028-02-29");
});

test("FC1: el período de ingreso llega al backend junto a los demás filtros", () => {
  assert.deepEqual(buildBackendQuery(parse(CREATED)), { createdFrom: "2026-11-01", createdTo: "2026-11-30" });
  assert.deepEqual(buildBackendQuery(parse("status=ACTIVE&clientId=c1&createdFrom=2026-11-16")), {
    status: "OPEN,IN_PROGRESS",
    clientId: "c1",
    createdFrom: "2026-11-16",
  });
});

test("FC1: Limpiar filtros deja el período de ingreso vacío", () => {
  const cleared = emptyFilters("all");
  assert.equal(cleared.createdFrom, null);
  assert.equal(cleared.createdTo, null);
  assert.equal("createdFrom" in buildBackendQuery(cleared), false);
  assert.equal("createdTo" in buildBackendQuery(cleared), false);
});

// ─── Servicio: stats y summary con filtros (FC3) ───────────────────────────
// `api-client` falso: anota la URL que pediría cada llamada.
function loadTicketService() {
  const urls = [];
  const api = {
    get: (url) => {
      urls.push(url);
      return Promise.resolve({ data: null });
    },
  };
  const { ticketService } = loader({ "@/lib/api-client": { api } })("src/services/ticket.service.ts");
  return { ticketService, urls };
}

test("FC3: como antes, stats sin filtros pide las de toda la org", async () => {
  const { ticketService, urls } = loadTicketService();
  await ticketService.stats("o1");
  await ticketService.stats("o1", {});
  assert.deepEqual(urls, ["/organizations/o1/tickets/stats", "/organizations/o1/tickets/stats"]);
});

test("FC3: stats con filtros los manda en el query (sin vacíos)", async () => {
  const { ticketService, urls } = loadTicketService();
  await ticketService.stats("o1", { clientId: "c1", createdFrom: "2026-11-01", createdTo: "2026-11-30", search: "" });
  assert.deepEqual(urls, ["/organizations/o1/tickets/stats?clientId=c1&createdFrom=2026-11-01&createdTo=2026-11-30"]);
});

test("FC3: summary pide el resumen del período con los filtros", async () => {
  const { ticketService, urls } = loadTicketService();
  await ticketService.summary("o1", { createdFrom: "2026-11-01", createdTo: "2026-11-30", status: "RESOLVED" });
  assert.deepEqual(urls, ["/organizations/o1/tickets/summary?createdFrom=2026-11-01&createdTo=2026-11-30&status=RESOLVED"]);
});

// ─── Cookie de cada bandeja (#80 B1, R7.3) ─────────────────────────────────
// El hook se carga con React, next/navigation y las cookies falsos: los efectos corren al llamarlo.
const LEGACY_KEY = "zentikk.last_tickets_query";
function mountHook(jar, query, options) {
  const replaced = [];
  const react = {
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useRef: (value) => ({ current: value }),
    useEffect: (fn) => fn(),
  };
  const navigation = {
    useSearchParams: () => new URLSearchParams(query),
    useRouter: () => ({ replace: (url) => replaced.push(url) }),
    usePathname: () => "/tickets",
  };
  const cookies = {
    getCookie: (name) => (name in jar ? jar[name] : null),
    setCookie: (name, value) => {
      jar[name] = value;
    },
  };
  const hookModule = loader({ react, "next/navigation": navigation, "@/lib/cookies": cookies })(
    "src/hooks/use-tickets-filters.ts",
  );
  return { hook: hookModule.useTicketsFilters(options), replaced, hookModule };
}

test("B1: la bandeja nueva guarda en su cookie; la vieja no hereda ACTIVE, assignment ni assigneeId (R7.3)", () => {
  const { counterFilterPatch } = loader()("src/lib/tickets-inbox.ts");
  const jar = { [LEGACY_KEY]: "status=RESOLVED" };
  const { hookModule } = mountHook(jar, "", undefined);
  const inboxKey = hookModule.INBOX_COOKIE_KEY;
  assert.notEqual(inboxKey, LEGACY_KEY);

  // Bandeja nueva: clic en "Sin asignar" y después en un asesor.
  let current = mountHook(jar, "status=RESOLVED", { cookieKey: inboxKey });
  current.hook.applyFilters(counterFilterPatch(current.hook.filters, { kind: "unassigned" }));
  assert.equal(jar[inboxKey], "status=ACTIVE&assignment=UNASSIGNED");
  current = mountHook(jar, jar[inboxKey], { cookieKey: inboxKey });
  current.hook.applyFilters(counterFilterPatch(current.hook.filters, { kind: "assignee", id: "u1" }));
  assert.equal(jar[inboxKey], "status=ACTIVE&assigneeId=u1");
  // La cookie de la bandeja vieja no cambió.
  assert.equal(jar[LEGACY_KEY], "status=RESOLVED");

  // Interruptor apagado: la bandeja vieja restaura lo suyo, sin ACTIVE ni asignación.
  const legacy = mountHook(jar, "", undefined);
  assert.deepEqual(legacy.replaced, ["/tickets?status=RESOLVED"]);
});

test("B1: la bandeja nueva lee la cookie vieja solo si la suya no existe (R1.3)", () => {
  const { INBOX_COOKIE_KEY } = mountHook({}, "", undefined).hookModule;
  const jar = { [LEGACY_KEY]: "status=IN_PROGRESS&clientId=c9" };
  assert.deepEqual(mountHook(jar, "", { cookieKey: INBOX_COOKIE_KEY }).replaced, [
    "/tickets?status=IN_PROGRESS&clientId=c9",
  ]);
  jar[INBOX_COOKIE_KEY] = "status=CLOSED";
  assert.deepEqual(mountHook(jar, "", { cookieKey: INBOX_COOKIE_KEY }).replaced, ["/tickets?status=CLOSED"]);
  // Si la suya existe vacía (filtros limpios en Nuevo), no vuelve a la vieja.
  jar[INBOX_COOKIE_KEY] = "";
  assert.deepEqual(mountHook(jar, "", { cookieKey: INBOX_COOKIE_KEY }).replaced, []);
});

test("B1: como antes, la bandeja vieja usa su cookie de siempre", () => {
  const jar = {};
  const legacy = mountHook(jar, "status=OPEN", undefined);
  legacy.hook.applyFilters({ status: "CLOSED" });
  assert.deepEqual(jar, { [LEGACY_KEY]: "status=CLOSED" });
  legacy.hook.resetFilters();
  assert.deepEqual(jar, { [LEGACY_KEY]: "" });
});

// ─── El período de ingreso no se guarda en la cookie (resilience-1) ────────
// "7 días" se guardaría como fechas fijas: una semana después la bandeja escondería los tickets nuevos.

const PERIOD_7D = "createdFrom=2026-11-27&createdTo=2026-12-03"; // presetRange('7d', '2026-12-03')

test("la cookie no guarda el período de ingreso; los demás filtros se guardan igual que antes", () => {
  const { cookieQuery } = loader()("src/lib/tickets-filters.ts");
  assert.equal(cookieQuery(parse(`${OLD_FULL}&${PERIOD_7D}`)), serializeFilters(parse(OLD_FULL)).toString());
  // Como antes: sin período, lo mismo que `serializeFilters`.
  assert.equal(cookieQuery(parse(OLD_FULL)), serializeFilters(parse(OLD_FULL)).toString());
  assert.equal(cookieQuery(parse(`status=ACTIVE&assignment=UNASSIGNED&${PERIOD_7D}`)), "status=ACTIVE&assignment=UNASSIGNED");
  // Solo el período: la cookie queda vacía (filtros limpios), no vuelve a la de la bandeja vieja.
  assert.equal(cookieQuery(parse(PERIOD_7D)), "");
});

test("elegir '7 días' lo pone en la URL pero no en la cookie de ninguna de las dos bandejas", () => {
  const { INBOX_COOKIE_KEY } = mountHook({}, "", undefined).hookModule;
  for (const options of [{ cookieKey: INBOX_COOKIE_KEY }, undefined]) {
    const key = options ? INBOX_COOKIE_KEY : LEGACY_KEY;
    const jar = {};
    const { hook, replaced } = mountHook(jar, "status=all&clientId=c1", options);
    hook.applyFilters({ createdFrom: "2026-11-27", createdTo: "2026-12-03" });
    assert.deepEqual(replaced, [`/tickets?status=all&clientId=c1&${PERIOD_7D}`], key);
    assert.equal(jar[key], "status=all&clientId=c1", key);
  }
});

test("bandeja vieja (interruptor apagado): el período de la URL no llega al backend (spec-4)", () => {
  const { withoutCreatedPeriod } = loader()("src/lib/tickets-filters.ts");
  // Pedido idéntico al de antes para cualquier URL, también la de un enlace del Resumen.
  assert.deepEqual(buildBackendQuery(withoutCreatedPeriod(parse(`${OLD_FULL}&${PERIOD_7D}`))), buildBackendQuery(parse(OLD_FULL)));
  assert.deepEqual(buildBackendQuery(withoutCreatedPeriod(parse(`status=all&${PERIOD_7D}`))), {});
  // No toca los filtros que recibe.
  const f = parse(PERIOD_7D);
  withoutCreatedPeriod(f);
  assert.equal(f.createdFrom, "2026-11-27");
});

// ─── Proyectos del cliente elegido en el panel de filtros (W2) ─────────────
// `useClientProjectOptions` vive en un .tsx: `load-typescript.cjs` no transpila JSX, así que el archivo se
// transpila acá con JSX y sus `@/lib/*` se cargan con el loader de siempre. React falso con estado entre renders y
// efectos como los de React: corren de nuevo solo si cambia una dependencia, después de limpiar el anterior.
function mountClientProjectOptions() {
  return mountProjectsHook("src/components/tickets/tickets-facets-panel.tsx", (exports, enabled, clientId) =>
    exports.useClientProjectOptions(enabled, clientId),
  );
}

// El mismo arnés para cualquier hook de un .tsx que carga proyectos por cliente.
function mountProjectsHook(relFile, callHook) {
  const pending = new Map(); // url → { resolve, reject } del pedido en vuelo
  const api = { get: (url) => new Promise((resolve, reject) => pending.set(url, { resolve, reject })) };
  const state = [];
  const effects = [];
  let stateCursor = 0;
  let effectCursor = 0;
  let dirty = false;
  const react = {
    useState: (initial) => {
      const i = stateCursor++;
      if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial;
      const setState = (next) => {
        const value = typeof next === "function" ? next(state[i]) : next;
        if (!Object.is(value, state[i])) dirty = true;
        state[i] = value;
      };
      return [state[i], setState];
    },
    useEffect: (fn, deps) => {
      const i = effectCursor++;
      const prev = effects[i];
      if (prev && deps.every((d, k) => Object.is(d, prev.deps[k]))) return;
      if (prev && typeof prev.cleanup === "function") prev.cleanup();
      effects[i] = { deps, cleanup: fn() };
    },
    useMemo: (fn) => fn(),
  };
  const stubs = {
    react,
    "@/lib/api-client": { api },
    "@/providers/org-provider": { useOrg: () => ({ orgId: "o1" }) },
    "@/hooks/use-staff-members": { useStaffMembers: () => [] },
  };
  const load = loader(stubs);
  const file = path.resolve(relFile);
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  });
  const mod = new Module(file, module);
  // Los componentes de UI e íconos solo se usan al renderizar JSX, que esta prueba no hace.
  // Los `@/…` que son .ts (lib, máquina de estados) se cargan de verdad; los .tsx de UI quedan vacíos.
  const isTs = (id) => id.startsWith("@/") && fs.existsSync(path.resolve(`src/${id.slice(2)}.ts`));
  mod.require = (id) => (id in stubs ? stubs[id] : isTs(id) ? load(`src/${id.slice(2)}.ts`) : {});
  mod._compile(outputText, file);
  // Como React: un setState durante los efectos vuelve a renderizar hasta que el estado no cambia.
  const render = (...args) => {
    let result;
    for (let pass = 0; pass === 0 || dirty; pass++) {
      if (pass > 10) throw new Error("el hook no se estabiliza");
      dirty = false;
      stateCursor = 0;
      effectCursor = 0;
      result = callHook(mod.exports, ...args);
    }
    return result;
  };
  // Sin cliente, el pedido es el de todos los proyectos de la org.
  const respond = async (clientId, data) => {
    const url = `/organizations/o1/projects?${clientId ? `clientId=${clientId}` : "limit=100"}`;
    pending.get(url).resolve({ data });
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { render, respond };
}

const PROJECTS_A = [{ id: "pA", name: "Portal A" }];
const PROJECTS_B = [{ id: "pB", name: "Portal B" }];

test("W2: si cambia el cliente antes de que lleguen sus proyectos, la respuesta vieja no pisa a la nueva", async () => {
  const { render, respond } = mountClientProjectOptions();
  render(true, "A");
  render(true, "B");
  await respond("B", PROJECTS_B);
  await respond("A", PROJECTS_A); // la de A llega última
  assert.deepEqual(render(true, "B").projects, PROJECTS_B);
});

test("W2: mientras el cliente nuevo no responde, no se ofrecen los proyectos del anterior", async () => {
  const { render, respond } = mountClientProjectOptions();
  render(true, "A");
  await respond("A", PROJECTS_A);
  assert.deepEqual(render(true, "A").projects, PROJECTS_A);
  assert.deepEqual(render(true, "B").projects, []);
});

test("como antes: elegir otro cliente carga sus proyectos; sin cliente, ninguno", async () => {
  const { render, respond } = mountClientProjectOptions();
  assert.deepEqual(render(true, null).projects, []);
  render(true, "A");
  await respond("A", PROJECTS_A);
  assert.deepEqual(render(true, "A").projects, PROJECTS_A);
  render(true, "B");
  await respond("B", { data: PROJECTS_B }); // también con la forma paginada { data }
  assert.deepEqual(render(true, "B").projects, PROJECTS_B);
  assert.deepEqual(render(true, null).projects, []);
});

// ─── Proyectos del filtro del Resumen: la misma carrera que W2 ─────────────
function mountResumenFilterOptions() {
  return mountProjectsHook("src/components/soporte/resumen/resumen-filters.tsx", (exports, clientId) =>
    exports.useFilterOptions(clientId),
  );
}
const OPTIONS_A = [{ value: "pA", label: "Portal A" }];
const OPTIONS_B = [{ value: "pB", label: "Portal B" }];

test("Resumen: si cambia el cliente antes de que lleguen sus proyectos, la respuesta vieja no pisa a la nueva", async () => {
  const { render, respond } = mountResumenFilterOptions();
  render("A");
  render("B");
  await respond("B", PROJECTS_B);
  await respond("A", PROJECTS_A); // la de A llega última
  assert.deepEqual(render("B").projects, OPTIONS_B);
});

test("Resumen: mientras el cliente nuevo no responde, no se ofrecen los proyectos del anterior", async () => {
  const { render, respond } = mountResumenFilterOptions();
  render("A");
  await respond("A", PROJECTS_A);
  assert.deepEqual(render("A").projects, OPTIONS_A);
  assert.deepEqual(render("B").projects, []);
});

test("como antes (Resumen): sin cliente ofrece los proyectos de la org; con cliente, los suyos", async () => {
  const { render, respond } = mountResumenFilterOptions();
  render(null);
  await respond(null, { data: PROJECTS_A }); // también con la forma paginada { data }
  assert.deepEqual(render(null).projects, OPTIONS_A);
  render("B");
  await respond("B", PROJECTS_B);
  assert.deepEqual(render("B").projects, OPTIONS_B);
});
