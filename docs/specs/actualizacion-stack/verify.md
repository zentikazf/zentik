# Verify: actualizacion-stack

<!-- Written by sdd.mjs evidence. /cto-flow:verify fills ## Verdict. Never edit the matrix by hand. -->

Code-fingerprint: f53487683ab88a18d93337677fc9a4702c8cea356aa211b55df0c51d87d86d25
HEAD: d563f067879b7ef245ef6dc54e997872706e639e
Base-SHA: 51b94fb21e81261438b48889d3df8dea319b9de3
Spec-commit: 98fa7fb4de8e08bea37c01d11d074b4a1f8363a3
Generated: 2026-12-22T19:36:16.167Z

| ID | S# | tests | result @d563f06 vs base 51b94fb | file:line | Status |
|---|---|---|---|---|---|
| STACK-R1 | S1 | [STACK-R1] package.json pins the upgraded stack to exact versions | HEAD 1/1 pass; base 0/1 pass | tests/actualizacion-stack.test.cjs:79 | Unverified: mutation not configured |
| STACK-R2 | S7 | - | - | - | Unverified: non-behavioral, needs waive |
| STACK-R3 | S6 | [STACK-R3] package.json keeps the current majors of the packages left out of the upgrade | HEAD 1/1 pass; base 1/1 pass | tests/actualizacion-stack.test.cjs:14 | Met |
| STACK-R4 | S3 | - | - | - | Unverified: non-behavioral, needs waive |
| STACK-R5 | S8 | - | - | - | Unverified: non-behavioral, needs waive |
| STACK-R6 | S5 | [STACK-R6] without color-mix(), the html element gets resumen-tv while the Resumen is open | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:20 | Unverified: mutation not configured |
| STACK-R7 | S5 | [STACK-R7] the TV stylesheet uses only hex colors and no syntax the TV ignores | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:40 | Unverified: mutation not configured |
| STACK-R8 | S5 | [STACK-R8] the TV stylesheet has a rule for every class the Resumen page and the dashboard layout write; [STACK-R8] the committed TV stylesheet is exactly what pnpm tv-css generates; [STACK-R8] in dark mode the TV stylesheet keeps the one-side border colors; [STACK-R8] the TV stylesheet applies the dark: classes inside html.dark | HEAD 4/4 pass; base 0/4 pass | tests/resumen-tv.test.cjs:72 | Unverified: mutation not configured |
| STACK-R9 | S5 | [STACK-R9] only the Resumen page loads the TV stylesheet | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:118 | Unverified: mutation not configured |
| STACK-R10 | S5 | - | - | - | Unverified: non-behavioral, needs waive |
| STACK-R11 | S3 | [STACK-R11] /tickets/{ticketId} redirects to the open panel, reading params as a promise | HEAD 1/1 pass; base 0/1 pass | tests/actualizacion-stack.test.cjs:28 | Unverified: mutation not configured |
| STACK-R12 | S3 | [STACK-R12] cn() keeps only the last of two Tailwind 4 classes for the same property | HEAD 1/1 pass; base 1/1 pass | tests/actualizacion-stack.test.cjs:98 | Not Met: tagged tests already pass at base_sha, so they do not prove the change |
| STACK-R13 | S3 | [STACK-R13] globals.css imports tw-animate-css | HEAD 1/1 pass; base 0/1 pass | tests/actualizacion-stack.test.cjs:112 | Unverified: mutation not configured |
| STACK-R14 | S8 | [STACK-R14] globals.css keeps the color and --radius values of :root and .dark | HEAD 1/1 pass; base 1/1 pass | tests/actualizacion-stack.test.cjs:129 | Met |
| STACK-R15 | proposed | [STACK-R15] next.config.mjs headers() returns the same security headers as before the upgrade | HEAD 1/1 pass; base 1/1 pass | tests/actualizacion-stack.test.cjs:43 | Met |

## Removed-ID tests
- none

