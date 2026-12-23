# boardui-barra-lateral

Objective: move the Zentik sidebar and the project board to the original BoardUI components, following the canvas mockup, and add a BoardUI version of the TV ticket summary as its own page.
Branch: `feat/boardui-barra-lateral` (sidebar, board and TV page). Delivery: ask-on-risk. Test runner: `node --test` plus `pnpm build`.

## Specs

- S1. Mockup first: "primero debemos modificar, el que tenemos en el artefacto esta correcto como por ejemplo, modulos con componentes boardui originales, lo unico que cambiaria sería la posición de la barra lateral el componente que esta abajo del todo lo subiria arriba donde esta el nombre y el nombre abajo lo pondría para el perfil y poner el logo completo de onnix ahí".
  - Assumption: "ahí" is the top block (the moved organization block). The name block goes to the bottom as the profile.
- S2. "hagamos lo que sería la actualización de la barra lateral de zentik", built with the original BoardUI components. It keeps every behavior of today's sidebar: permission-gated items, live badges, notifications, light/dark mode, collapse, profile, sign out, mobile drawer.
- S3. "ah y tambien el desing, pero sin los filtros ahora mismo de las 4 cards que tiene cada seccion ese ahora mismo no el resto si hacerlo igualito en el board al menos!" The board page follows the mockup's Tareas module, without the 4 cards.
- S4. "Mientras un subagente lo que puede hacer sin problemas sería adaptar ya el board ui a la reportría de tickets el que ahora esta en la tele, debemos actualizar a este componente y hacer una pagina dedicada como tiene y que se vea identico a nuestro tailwind 4 con sus componentes pero en css hex creo que es lo que le hicieron para que pueeda leer correctamente la tele"
  - Assumption: a new route, so the current Resumen on the TV keeps working until the owner checks the new one.
- S5. "cerremos esa tarea en zentik local": close the stack upgrade task in the local planner.
- S6. "empieza avisame cuando esta en producción dichos cambios".
- S7. New dependencies follow the 14-day rule: `react-aria-components` 1.23.0 (2026-12-02) and `@remixicon/react` 4.9.0 (2026-01-29). The BoardUI CLI is not used: its code comes straight from its registry (`https://www.boardui.com/r/<name>.json`, MIT).

## Tasks

| ID | Specs | Route | Status | Evidence |
|----|-------|-------|--------|----------|
| T1 | S2, S7 | inline | done | a09f654: BoardUI base, tsc 0, node --test 191/191 |
| T2 | S1 | inline | done | canvas version "Barra: ONNIX arriba, perfil abajo", light and dark renders checked |
| T3 | S2 | inline | done | 1879f4a + 4955504 (rail counters): renders light, dark, rail, menu, counters, mobile and TV simulation; tests 202/202, tsc 0, build OK |
| T4 | S3 | delegated (parallel unit) | done | 84257a6: board writer + parent (nav to /board, due-date tones, RED->GREEN dueTone) |
| T5 | S4 | delegated (parallel unit, user asked for a subagent) | done | 3698ed1: /tickets/resumen-tv + BoardUI in pnpm tv-css; RED->GREEN [BOARDUI-S4] |
| T6 | S5 | inline | done | stack task closed in the local planner, 5 BoardUI subtasks created |
| T7 | S6 | inline | open | PRs, production check |

## Log

