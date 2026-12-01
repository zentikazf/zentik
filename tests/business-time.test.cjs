// El reloj de este proceso no es ni el de Paraguay ni UTC: si un helper usa la hora del dispositivo en vez
// de la de Paraguay, estos tests fallan en cualquier máquina.
process.env.TZ = "Europe/Madrid";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const {
  toBusinessDateTimeInput,
  fromBusinessDateTimeInput,
  businessDayKey,
  parseDateOnly,
} = loader()("src/lib/business-time.ts");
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
test("fechas sin hora: se leen por su fecha, sin convertir (R5.2)", () => {
  // Medianoche local del día: con el reloj del dispositivo se muestra ese día en cualquier zona. Leída como
  // instante, la medianoche UTC de `dueDate` cae a las 21:00 del día anterior en Paraguay.
  const july15 = new Date(2026, 6, 15).getTime();
  for (const value of [
    "2026-07-15", // Holiday.date
    "2026-07-15T00:00:00.000Z", // dueDate: medianoche UTC del día elegido
    "2026-07-15T23:30:00.000Z", // otra hora del mismo día UTC
  ])
    assert.equal(parseDateOnly(value).getTime(), july15, value);
});
test("factura: el período sale en meses de Paraguay, y una de un solo mes muestra un mes (R5.5)", () => {
  const { invoiceRangeLabel } = loader()("src/lib/invoice-period.ts");
  // Bordes reales de una factura de julio (parsePeriod en client-billing.service.ts): el fin y el corte de mes
  // completo caen el 1° de agosto a las 02:59:59Z.
  const july = { periodStart: "2026-07-01T03:00:00.000Z", periodEnd: "2026-08-01T02:59:59.999Z" };
  assert.equal(invoiceRangeLabel({ ...july, cutoffDate: null }), "Julio de 2026");
  assert.equal(invoiceRangeLabel({ ...july, cutoffDate: july.periodEnd }), "Julio de 2026");
  // Acumulada de junio a agosto: el mismo formato de rango que tenía el título.
  assert.equal(
    invoiceRangeLabel({
      periodStart: "2026-06-01T03:00:00.000Z",
      periodEnd: "2026-09-01T02:59:59.999Z",
      cutoffDate: "2026-09-01T02:59:59.999Z",
    }),
    "Junio de 2026 – Agosto de 2026",
  );
});
