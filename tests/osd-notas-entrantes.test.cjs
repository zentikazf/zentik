// osd-notas-entrantes (front): el historial de Soporte muestra las notas internas importadas de OSD.
// El backend las escribe como COMMENT_ADDED con el id de OSD en `externalId` (OSDN-R5) y no se las manda a un
// usuario cliente (OSDN-R13); acá se prueba solo el texto de la entrada.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const loader = require("./load-typescript.cjs");
const load = loader();

const events = () => load("src/lib/ticket-event-text.ts");

const osdNote = (over) => ({
  id: "e1",
  ticketId: "t1",
  type: "COMMENT_ADDED",
  fromValue: null,
  toValue: null,
  source: "SYSTEM",
  metadata: { author: "Ada", text: "El cliente confirmó por teléfono que el error sigue" },
  userId: null,
  externalId: "901",
  createdAt: "2026-12-16T13:30:00.000Z",
  ...over,
});

test("[OSDN-R14] una nota importada de OSD se titula «Nota interna de OSD · Ada»", () => {
  const { describeEvent } = events();
  assert.equal(describeEvent(osdNote()), "Nota interna de OSD · Ada");
  assert.equal(describeEvent(osdNote({ metadata: { text: "sin autor" } })), "Nota interna de OSD");
});

test("[OSDN-R14] el texto de la nota se muestra debajo del título", () => {
  const { importedNoteText } = events();
  assert.equal(importedNoteText(osdNote()), "El cliente confirmó por teléfono que el error sigue");
});

test("[OSDN-R14] los demás eventos no traen texto de nota", () => {
  const { importedNoteText, describeEvent } = events();
  const status = osdNote({ type: "STATUS_CHANGE", fromValue: "OPEN", toValue: "IN_PROGRESS", externalId: null, metadata: null });
  assert.equal(importedNoteText(status), null);
  assert.equal(describeEvent(status), "Estado: Nuevo → En curso");
  assert.equal(importedNoteText(osdNote({ externalId: null })), null);
});
