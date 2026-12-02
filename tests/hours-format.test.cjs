const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const { formatHours, formatHoursFromMinutes } = loader()("src/lib/utils.ts");

test("menos de una hora se muestra en minutos", () => {
  assert.equal(formatHours(0), "0 min");
  assert.equal(formatHours(0.05), "3 min");
  assert.equal(formatHours(0.25), "15 min");
  assert.equal(formatHours(0.95), "57 min");
});

test("horas justas se muestran sin minutos", () => {
  assert.equal(formatHours(1), "1 h");
  assert.equal(formatHours(12), "12 h");
});

test("horas con minutos se muestran como h:mm", () => {
  assert.equal(formatHours(94 / 60), "1:34 h");
  assert.equal(formatHours(1.5), "1:30 h");
  assert.equal(formatHours(10 + 5 / 60), "10:05 h");
});

test("redondea al minuto antes de pasar a horas", () => {
  assert.equal(formatHours(59.6 / 60), "1 h");
  assert.equal(formatHours(1.999), "2 h");
});

test("los negativos llevan el signo menos", () => {
  assert.equal(formatHours(-1.5), "−1:30 h");
  assert.equal(formatHours(-0.25), "−15 min");
  assert.equal(formatHours(-0.001), "0 min");
});

test("formatHoursFromMinutes usa el mismo formato", () => {
  assert.equal(formatHoursFromMinutes(45), "45 min");
  assert.equal(formatHoursFromMinutes(94), "1:34 h");
  assert.equal(formatHoursFromMinutes(120), "2 h");
});