## Orphan tags
- [DOC-R1] [DOC-R2] las subcarpetas de un lugar salen ordenadas por nombre, sin distinguir mayúsculas
- [DOC-R10] el nivel cuenta desde 1 en la raíz y no se crean carpetas debajo del nivel 5
- [DOC-R13] una carpeta no se ofrece como destino de sí misma ni de sus subcarpetas
- [DOC-R12] [DOC-R10] solo se ofrecen destinos donde la rama movida no pasa del nivel 5
- [DOC-R19] una carpeta queda oculta para el cliente si ella o alguna de arriba está oculta
- [DOC-R16] un documento sin carpeta está en la raíz
- [DOC-R24] el contenido de una carpeta suma sus subcarpetas y documentos directos
- [DOC-R19] dentro de una carpeta oculta el cliente no ve nada, aunque esté marcado visible
- [DOC-R10] [DOC-R13] con 5 niveles: dónde se puede crear y a dónde se puede mover
- [TKWAIT-R1] el estado se llama «Esperando al cliente» y el selector lo ofrece desde Nuevo y En curso
- [TKWAIT-R2] desde Resuelto y Cancelado el selector no ofrece la espera
- [TKWAIT-R5] un ticket en espera sale a En curso o Resuelto desde el selector, o con «Cancelar ticket»
- [TKWAIT-R4] en espera el SLA queda en pausa: no vence mientras espera, y lo vencido antes sigue vencido
- [TKWAIT-R6] el historial muestra que la respuesta del cliente sacó el ticket de la espera
- [TKWAIT-R8] un ticket cerrado por inactividad se muestra como «Cerrado por inactividad del cliente»
- [TKWAIT-R12] el Resumen filtra «Esperando al cliente» y su número lleva a esa pestaña de la bandeja
- [TKWAIT-R21] el portal muestra el cierre por inactividad con el dato sí/no del backend, sin el motivo
- [OSDN-R14] una nota importada de OSD se titula «Nota interna de OSD · Ada»
- [OSDN-R14] el texto de la nota se muestra debajo del título
- [OSDN-R14] los demás eventos no traen texto de nota

## Probes
- none configured

## Base run
- 185 test case(s) at base

## Verdict
Verdict: FAIL
Evidence: f53487683ab88a18d93337677fc9a4702c8cea356aa211b55df0c51d87d86d25
Runs: 1

Verdict: FAIL
Evidence: f53487683ab88a18d93337677fc9a4702c8cea356aa211b55df0c51d87d86d25

The verdict is FAIL for two reasons. First, there is one real defect (STACK-R8, below). Second, 12 of the 15 rows are not Met and none is Waived. Only R3, R14 and R15 are Met.

Rows:
| ID | Matrix | Verifier | Note |
|---|---|---|---|
| STACK-R1 | Unverified | agree | package.json:34-59 has exact versions: next and eslint-config-next 16.5.1, react and react-dom 19.3.1, @types 19.3.3 and 19.3.0, tailwindcss and @tailwindcss/postcss 4.3.5, tailwind-merge 3.7.3, tw-animate-css 1.4.0. The test is sound. The row is held back only because mutation testing is not configured. |
| STACK-R2 | Unverified | agree | Nothing in the input shows npm publish dates or the 14-day gap, and there is no waiver. |
| STACK-R3 | Met | agree | recharts ^2, zod ^3, lucide ^0.474, react-day-picker ^9, react-markdown ^9 and typescript ^5 are unchanged. The test pins these majors and passes at base and at HEAD. |
| STACK-R4 | Unverified | agree | ci.yml:57 runs `pnpm build`, but the input has no build result and no waiver. |
| STACK-R5 | Unverified | agree | The input has no report comparing the 78 pages in light and dark. |
| STACK-R6 | Unverified | agree | Implemented in src/lib/tv-compat.ts:13-17 and soporte-resumen.tsx:77. The test fails if the class is added in a modern browser or never removed. Held back only by the mutation gate. |
| STACK-R7 | Unverified | agree | The test checks the six listed tokens and the color functions. See advisories 3, 6 and 7. |
| STACK-R8 | Unverified | disagree | This row is Not Met (blocker 1). Classes that exist only in Tailwind 4 are missing from the sheet, and the tests cannot detect that by how they are built. |
| STACK-R9 | Unverified | agree | Only tickets/resumen/page.tsx:6 imports the sheet. The test walks all of src. Held back by the mutation gate. |
| STACK-R10 | Unverified | agree | The input has no capture and no confirmation from the owner on the real TV. |
| STACK-R11 | Unverified | agree | tickets/[ticketId]/page.tsx:13-14 awaits params. The test passes a Promise and checks the exact URL. It fails at base, which is correct. |
| STACK-R12 | Not Met | agree | The evidence does not prove it. The base pass is probably an artifact of the harness (advisory 2). The HEAD code looks correct: src/lib/utils.ts:7 uses twMerge from tailwind-merge 3.7.3. |
| STACK-R13 | Unverified | agree | src/app/globals.css:4 has `@import 'tw-animate-css';`. The static test is enough for what this requirement says. |
| STACK-R14 | Met | agree | All values in the `:root` and `.dark` blocks (globals.css:225-354) are the same as the pinned values, and the test passes at base and at HEAD. |
| STACK-R15 | Met | agree | next.config.mjs is not in the diff. The test pins all 5 headers with production values. |

