# boardui-barra-lateral

Objective: move the Zentik sidebar and the project board to the original BoardUI components, following the canvas mockup, and add a BoardUI version of the TV ticket summary as its own page.
Branch: `feat/boardui-barra-lateral` (sidebar and board), `feat/resumen-tv-boardui` (TV page). Delivery: ask-on-risk. Test runner: `node --test` plus `pnpm build`.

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
| T1 | S2, S7 | inline | open | BoardUI base: dependencies, components, scoped tokens |
| T2 | S1 | inline | open | canvas mockup, light and dark |
| T3 | S2 | inline | open | sidebar |
| T4 | S3 | delegated (parallel unit) | open | board page |
| T5 | S4 | delegated (parallel unit, user asked for a subagent) | open | TV page |
| T6 | S5 | inline | open | local planner |
| T7 | S6 | inline | open | PRs, production check |

## Log

- L1 (2026-12-23, owner): "Perfecto, ahora cerremos esa tarea en zentik local y hagamos lo que sería la actualización de la barra lateral de zentik pero primero debemos modificar, el que tenemos en el artefacto esta correcto como por ejemplo, modulos con componentes boardui originales, lo unico que cambiaria sería la posición de la barra lateral el componente que esta abajo del todo lo subiria arriba donde esta el nombre y el nombre abajo lo pondría para el perfil y poner el logo completo de onnix ahí, empieza avisame cuando esta en producción dichos cambios, solo la barra latearal por favor"
- L2 (2026-12-23, owner): "ah y tambien el desing, pero sin los filtros ahora mismo de las 4 cards que tiene cada seccion ese ahora mismo no el resto si hacerlo igualito en el board al menos!"
- L3 (2026-12-23, owner): "Mientras un subagente lo que puede hacer sin problemas sería adaptar ya el board ui a la reportría de tickets el que ahora esta en la tele, debemos actualizar a este componente y hacer una pagina dedicada como tiene y que se vea identico a nuestro tailwind 4 con sus componentes pero en css hex creo que es lo que le hicieron para que pueeda leer correctamente la tele"
- L4: route ODD. The change is UI only and reversible, with no data or contracts. Risk item 5 applies: two new runtime dependencies.
- L5: BoardUI 0.5.13 (2026-12-14) fails the 14-day rule. The CLI also sends telemetry. The components come from the registry JSON instead.
- L6: BoardUI tokens that would change the whole app are left out. These are the Tailwind defaults it overrides (`--shadow-2xs`..`--shadow-xl`, `--inset-shadow-*`, `--color-blue-400`, `--color-neutral-100/200`, `--color-slate-200`) and the names Zentik already defines (`--font-sans`, `--font-mono`, `--color-chart-1..5`). Zentik already uses Inter.
