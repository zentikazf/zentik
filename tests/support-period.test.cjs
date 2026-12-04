// FC2: el período de la sección Soporte (Resumen y "Período de ingreso" de la bandeja). Todo con claves de día
// 'YYYY-MM-DD' de Paraguay; "hoy" llega siempre como parámetro (los llamadores pasan `businessDayKey()`).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const { addDaysKey, daysInRange, presetRange, detectPreset, formatDayKey, periodLabel } = loader()(
  "src/lib/support-period.ts",
);

const TODAY = "2026-12-03";

test("presetRange: cada atajo con hoy = 2026-12-03", () => {
  assert.deepEqual(presetRange("all", TODAY), { from: null, to: null });
  assert.deepEqual(presetRange("today", TODAY), { from: "2026-12-03", to: "2026-12-03" });
  assert.deepEqual(presetRange("7d", TODAY), { from: "2026-11-27", to: "2026-12-03" });
  assert.deepEqual(presetRange("30d", TODAY), { from: "2026-11-04", to: "2026-12-03" });
  assert.deepEqual(presetRange("prev-month", TODAY), { from: "2026-11-01", to: "2026-11-30" });
});

test("presetRange: mes anterior en enero es diciembre del año anterior", () => {
  assert.deepEqual(presetRange("prev-month", "2027-01-10"), { from: "2026-12-01", to: "2026-12-31" });
});

test("presetRange: mes anterior a marzo de un año bisiesto termina el 29 de febrero", () => {
  assert.deepEqual(presetRange("prev-month", "2028-03-01"), { from: "2028-02-01", to: "2028-02-29" });
  assert.deepEqual(presetRange("prev-month", "2027-03-31"), { from: "2027-02-01", to: "2027-02-28" });
});

test("detectPreset: reconoce cada atajo que arma presetRange", () => {
  for (const preset of ["all", "today", "7d", "30d", "prev-month"]) {
    const { from, to } = presetRange(preset, TODAY);
    assert.equal(detectPreset(from, to, TODAY), preset, preset);
  }
});

test("detectPreset: cualquier otro rango es 'range'", () => {
  assert.equal(detectPreset("2026-11-01", "2026-11-15", TODAY), "range");
  assert.equal(detectPreset("2026-11-01", null, TODAY), "range");
  assert.equal(detectPreset(null, "2026-11-30", TODAY), "range");
  // Los últimos 7 días de ayer ya no son "7 días" hoy.
  const { from, to } = presetRange("7d", "2026-12-02");
  assert.equal(detectPreset(from, to, TODAY), "range");
});

test("daysInRange: cuenta los dos bordes", () => {
  assert.equal(daysInRange("2026-12-03", "2026-12-03"), 1);
  assert.equal(daysInRange("2026-11-27", "2026-12-03"), 7);
  assert.equal(daysInRange("2026-11-04", "2026-12-03"), 30);
  assert.equal(daysInRange("2026-12-01", "2027-01-31"), 62);
  assert.equal(daysInRange("2028-02-01", "2028-02-29"), 29);
});

test("addDaysKey: suma y resta días cruzando mes y año", () => {
  assert.equal(addDaysKey("2026-11-30", 1), "2026-12-01");
  assert.equal(addDaysKey("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysKey("2027-01-01", -1), "2026-12-31");
  assert.equal(addDaysKey("2028-03-01", -1), "2028-02-29");
  assert.equal(addDaysKey("2026-12-03", 0), "2026-12-03");
  // Sin corrimiento por horario de verano (Paraguay lo tuvo hasta 2024).
  assert.equal(addDaysKey("2024-10-05", 1), "2024-10-06");
});

test("formatDayKey: 'YYYY-MM-DD' → 'dd.mm.aaaa'", () => {
  assert.equal(formatDayKey("2026-11-16"), "16.11.2026");
  assert.equal(formatDayKey("2027-01-05"), "05.01.2027");
});

test("periodLabel: mes entero, un día, rango, abierto y sin período", () => {
  assert.equal(periodLabel("2026-11-01", "2026-11-30"), "Noviembre 2026");
  assert.equal(periodLabel("2028-02-01", "2028-02-29"), "Febrero 2028");
  assert.equal(periodLabel("2026-11-16", "2026-11-16"), "16.11.2026");
  assert.equal(periodLabel("2026-11-01", "2026-11-15"), "01.11.2026 – 15.11.2026");
  // Dos meses enteros seguidos no son "un mes".
  assert.equal(periodLabel("2026-10-01", "2026-11-30"), "01.10.2026 – 30.11.2026");
  assert.equal(periodLabel("2026-11-16", null), "Desde 16.11.2026");
  assert.equal(periodLabel(null, "2026-11-16"), "Hasta 16.11.2026");
  assert.equal(periodLabel(null, null), null);
});
