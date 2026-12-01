// El reloj de este proceso no es ni el de Paraguay ni UTC: si un helper usa la hora del dispositivo en vez
// de la de Paraguay, estos tests fallan en cualquier máquina.
process.env.TZ = "Europe/Madrid";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const { toBusinessDateTimeInput, fromBusinessDateTimeInput, businessDayKey } =
  loader()("src/lib/business-time.ts");
test("reuniones: editar y guardar sin cambios deja la misma hora (R5.1)", () => {
  for (const instant of [
    "2026-07-15T17:00:00.000Z",
    "2026-07-16T01:30:00.000Z", // 22:30 del 15 en Paraguay
    // 02:30 del día en que empezaba el horario de verano, que Paraguay tuvo hasta 2024
    "2023-10-01T05:30:00.000Z",
  ])
    assert.equal(
      fromBusinessDateTimeInput(toBusinessDateTimeInput(instant)),
      instant,
    );
});
test("reuniones: el formulario muestra la hora de Paraguay (R5.1)", () => {
  assert.equal(
    toBusinessDateTimeInput("2026-07-15T17:00:00.000Z"),
    "2026-07-15T14:00",
  );
  assert.equal(
    toBusinessDateTimeInput("2026-07-16T01:30:00.000Z"),
    "2026-07-15T22:30",
  );
});
test("reporte de tickets por día: el día es el de Paraguay, también en el borde de julio (#76 R6.2, R6.4)", () => {
  // 23:30 del 15/07 en Paraguay: en UTC y en Madrid ya es el 16.
  assert.equal(businessDayKey(new Date("2026-07-16T02:30:00.000Z")), "2026-07-15");
  // 00:30 del 16/07 en Paraguay. Con una tzdata vieja (UTC−4 en invierno) sería todavía el 15.
  assert.equal(businessDayKey(new Date("2026-07-16T03:30:00.000Z")), "2026-07-16");
});
