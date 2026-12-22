# actualizacion-stack (front)

Objective: upgrade the zentik front to the latest stable Next, React and Tailwind without changing what any screen shows, and keep the Soporte Resumen readable on the LG TV (webOS, Chromium < 84). This prepares the ground for BoardUI components on the project board, which stays out of scope here.
Branch: `feat/actualizacion-stack` (from origin/develop b680df4; SDD `base_sha` 51b94fb, taken from the stale local `develop`). Route: SDD, spec in `docs/specs/actualizacion-stack/`. Delivery: ask-on-risk. Two PRs are planned: Next 16 + React 19 on Tailwind 3 first, then Tailwind 4 together with the TV stylesheet. Runner: `node --test` (tests/*.test.cjs); typecheck `pnpm exec tsc --noEmit`; build `pnpm build`.

## Specs

- **S1** (owner, 2026-12-21, verbatim): "Realmente quiero actualizar a una versión mas nueva la tecnología! siempre y cuando esa versión sea catalogada como estable"
- **S2** (owner, 2026-12-21, verbatim): "tenemos que hacer nuevo spec en vez de retomar, o tomar como referencia de que vamos a analizar de vuelta"
- **S3** (owner, 2026-12-21, verbatim): "pero pasa que al acualizar a una versión mas nueva puede romper algunas configuraciones, eso quiero que veas todo"
- **S4** (owner, 2026-12-21, verbatim, a question): "si nosotros hacemos una hoja de estilo propio entonces si se va poder proyectar en la tele que tiene el webOS es así?"
- **S5** (owner, 2026-12-21, clarify Q1, verbatim): "1A (recomendada). Una hoja de estilos propia para el Resumen, con CSS común y colores en hex, que solo se carga en esa página y cubre todo lo que el Resumen usa. Se da por buena cuando la captura en modo tele coincide y vos lo confirmás en la tele real. En contra: cuando cambie el diseño del Resumen hay que tocar también esa hoja."
- **S6** (owner, 2026-12-21, clarify Q2, verbatim): "2A, me dices lo que incluye dos a detallado lo que entra y lo que no entra y si lo que entra que sería? importante? tambien componentes para actualizarse? responder breve". Option 2A, as offered: "Solo Next, React y Tailwind, más lo que obligan a cambiar: `tailwind-merge` 3, el plugin de animaciones, `eslint-config-next` y los tipos de React. Quedan para otra spec las versiones grandes opcionales (recharts 3, zod 4, lucide 1, TypeScript 7, react-day-picker 10, react-markdown 10) y BoardUI."
- **S7** (owner, 2026-12-21, clarify Q3, verbatim): "3A, esperar los 14 días por favor! y estoy de acuerdo con lo que entra y lo que no entra! para ir probando rapido ya como funcionaría con la nueva veresión y como reaccionaría en la tv es así? responder breve". Option 3A, as offered: "La última versión estable que tenga al menos 14 días."
- **S8** (owner, 2026-12-21, clarify Q4, verbatim; pasted option 4A plus a question; taken as choosing 4A): "Pregunta 4 de 5: cuándo damos por terminado que "nada cambió" 4A (recomendada). Captura y comparación de estilos de todas las pantallas principales, en claro y oscuro, antes y después. Cualquier diferencia se arregla o se explica y la aprobás vos. Además: tests y revisión de tipos en verde, el build de producción OK, el Resumen en modo tele igual que hoy, y tu confirmación en la tele real. esto es del spec numero 1? y como vas cambiar!"
- **S9** (owner, 2026-12-21, clarify Q5 on the Risk header, verbatim): "y no se que podemos agregar realmente pero si se puede agregar podemos hacer esa". Taken as: declare items 5 and 6, and add item 2 because there is a real reason for it (the CSP and security headers in `next.config.mjs` go through the Next upgrade).
- Context, not a requirement of this spec (owner, 2026-12-21, verbatim): "quiero empezar a colocar componentes de manera correcta dentro de mi codigo! exactamente en el board!"

## Tasks

None yet. They will be written after the spec is approved, citing the `STACK-R#` IDs.

## Log

- L1 (2026-12-21, owner, verbatim, unrelated sentences elided): "Realmente quiero actualizar a una versión mas nueva la tecnología! siempre y cuando esa versión sea catalogada como estable, tenemos que hacer nuevo spec en vez de retomar, o tomar como referencia de que vamos a analizar de vuelta, pero pasa que al acualizar a una versión mas nueva puede romper algunas configuraciones, eso quiero que veas todo, […]"
- L2 (2026-12-21, evidence): read-only inventory of what breaks, from a delegated explorer plus two parent spot checks.
  - **Stable versions** (npm `latest`): next 16.5.3, published 2026-12-17 (spot-checked); react/react-dom 19.3.1; tailwindcss and @tailwindcss/postcss 4.3.5; tailwind-merge 3.7.3.
  - **React peer dependencies**: every dependency already accepts React 19.
  - **Next 16**: one page reads `params` synchronously, `src/app/(dashboard)/tickets/[ticketId]/page.tsx:4` (spot-checked). Otherwise: no middleware, no `cookies()`/`headers()`, no `next/image`. The `lint` script runs `next lint`, which Next 16 removed.
  - **React 19**: no broken patterns; `forwardRef` (63 uses) still works.
  - **Tailwind 4, config**: `tailwind.config.ts` moves to CSS (`@theme`, `@custom-variant dark`, `@utility container`). The PostCSS plugin becomes `@tailwindcss/postcss`. `tailwindcss-animate` is replaced by `tw-animate-css`. tailwind-merge must go to v3.
  - **Tailwind 4, class renames**: about 150 lines (shadow, rounded, blur, outline-none, flex-shrink/grow).
  - **Tailwind 4, selector changes**: `space-x/y` (591 lines) and `divide` (38) change how they pick the children they space out, so screens need a visual comparison.
  - **TV**: Tailwind 4 targets Chrome 111+ (https://tailwindcss.com/docs/compatibility). Without `@layer` support, the TV would drop every utility, not only the colours.
  - **Branch feat/79-migracion-stack**: 55 commits behind develop. Reference only: its codemod, its `tests/css-invariants.test.cjs`, `@custom-variant hover`, and the 14-day minimum release age it used.
  - **Proposed out of scope**: optional majors (recharts 3, zod 4, lucide 1, TypeScript 7, react-day-picker 10, react-markdown 10).
- L4 (2026-12-21, evidence for S7): the newest stable version published 14 or more days ago, per `npm view <pkg> time`. Pre-releases are excluded.
  - next 16.5.1 (2026-12-07); eslint-config-next 16.5.1 (2026-12-07).
  - react and react-dom 19.3.1 (2026-10-14).
  - @types/react 19.3.3 (2026-11-25); @types/react-dom 19.3.0 (2026-09-09).
  - tailwindcss and @tailwindcss/postcss 4.3.5 (2026-11-06).
  - tailwind-merge 3.7.3 (2026-12-01); tw-animate-css 1.4.0 (2025-09-24).
  - These get re-checked on the day of installation.
- L3 (2026-12-21, owner, verbatim): "arranca ya!". The SDD gate opened on `feat/actualizacion-stack`; spec files are in `docs/specs/actualizacion-stack/`.
