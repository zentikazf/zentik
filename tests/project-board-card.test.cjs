const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const view = loader()("src/components/project-board/card-view.ts");

const TODAY = "2026-12-23";

test("due date text is relative only near or past today", () => {
  assert.equal(view.dueText("2026-12-22T00:00:00.000Z", "TODO", TODAY), "Venció 22.12");
  assert.equal(view.dueText("2026-12-23T00:00:00.000Z", "TODO", TODAY), "Vence hoy");
  assert.equal(view.dueText("2026-12-24T00:00:00.000Z", "TODO", TODAY), "Vence mañana");
  assert.equal(view.dueText("2026-12-30T00:00:00.000Z", "TODO", TODAY), "30.12");
  assert.equal(view.dueText(null, "TODO", TODAY), null);
});

test("closed tasks never read as overdue", () => {
  assert.equal(view.dueText("2026-12-01", "DONE", TODAY), "01.12");
  assert.equal(view.dueText("2026-12-01", "CANCELLED", TODAY), "01.12");
});

test("approval line only for tasks in review, counting rejections", () => {
  assert.equal(view.approvalText("IN_PROGRESS", 3), null);
  assert.equal(view.approvalText("IN_REVIEW", 0), "Para aprobar");
  assert.equal(view.approvalText("IN_REVIEW", 1), "Para aprobar · rechazada 1 vez");
  assert.equal(view.approvalText("IN_REVIEW", 2), "Para aprobar · rechazada 2 veces");
});

test("ticket code falls back to the id tail", () => {
  assert.equal(view.ticketCode({ id: "abc123def456", ticketNumber: "20261209-014" }), "#20261209-014");
  assert.equal(view.ticketCode({ id: "abc123def456", ticketNumber: null }), "#DEF456");
  assert.equal(view.ticketCode(null), null);
});

test("column colour maps to the nearest BoardUI chip colour", () => {
  const expected = {
    "#6366f1": "blue", "#3b82f6": "blue", "#06b6d4": "cyan", "#10b981": "lime", "#84cc16": "lime",
    "#eab308": "yellow", "#f97316": "orange", "#ef4444": "rose", "#ec4899": "rose", "#8b5cf6": "purple",
    "#6b7280": "soft",
  };
  for (const [hex, chip] of Object.entries(expected)) assert.equal(view.columnChipColor(hex), chip, hex);
  assert.equal(view.columnChipColor(undefined), "blue");
  assert.equal(view.columnChipColor("nope"), "soft");
});

test("priority chips follow the mockup, unknown priority is medium", () => {
  assert.deepEqual(view.priorityChip("LOW"), { color: "lime", label: "Baja" });
  assert.deepEqual(view.priorityChip("URGENT"), { color: "rose", label: "Urgente" });
  assert.deepEqual(view.priorityChip("???"), { color: "yellow", label: "Media" });
});

test("search matches title or ticket number, ignoring case and accents", () => {
  const task = { title: "Facturación electrónica", ticket: { id: "x", ticketNumber: "20261201-005" } };
  assert.equal(view.matchesSearch(task, ""), true);
  assert.equal(view.matchesSearch(task, "facturacion"), true);
  assert.equal(view.matchesSearch(task, "201-005"), true);
  assert.equal(view.matchesSearch(task, "sifen"), false);
});

test("[BOARDUI-S3] due dates read like the mockup: overdue in rose, today and tomorrow in orange", () => {
  assert.equal(view.dueTone("Venció 22.12"), "overdue");
  assert.equal(view.dueTone("Vence hoy"), "soon");
  assert.equal(view.dueTone("Vence mañana"), "soon");
  assert.equal(view.dueTone("30.12"), null);
  assert.equal(view.dueTone(null), null);
});
