# osd-notas-entrantes (front)

Objective: the Soporte history shows the OSD internal notes that the backend spec `osd-notas-entrantes` imports (zentik-backend, `docs/specs/osd-notas-entrantes/`, approved 2026-12-16).
Branch: `feat/osd-notas-entrantes` (from develop 362e44f). Route: ODD (the SDD spec lives in zentik-backend). Runner: `node --test tests/*.test.cjs` (node:test over `tests/*.test.cjs`, which transpile `src/` with typescript); typecheck `pnpm exec tsc --noEmit`.

## Specs

Approved IDs, quoted verbatim from `zentik-backend/docs/specs/osd-notas-entrantes/requirements.md`. This ledger implements their front side only; the backend enforces them.

- **OSDN-R5**: "WHEN OSD returns an internal note (`is_internal: true`) that the ticket does not have yet, the system SHALL add one timeline entry to the ticket with type `COMMENT_ADDED`, source `SYSTEM`, no Zentik user, the OSD comment id, the OSD author name and the note text, dated at the OSD creation date read as America/Asuncion time."
- **OSDN-R13**: "IF a client user requests the timeline of a ticket (`GET /tickets/:ticketId/events`), THEN the system SHALL leave the imported OSD notes out of the response."
- **OSDN-R14**: "WHEN a user who is not a client user requests the timeline of a ticket, the system SHALL return the imported OSD notes with the other events, newest first."
- **S4** (owner, 2026-12-16, verbatim, from the backend ledger): "2A (recomendada): en el historial del ticket. Lo muestra la ficha de Soporte, con una entrada por nota: "Nota interna de OSD · Ada · 16/12 10:30" y el texto. No toca la nota interna de Zentik. No hace falta tabla nueva, alcanza con un índice para no importar la misma nota dos veces. El historial dejaría de mostrarle estas notas a un usuario cliente."

## Tasks

| ID | S# | Route | Status | Evidence |
|----|----|-------|--------|----------|
| T1 | OSDN-R14, S4 | inline | done (commit below) | `describeEvent` titles the note, `importedNoteText` gives its text; both timelines render it |

## Log

- **L1** (owner, 2026-12-16, verbatim): "Perfecto, abri lo que sería el html en mi navegador, tambien me gustaría que pueda empezar con dicho spec por favor"
- **L2** (2026-12-16): T1. An imported note is a `COMMENT_ADDED` event with `externalId` set; no other code writes `COMMENT_ADDED` events. The entry reads "Nota interna de OSD · Ada", the note text below it (line breaks kept), and the usual meta row "SISTEMA · 16.12 10:30". The date uses the history's existing format (`16.12`), not the `16/12` of the S4 example. The client portal has no timeline, and the backend leaves these notes out for client users (OSDN-R13). RED: `tests/osd-notas-entrantes.test.cjs` 3 failed. GREEN: 3/3; all front tests 159/159; `tsc --noEmit` ok. Rendered the Soporte history tab with the whole API mocked (own `next dev` on 3002 with `NEXT_PUBLIC_SOPORTE_ZENTIK_UI=true` for that process only), light and dark, and checked both captures; the dev server was stopped afterwards.
