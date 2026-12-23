const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const loader = require("./load-typescript.cjs");
const view = loader()("src/components/soporte/resumen-boardui/chart-view.ts");

const ROOT = join(__dirname, "..");
// The loader runs the module in its own context: copy its objects so deepEqual compares only their fields.
const headline = (...args) => ({ ...view.chartHeadline(...args) });
const days = (from, n) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { day: d.toISOString().slice(0, 10), created: 0, resolved: 0, breached: 0, resolvedNotBreached: 0 };
  });

test("[BOARDUI-S8] the day axis names the month on the first label and where it changes", () => {
  const period = days("2026-11-19", 30);
  const step = view.axisStep(period.length);
  assert.equal(step, 3);
  const labels = period.map((_, i) => view.axisLabel(period, i, step));
  assert.deepEqual(
    labels.filter((l) => l !== null),
    ["19 nov", "22", "25", "28", "1 dic", "4", "7", "10", "13", "16"],
  );
  assert.equal(labels[1], null);
  // A short period labels every day.
  const week = days("2026-12-17", 7);
  assert.deepEqual(week.map((_, i) => view.axisLabel(week, i, view.axisStep(week.length))), ["17 dic", "18", "19", "20", "21", "22", "23"]);
});

test("[BOARDUI-S8] the chart headline shows the period total and its change, or the hovered day", () => {
  const totals = { created: 10, previousCreated: 4 };
  assert.deepEqual(headline(totals, "30d", "2026-11-24", null), {
    label: "Ingresos por día",
    value: 10,
    chip: "+150\u00a0%",
    sub: "4 en el período anterior",
  });
  assert.equal(headline(totals, "prev-month", "2026-11-01", null).sub, "4 en octubre");
  assert.deepEqual(headline({ created: 3, previousCreated: 0 }, "30d", "2026-11-24", null), {
    label: "Ingresos por día",
    value: 3,
    chip: null,
    sub: "0 en el período anterior",
  });
  const day = { day: "2026-12-14", created: 4, resolved: 2, breached: 1, resolvedNotBreached: 1 };
  assert.deepEqual(headline(totals, "30d", "2026-11-24", day), {
    label: "LUN 14.12.2026",
    value: 4,
    chip: null,
    sub: "SLA vencido 1 · Resueltos 1 · Resto 2",
  });
});

test("[BOARDUI-S8] the TV sheet has the chart colours in hex, light and dark", () => {
  const sheet = readFileSync(join(ROOT, "src/styles/resumen-tv.css"), "utf8");
  const rule = (selector) => {
    const at = sheet.indexOf(`${selector} {`);
    assert.ok(at >= 0, `missing ${selector}`);
    return sheet.slice(at, sheet.indexOf("}", at));
  };
  assert.match(rule(".resumen-tv .fill-emerald-600"), /fill: #[0-9a-f]{6}/);
  assert.match(rule(".resumen-tv.dark .dark\\:fill-emerald-400"), /fill: #[0-9a-f]{6}/);
  assert.match(rule(".resumen-tv .fill-neutral-300"), /fill: #d4d4d4/);
  assert.match(rule(".resumen-tv.dark .dark\\:fill-neutral-700"), /fill: #404040/);
  assert.match(rule(".resumen-tv .fill-rose-500"), /fill: #[0-9a-f]{6}/);
});

test("[BOARDUI-S8] 'Por cliente' heads with the clients that had tickets, or the hovered client and its share", () => {
  const byClient = [
    { clientId: "a", name: "Cliente A", count: 5 },
    { clientId: "b", name: "Cliente B", count: 3 },
    { clientId: "c", name: "Cliente C", count: 2 },
  ];
  const plain = (o) => ({ ...o });
  assert.deepEqual(plain(view.clientHeadline(byClient, null)), {
    label: "Por cliente",
    value: 3,
    chip: null,
    sub: "clientes con tickets en el período",
  });
  assert.equal(view.clientHeadline(byClient.slice(0, 1), null).sub, "cliente con tickets en el período");
  assert.deepEqual(plain(view.clientHeadline(byClient, { name: "Cliente B", count: 3 })), {
    label: "Cliente B",
    value: 3,
    chip: "30\u00a0%",
    sub: "de 10 tickets del período",
  });
});

test("[BOARDUI-S8] 'Por asesor' heads with the advisers that had tickets and how many are unassigned", () => {
  const plain = (o) => ({ ...o });
  const rows = [
    { userId: "u1", count: 6 },
    { userId: "u2", count: 1 },
    { userId: null, count: 4 },
  ];
  assert.deepEqual(plain(view.assigneeHeadline(rows)), {
    label: "Por asesor",
    value: 2,
    chip: null,
    sub: "asesores con tickets · 4 sin asignar",
  });
  assert.equal(view.assigneeHeadline([{ userId: "u1", count: 1 }]).sub, "asesor con tickets");
});
