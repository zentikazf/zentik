# esperando-cliente (front)

Objective: the front shows and drives the "Esperando al cliente" status and the inactivity close built by the backend spec `esperando-cliente` (zentik-backend, `docs/specs/esperando-cliente/`, approved 2026-12-11): status and close-reason maps, staff transitions, portal, timeline, inbox filters and the Resumen.
Branch: `feat/esperando-cliente` (from develop 129fcea). Route: ODD (the SDD spec lives in zentik-backend). Runner: `node --test` (node:test over `tests/*.test.cjs`, which transpile `src/` with typescript); typecheck `pnpm exec tsc --noEmit`.

## Specs

Approved IDs, quoted verbatim from `zentik-backend/docs/specs/esperando-cliente/requirements.md`. This ledger implements their front side only; the backend enforces them.

- **TKWAIT-R1**: "WHEN a staff member changes a ticket whose status is OPEN or IN_PROGRESS to WAITING_CLIENT through `PATCH /tickets/:ticketId`, the system SHALL save the status WAITING_CLIENT and the moment of the change as the start of the wait."
- **TKWAIT-R2**: "IF a staff member requests WAITING_CLIENT for a ticket whose status is RESOLVED or CLOSED, THEN the system SHALL reject the change with the same error that `validateStatusTransition` returns for any other forbidden transition."
- **TKWAIT-R3**: "WHEN a ticket moves from OPEN to WAITING_CLIENT and has no first response recorded, the system SHALL record the moment of the change as its first response."
- **TKWAIT-R4**: "WHILE a ticket is in WAITING_CLIENT, the system SHALL leave its SLA response breach flag, its SLA resolution breach flag and its SLA warning untouched when the SLA job runs, even after its deadlines pass."
- **TKWAIT-R5**: "WHEN a ticket leaves WAITING_CLIENT for IN_PROGRESS or RESOLVED, the system SHALL move its resolution deadline later by the business minutes the ticket spent in the wait, counted with the organization's business hours and holidays."
- **TKWAIT-R6**: "WHEN a client user sends a message in the chat of a ticket in WAITING_CLIENT, the system SHALL change the ticket status to IN_PROGRESS."
- **TKWAIT-R7**: "WHEN business day 2 or business day 4 of a wait starts and the ticket is still in WAITING_CLIENT, the system SHALL send each client recipient of the ticket an email and an in-app notification titled "Tu ticket #{ticketNumber} espera tu respuesta"."
- **TKWAIT-R8**: "WHEN business day 5 of a wait starts and the ticket is still in WAITING_CLIENT, the system SHALL change the ticket to CLOSED with close reason CLIENT_INACTIVITY, set `closedAt`, and leave `resolvedAt` empty."
- **TKWAIT-R9**: "WHEN a ticket is closed for client inactivity, the system SHALL send each client recipient of the ticket an email and an in-app notification titled "Cerramos tu ticket #{ticketNumber} por falta de respuesta", whose text reads "Si todavía necesitás ayuda, abrí un nuevo ticket desde el portal."."
- **TKWAIT-R10**: "IF a client user sends a message in the chat of a ticket closed for client inactivity, THEN the system SHALL reject the message with the error code `TICKET_RESOLVED_READ_ONLY`."
- **TKWAIT-R11**: "The system SHALL exclude tickets closed for client inactivity from the SLA counts (with SLA, on time, breached) of `GET /organizations/:orgId/tickets/summary` and report how many there are in a separate `closedByInactivity` count."
- **TKWAIT-R12**: "The system SHALL count tickets in WAITING_CLIENT under `byStatus.WAITING_CLIENT` of `GET /organizations/:orgId/tickets/summary` and treat them as open tickets for `breachedOpen`."
- Terms (informative block of requirements.md, verbatim): "**Cerrado por inactividad**: estado `CLOSED` con `closeReason = CLIENT_INACTIVITY`. En pantalla se muestra como "Cerrado por inactividad del cliente"." and "**Espera**: el tiempo que un ticket pasa en `WAITING_CLIENT` ("Esperando al cliente"). Empieza cuando el ticket entra en ese estado y termina cuando sale."
- **S10** (owner decision, backend ledger S10, 2026-12-11, verbatim): "Si acepto, implementalo". Options accepted, as sent: 1A "el backend le manda solo un dato de sí/no, "cerrado por inactividad". No expone los otros motivos de cancelación, que hoy son internos."; 2A "Esperando tu respuesta"; 3A "se quedan en su pestaña, y el link "siguen abiertos" del Resumen pasa a incluirlos."; 4A "agregarlos." (dashboard breakdown).
- **TKWAIT-R21** (added to the backend spec 907a23c; waits for the owner's new approval): "The system SHALL return, on each ticket of `GET /portal/tickets` and of `GET /portal/tickets/:ticketId`, a boolean `closedByInactivity` that is true only when the ticket's status is CLOSED and its close reason is CLIENT_INACTIVITY, without returning `closeReason`."
- **TKWAIT-R22** (same): "The system SHALL count tickets in WAITING_CLIENT under `byCategory.<category>.byStatus.WAITING_CLIENT` of `GET /organizations/:orgId/dashboard/tickets-breakdown`."

R3, R7 and R9 need no front code: the backend records the first response and sends the notices; the front shows notifications as today.

## Tasks

| ID | Specs | Route | Status | Evidence |
|---|---|---|---|---|
| T1 | R1, R2, R5, R8 | inline | done (7e0afcb) | `ticket.types.ts`, `ticket-status-machine.ts` (labels, dot, badge, order, `ALLOWED`, `SELECTABLE_STATUSES`, `canCancel`, `isInactivityClose`, `ticketStatusLabel`), `soporte-atoms.tsx` (color, icon, `StatusChip` with `closeReason`), `KANBAN_MATCHES` |
| T2 | R1, R2, R5, R8 | inline | done (7e0afcb) | the existing status Select and "Cancelar ticket" offer the wait through the machine; wider Select in `ticket-pane.tsx`; inactivity banners in `ticket-ficha.tsx` and `ticket-side-panel.tsx`; inactivity label in the row, pane, side panel and legacy badges |
| T3 | R4, R12 | inline | done (7e0afcb) | `StatusTab` + `VALID_TABS`, `statusTabs`, `EMPTY_BY_TAB`, legacy tabs, paused SLA card (`waitingSince`) |
| T4 | R6, R8 | inline | done (7e0afcb) | `describeEvent` moved to `src/lib/ticket-event-text.ts` (pure, tested); client-reply suffix and inactivity-close label |
| T5 | R6, R9, R10 | inline | done (7e0afcb) | portal list tab and label; detail: waiting banner, inactivity banner, re-read after a reply in the wait or a `TICKET_RESOLVED_READ_ONLY` send |
| T6 | R11, R12 | inline | done (7e0afcb) | `TicketsSummary` (`closedByInactivity`, `byStatus: Record<TicketStatus, number>`), "Cerrados por inactividad" card, strip and Estado select |
| T7 | S10, R21, R22 | inline | done (next commit after 7e0afcb) | portal: `portalStatusLabel` / `PORTAL_STATUS_LABEL` ("Esperando tu respuesta"), reads `closedByInactivity`; inbox view `ACTIVE_OR_WAITING` ("Abiertos y en espera", shown only while selected) for the Resumen "siguen abiertos" link; dashboard modal WAITING_CLIENT card |

## Log

- L1 (2026-12-11, owner, verbatim): "implementá esperando-cliente desde T4"
- L2: this ledger is task T10 of the backend ledger (`zentik-backend/odd/tasks/esperando-cliente.md`, "status maps, transitions, portal, timeline, inbox" for R1-R12). The backend is on its branch and not deployed yet; deploy order is backend, zentik-mcp, then this front.
- L3: exploration. The staff list and detail use Prisma `include`, so they return `waitingSince` and `waitingRemindersSent`. The portal list and detail use an explicit `select` without `closeReason`, `closedAt` or `waitingSince`, so the portal cannot tell an inactivity close from a cancellation until the backend adds `closeReason` to those selects.
- L4 (2026-12-11): T1-T6 written in one pass by a bounded writer; the parent commits.
  - Tests: `tests/esperando-cliente.test.cjs`, one test per rule: R1, R2, R4, R5, R6, R8, R12.
  - RED: 6 of 7 failed before the change. R1 missing label, R4 `'breach' !== 'none'`, R5 `ALLOWED.WAITING_CLIENT` undefined, R6 module missing, R8 `ticketStatusLabel` missing, R12 status parsed as `'all'`. R2 passes at base by construction (the base never offered the wait).
  - GREEN: `node --test` 141/141 (134 at base + 7); `pnpm exec tsc --noEmit` 0 errors. Every `Record<TicketStatus, …>` failed the typecheck until it got `WAITING_CLIENT`.
  - Differential: 264 outputs of the shared pure functions (transitions, cancel, kanban label, SLA chip and card for every existing status, tab parse and query, Resumen status, empty text, tabs) compared base vs head: only the 5 requested differences.
  - `pnpm build`: compiled, types checked, 52/52 pages generated; it then fails at the `output: 'standalone'` copy with `EPERM: operation not permitted, symlink` (Windows without symlink rights, environmental). CI builds on Linux.
  - No test for R9, R10 and R11: portal banners, the re-read and the Resumen card are markup; the typecheck covers their fields.
- L5: open questions for the owner. See the writer report; the main one is that the portal selects lack `closeReason`, so the portal shows "Cancelado" for an inactivity close until the backend adds it.
- L6 (2026-12-11, owner, verbatim): "Si acepto, implementalo y cuanto falta para terminar tus tareas?! dime lo que ya hiciste y que trata cada una así un resumen por favor". T7 written inline.
  - 1A: `isInactivityClose` also reads `closedByInactivity`; the portal list and detail read that field instead of `closeReason`. Until the backend ships R21 the field is absent and the portal still says "Cancelado".
  - 2A: `PORTAL_STATUS_LABEL` / `portalStatusLabel`: only the portal says "Esperando tu respuesta"; staff screens keep "Esperando al cliente".
  - 3A: the "siguen abiertos" link with Estado "Todos" opens `ACTIVE_OR_WAITING` (OPEN,IN_PROGRESS,WAITING_CLIENT). Its tab shows only while selected, like "Todos" and "Abiertos"; the "Abiertos" tab is unchanged. Two support-summary tests that pinned the old link were updated on purpose.
  - 4A: the dashboard modal shows a WAITING_CLIENT card (5 columns); with a backend without R22 the card is skipped instead of crashing.
  - Evidence: RED 5 failures (3 new tests + the 2 updated link tests) before the code; GREEN `node --test` 144/144, `pnpm exec tsc --noEmit` 0 errors. Screens not checked visually (they need the backend running).

- L7 (2026-12-21, owner, verbatim): "3A (recomendada): todas en una línea, con "En espera" en lugar de "Esperando al cliente" y un poco más compactas. Lo compruebo con captura." The inbox status tab now reads "En espera" so the six tabs fit on one line in the 540 px column (it overflowed with a scrollbar whenever there were waiting tickets). The status name, the selector and the timeline keep "Esperando al cliente". Test `[TKWAIT-R12]` updated (RED before the change), `node --test` 174/174, captures at 1280 and 1024 px.