- L1 (2026-12-23, owner): "Perfecto, ahora cerremos esa tarea en zentik local y hagamos lo que sería la actualización de la barra lateral de zentik pero primero debemos modificar, el que tenemos en el artefacto esta correcto como por ejemplo, modulos con componentes boardui originales, lo unico que cambiaria sería la posición de la barra lateral el componente que esta abajo del todo lo subiria arriba donde esta el nombre y el nombre abajo lo pondría para el perfil y poner el logo completo de onnix ahí, empieza avisame cuando esta en producción dichos cambios, solo la barra latearal por favor"
- L2 (2026-12-23, owner): "ah y tambien el desing, pero sin los filtros ahora mismo de las 4 cards que tiene cada seccion ese ahora mismo no el resto si hacerlo igualito en el board al menos!"
- L3 (2026-12-23, owner): "Mientras un subagente lo que puede hacer sin problemas sería adaptar ya el board ui a la reportría de tickets el que ahora esta en la tele, debemos actualizar a este componente y hacer una pagina dedicada como tiene y que se vea identico a nuestro tailwind 4 con sus componentes pero en css hex creo que es lo que le hicieron para que pueeda leer correctamente la tele"
- L4: route ODD. The change is UI only and reversible, with no data or contracts. Risk item 5 applies: two new runtime dependencies.
- L5: BoardUI 0.5.13 (2026-12-14) fails the 14-day rule. The CLI also sends telemetry. The components come from the registry JSON instead.
- L6: BoardUI tokens that would change the whole app are left out. These are the Tailwind defaults it overrides (`--shadow-2xs`..`--shadow-xl`, `--inset-shadow-*`, `--color-blue-400`, `--color-neutral-100/200`, `--color-slate-200`) and the names Zentik already defines (`--font-sans`, `--font-mono`, `--color-chart-1..5`). Zentik already uses Inter.
- L7: T3 keeps every behavior of the old sidebar: badge store, socket and 60s poll unchanged, permissions, `isActive`, the notifications popover, the theme toggle, profile, logout, and the mobile bar and drawer. Labels follow the approved mockup ("Facturación", "Configuración"). Theme, profile and logout move into the profile card's menu (BoardUI team menu pattern). The rail collapse is local state, as before.
- L8: T4. The Tareas tab, the project root and the project switcher led to `/backlog`, which keeps the old toolbar. They now open `/board`; `/backlog` is left as it was and still opens by URL. Due dates follow the mockup: rose when overdue, orange today or tomorrow (`dueTone`, test [BOARDUI-S3], RED observed first). Not in the mockup's shape: "Por etiqueta" (no such filter exists), consumed hours (the board API does not return them), approval date (not stored).
- L9: T5. The new page is reachable by URL only; the Soporte "Resumen" tab still opens the current page. The chart reuses the current `DailyChart`. Data fetching and filter rules are copied into `use-resumen.ts` and `filters.tsx` until the old page is retired.
- L10: TV check. The sidebar is on every dashboard page, so on the TV (Chromium < 84) its icons touched their labels. It now marks itself `.no-flex-gap` (detector exported from `src/lib/tv-compat.ts` and used by the sidebar and the new Resumen; the current Resumen keeps its own copy, untouched; test [BOARDUI-S2]); seen in the TV simulation on both Resumen pages. The react-aria chunk keeps `Object.fromEntries` and `queueMicrotask`, which only run when a popover opens or a form is invalid, not on load. Pre-existing and out of scope: every Turbopack chunk starts with `globalThis.TURBOPACK`, and the polyfill chunk is `noModule`, so on Chromium 68 (without `globalThis`) no page would start; on Chromium 79 it works. Not fixed; reported to the owner.
- L11: checks at 3698ed1: `node --test` 202/202, `npx tsc --noEmit` 0, `pnpm build` OK, `pnpm tv-css` regenerated. Not verified: the real TV, dragging against the real backend, saving the board and column dialogs, creating a task.
- L12: native review (RDD on). The branch range 56730ff..3698ed1 assessed `medium`, `under_budget`. a09f654 alone, escalated for item 5, assessed `high`; START stopped with `lens_context_budget_exceeded` (8191 lines, mostly vendored MIT code and the lockfile), no authority created. Not split: item 5 goes to the independent verifier instead.
- L13: independent verifier (item 5) at 3698ed1. S7 met: only the two dependencies added, pinned exact, published 2026-01-29 and 2026-12-02, new transitive packages on or before 2026-12-02; react-aria-components is Apache-2.0, @remixicon/react uses the Remix Icon License 1.0. No token collisions. Blocker B1: the collapsed rail hid every live counter. Fixed in 4955504 (counter over the icon, capped "9+", test [BOARDUI-S2]); recheck: fixed, 203/203, tsc 0. Also fixed: Ctrl/Cmd+L only with the desktop panel visible (A1), no fixed aria-label hiding counts (A2). BoardUI MIT notice added in `THIRD_PARTY_NOTICES.md` (A8). Not changed, reported: board menu unreachable if the board fails to load (A3), project header chips and Config move on every project page (A5), cards drop description, "New" and "Tú" badges (A6).