S#:
| S# | Requirements | Verdict | Note |
|---|---|---|---|
| S1 | STACK-R1 | met | The declared versions are exact and none has a pre-release suffix. Whether they are really published and stable is covered by R2, which is unverified. |
| S3 | STACK-R4, R11, R12, R13 | not met | R4 has no evidence of the build exiting with 0, and R12 is not proven. On "eso quiero que veas todo", see advisory 8. |
| S5 | STACK-R6, R7, R8, R9, R10 | not met | "cubre todo lo que el Resumen usa" is broken (blocker 1). "vos lo confirmás en la tele real" has no evidence (R10). |
| S6 | STACK-R3 | met | The excluded majors are untouched. The only added packages are tooling for the TV sheet generator (`tailwindcss-v3` alias, `tailwindcss-animate` moved to devDependencies). |
| S7 | STACK-R2 | not met | Nothing shows "esperar los 14 días", and there is no waiver. |
| S8 | STACK-R5, R14 | not met | R14 is met. There is no evidence for "Captura y comparación de estilos de todas las pantallas principales, en claro y oscuro, antes y después", "el build de producción OK", "el Resumen en modo tele igual que hoy" or "tu confirmación en la tele real". |

Blockers:
1. STACK-R8 / S5
   - Where: c:\Users\cfarias\Documents\zentikk\zentik\src\components\ui\button.tsx:10 (`focus-visible:outline-hidden`), c:\Users\cfarias\Documents\zentikk\zentik\src\components\soporte\resumen\resumen-parts.tsx:25 and :276, c:\Users\cfarias\Documents\zentikk\zentik\src\components\soporte\resumen\resumen-filters.tsx:220, :335 and :345, c:\Users\cfarias\Documents\zentikk\zentik\src\components\ui\select.tsx:91 (`h-(--radix-select-trigger-height)`, `min-w-(--radix-select-trigger-width)`), and c:\Users\cfarias\Documents\zentikk\zentik\src\app\(dashboard)\layout.tsx:47 (`z-100`, `backdrop-blur-xs`), :101 and :115 (`focus:outline-hidden`).
   - What happens: these classes are written in files that the Resumen page and the dashboard layout import, but c:\Users\cfarias\Documents\zentikk\zentik\src\styles\resumen-tv.css has no rule for any of them.
   - Cause: the diff renamed them to Tailwind 4 names. For example, layout.tsx:47 went from `z-[100] … backdrop-blur-sm` to `z-100 … backdrop-blur-xs`, and resumen-parts.tsx:25 went from `focus-visible:outline-none` to `focus-visible:outline-hidden`. c:\Users\cfarias\Documents\zentikk\zentik\scripts\build-tv-css.mjs:307-315 (`tvClasses`) runs Tailwind 3.4 and lists only classes Tailwind 3 generates a rule for. Tailwind 3 does not know these names, so the sheet never gets them, and c:\Users\cfarias\Documents\zentikk\zentik\tests\resumen-tv.test.cjs:84-86 never checks them. The CI guard that the risk section for item 6 promises ("STACK-R7 y STACK-R8 en el CI") misses exactly the "parte sin cubrir" case it is there to catch.
   - How to reproduce: searching resumen-tv.css for `outline-hidden`, `z-100`, `blur-xs` or `radix-select-trigger` finds 0 matches, while button.tsx:10 contains `focus-visible:outline-hidden`.
   - What the requirement says: "La hoja de estilos de la tele DEBE definir, bajo `.resumen-tv`, cada clase escrita en los archivos que importa la página Soporte › Resumen y en los que importa el layout del panel que la envuelve."

Advisories:
1. This is not a defect, but it keeps the verdict at FAIL. R1, R6, R7, R9, R11 and R13 are Unverified only because mutation testing is not configured; their tests look sound. R2, R4, R5 and R10 are non-behavioral, with no evidence and no waiver. R12 is Not Met.
2. The R12 base pass is not credible. At base, package.json pins tailwind-merge ^2.6.0, which does not recognize `h-(--sidebar-width)` or `inset-shadow-*`, so tests/actualizacion-stack.test.cjs:98-102 should fail there. The base run probably resolved HEAD's node_modules (tailwind-merge 3.7.3). R12 needs a base run with the base dependencies installed. I cannot reproduce this from the input.
3. The TV sheet uses `inset: 0px` (resumen-tv.css:484 for `.inset-0`, :1726 for `after:inset-0`). The `inset` property needs Chromium 87 or later, and the code comments say the TV runs Chromium 68/79. These rules will not apply on the real TV. R7's token list does not cover this, and a "modo tele" capture taken in a modern browser will not show it. Only the R10 check on the real TV would catch it.
4. The generator applies Tailwind 3 meanings to class names whose meaning changed in Tailwind 4 (for example the default ring width and the shadow and blur scales). The TV can differ from modern rendering even when every class is covered. R5 and R10 should check for this.
5. The upgrade may stop the app's JavaScript from running on the TV; I cannot verify this from the evidence. package.json has no browserslist. As far as I know, Next 16 compiles for modern browsers by default (Chrome 111 and later), while Next 14 targeted Chrome 64. If so, the client bundle may not parse on Chromium 68/79: `markTvStyles` would never run and the client-rendered Resumen would not load at all. This is the most important thing for the owner's R10 test on the real TV. Consider declaring a browserslist.
6. R7 says "solo colores en hex", but the sheet also uses the keywords `transparent`, `currentColor` and `inherit` (for example resumen-tv.css:330, :1154, :1262). The test forbids only color functions. This is probably intended, but the wording is literal and should be clarified or accepted.
7. The R7 and R9 tests check the committed source file. The CSS that Next 16 actually ships after PostCSS and minification is not checked for the forbidden tokens.
8. package.json removed `"lint": "next lint"` (Next 16 drops that command) without a replacement, so `pnpm lint` no longer exists. No requirement covers this, but S3 says "eso quiero que veas todo".
9. Risk item 2: the R15 test exists and next.config.mjs is unchanged. The CSP-violation console check and the `curl -I` comparison depend on the R5 work, which has no evidence. The comment at next.config.mjs:6 still says "Next.js 14".
10. Risk item 5: c:\Users\cfarias\Documents\zentikk\zentik\.github\workflows\ci.yml runs `node --test` and `pnpm build` with `--frozen-lockfile` on Node 20. The Dockerfile uses node:20-alpine. This matches what the risk section promises, but the input has no run results.
11. R11 puts `ticketId` into the URL without `encodeURIComponent`. It already behaved this way at base.
12. There are 20 orphan tests tagged with DOC-, TKWAIT- and OSDN- IDs from other features. They do not affect this spec.
13. The diff is truncated: it ends at src/components/soporte/soporte-inbox.tsx. src/components/ui/*, src/lib/*, src/styles/resumen-tv.css, the removed Tailwind config and tests/* are not in it. I read the HEAD versions of the files the tests name, but I could not see their base versions.
