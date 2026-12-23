# Verify: actualizacion-stack

<!-- Written by sdd.mjs evidence. /cto-flow:verify fills ## Verdict. Never edit the matrix by hand. -->

Code-fingerprint: 283348bd8d56523595b147b240a1ed8b37b7d1c6b665b1cde12c980aab8e8111
HEAD: 2c6174181036230dd6c3265763dfca2bafb123d7
Base-SHA: 51b94fb21e81261438b48889d3df8dea319b9de3
Spec-commit: 3f0613fa25721e4e6acc11187ae8b805468d978b
Generated: 2026-12-23T14:53:25.182Z

| ID | S# | tests | result @2c61741 vs base 51b94fb | file:line | Status |
|---|---|---|---|---|---|
| STACK-R1 | S1 | [STACK-R1] package.json pins the upgraded stack to exact versions | HEAD 1/1 pass; base 0/1 pass | tests/actualizacion-stack.test.cjs:79 | Met |
| STACK-R2 | S7 | - | - | - | Waived: Veriried |
| STACK-R3 | S6 | [STACK-R3] package.json keeps the current majors of the packages left out of the upgrade | HEAD 1/1 pass; base 1/1 pass | tests/actualizacion-stack.test.cjs:14 | Met |
| STACK-R4 | S3 | - | - | - | Waived: Verified |
| STACK-R5 | S8 | - | - | - | Waived: Verified |
| STACK-R6 | S5 | [STACK-R6] without color-mix(), the html element gets resumen-tv while the Resumen is open | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:20 | Met |
| STACK-R7 | S5 | [STACK-R7] the TV stylesheet uses only hex colors and no syntax the TV ignores | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:41 | Met |
| STACK-R8 | S5 | [STACK-R8] the TV stylesheet has a rule for every class the Resumen page and the dashboard layout write; [STACK-R8] the committed TV stylesheet is exactly what pnpm tv-css generates; [STACK-R8] in dark mode the TV stylesheet keeps the one-side border colors; [STACK-R8] the TV stylesheet applies the dark: classes inside html.dark | HEAD 4/4 pass; base 0/4 pass | tests/resumen-tv.test.cjs:100 | Met |
| STACK-R9 | S5 | [STACK-R9] only the Resumen page loads the TV stylesheet | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:146 | Met |
| STACK-R10 | S5 | - | - | - | Waived: verified |
| STACK-R11 | S3 | [STACK-R11] /tickets/{ticketId} redirects to the open panel, reading params as a promise | HEAD 1/1 pass; base 0/1 pass | tests/actualizacion-stack.test.cjs:28 | Met |
| STACK-R12 | S3 | [STACK-R12] cn() keeps only the last of two Tailwind 4 classes for the same property | HEAD 1/1 pass; base 1/1 pass | tests/actualizacion-stack.test.cjs:98 | Waived: Verified |
| STACK-R13 | S3 | [STACK-R13] globals.css imports tw-animate-css | HEAD 1/1 pass; base 0/1 pass | tests/actualizacion-stack.test.cjs:112 | Met |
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
- 188 test case(s) at base

## Verdict
Verdict: PASS
Evidence: 283348bd8d56523595b147b240a1ed8b37b7d1c6b665b1cde12c980aab8e8111
Runs: 2

Rows:
| ID | Matrix | Verifier | Note |
|---|---|---|---|
| STACK-R1 | Met | agree | tests/actualizacion-stack.test.cjs:79 checks every package for exact x.y.z and the right major, and checks eslint-config-next equals next. package.json matches: next 16.5.1, react/react-dom 19.3.1, @types/react 19.3.3, @types/react-dom 19.3.0, tailwindcss 4.3.5, @tailwindcss/postcss 4.3.5, tailwind-merge 3.7.3, tw-animate-css 1.4.0, eslint-config-next 16.5.1. Fails at base. |
| STACK-R2 | Waived | agree | Owner waiver. Its reason ("Veriried") cites no publish dates, and I cannot check the 14-day rule from the evidence. |
| STACK-R3 | Met | agree | Preserve test pins recharts 2, zod 3, lucide-react 0, react-day-picker 9, react-markdown 9, typescript 5. Passes at base and HEAD, and package.json keeps those ranges. |
| STACK-R4 | Waived | agree | Owner waiver, recorded at fingerprint c4db…, not the current code. The CI `build` job (`pnpm build`, frozen lockfile) still enforces it on every PR. |
| STACK-R5 | Waived | agree | Owner waiver, recorded at fingerprint c4db…. The code changed at least twice after that (438e…, then 283348…). See advisory 1. |
| STACK-R6 | Met | agree | tests/resumen-tv.test.cjs:20 calls markTvStyles with a fake CSS.supports. The class is added without color-mix(), removed on cleanup, and never added with color-mix(). It also pins the useEffect wiring at soporte-resumen.tsx:77. src/lib/tv-compat.ts does this. Fails at base. |
| STACK-R7 | Met | agree | :41 rejects all six forbidden tokens and any rgb/hsl/hwb/lab/lch/oklab/color() function. The sheet has only hex values, plus the `transparent` and `currentColor` keywords (advisory 3). |
| STACK-R8 | Met | agree | :100 compares every class that Tailwind 4 turns into a utility, across the import graph of the page and both layouts, with the `.resumen-tv` selectors in the sheet. :117 requires the committed sheet to equal the generator's output. :123 and :135 guard the dark copy. Fails at base. |
| STACK-R9 | Met | agree | :146 scans src for imports of resumen-tv.css and expects only tickets/resumen/page.tsx, which imports it at line 6. Fails at base. |
| STACK-R10 | Waived | agree | Owner waiver (real TV), recorded at fingerprint 438e…, one code change before the current one. |
| STACK-R11 | Met | agree | :28 loads the page with a mocked redirect and params as a Promise, and asserts `/tickets?ticket=tk_123&panel=open`. The page awaits params. Fails at base. |
| STACK-R12 | Waived | agree | Made non-behavioral and waived by the owner (S10). The test at :98 stays in the suite and passes. |
| STACK-R13 | Met | agree | :112 checks `@import 'tw-animate-css';`. globals.css:4 has it. Fails at base. |
| STACK-R14 | Met | agree | Preserve test pins every color variable and --radius of :root and .dark. Passes at base and HEAD, and globals.css:225-354 keeps them. |
| STACK-R15 | Met | agree | Preserve test imports next.config.mjs in production mode and deep-compares the five headers and the full CSP. next.config.mjs is not in the diff (unchanged), and the test passes at base and HEAD. |

S#:
| S# | Requirements | Verdict | Note |
|---|---|---|---|
| S1 | STACK-R1 | met | Every pinned version is a plain x.y.z with no pre-release suffix. |
| S3 | STACK-R4, STACK-R11, STACK-R12, STACK-R13 | met | Params-as-promise redirect and tw-animate-css import are met. Build and cn() are waived by the owner, and CI runs the build. |
| S5 | STACK-R6, STACK-R7, STACK-R8, STACK-R9, STACK-R10 | met | Separate sheet in hex, loaded only by the Resumen page, covering the page and layout utilities. The owner confirmed on the TV (R10, waived). Caveats in advisories 2 and 3. |
| S6 | STACK-R3 | met | Majors kept outside the upgrade. The extra dependencies (tailwindcss-v3 alias for the TV generator, Stryker) are explained by S5 and S11. |
| S7 | STACK-R2 | met | Waived by the owner. "esperar los 14 días" cannot be checked from the evidence (advisory 4). |
| S8 | STACK-R5, STACK-R14 | met | Theme values pinned (R14). Visual comparison waived by the owner (R5), but on earlier code (advisory 1). |

Risk sections:
- Item 2 (CSP/headers): the R15 guard is in place and next.config.mjs is unchanged. The other checks it promises are manual (console during captures, `curl -I`) and cannot be checked here. Rollback is a plain PR revert.
- Item 5 (deps/build/deploy): c:\Users\cfarias\Documents\zentikk\zentik\.github\workflows\ci.yml runs `node --test` and `pnpm build` with `--frozen-lockfile`. CI and c:\Users\cfarias\Documents\zentikk\zentik\Dockerfile use Node 20, which is at least the Next 16 minimum of 20.9.
- Item 6 (visual): the R7 and R8 tests run in CI through `node --test`. The rest (R5 comparison, R10 TV check) is covered by owner waivers.

Blockers:
none

Advisories:
1. The waivers are stale. R2, R4, R5 and R12 were recorded at fingerprint c4db…, R10 at 438e…, and the current code is 283348…. The owner's "Verified" for the 78-page comparison (R5) and the TV check (R10) covers earlier code. Re-confirming them on the final code is advisable.
2. R8's test only counts classes that Tailwind 4 turns into utilities. The non-Tailwind class `no-flex-gap` (soporte-resumen.tsx:187) has no rule under `.resumen-tv` in the TV sheet. Its rules are in globals.css:371-473, which loads on every page. They are unlayered, so they still reach the TV. They probably existed at base, but the truncated diff cannot confirm that.
3. The TV sheet uses the keywords `transparent` and `currentColor` (for example resumen-tv.css:229, 1169, 1277). These are not hex literals. The R7 test does not catch them, and the requirement only says "solo colores en hex".
4. The R2 waiver reason ("Veriried") gives no npm publish dates or commit date, so the 14-day rule for next 16.5.1, react 19.3.1 and the others has no evidence in the input.
5. diff_truncated is true: the diff stops inside src/app/globals.css. I checked the files after that point (scripts/build-tv-css.mjs, src/lib/tv-compat.ts, src/styles/resumen-tv.css, soporte-resumen.tsx, the tests) in the working tree, which may not equal head_sha exactly.
6. The `lint` script (`next lint`, removed in Next 16) was deleted and nothing replaced it. There is no ESLint config in the repo, so linting is simply not set up. This was already the case at base.
7. The risk item 5 rollback says the two deliveries are separate PRs ("Revertir la 2 deja Next 16 con Tailwind 3"). The base..HEAD range has both, so I cannot confirm they are independently revertible.
8. CI and the Dockerfile use Node 20, which reached end-of-life in April 2026. It still meets the Next 16 minimum.
9. The orphan_tests are tagged DOC-, TKWAIT- and OSDN- (other specs) and do not affect this feature. Mutation is 76.5 against a threshold of 70 (S12) with exit 0. removed_id_tests, probes, base_run_notes and lint_flags are empty.

Files consulted: c:\Users\cfarias\Documents\zentikk\zentik\tests\actualizacion-stack.test.cjs, c:\Users\cfarias\Documents\zentikk\zentik\tests\resumen-tv.test.cjs, c:\Users\cfarias\Documents\zentikk\zentik\package.json, c:\Users\cfarias\Documents\zentikk\zentik\next.config.mjs, c:\Users\cfarias\Documents\zentikk\zentik\src\app\globals.css, c:\Users\cfarias\Documents\zentikk\zentik\src\styles\resumen-tv.css, c:\Users\cfarias\Documents\zentikk\zentik\scripts\build-tv-css.mjs, c:\Users\cfarias\Documents\zentikk\zentik\src\lib\tv-compat.ts, c:\Users\cfarias\Documents\zentikk\zentik\src\components\soporte\resumen\soporte-resumen.tsx, c:\Users\cfarias\Documents\zentikk\zentik\src\app\(dashboard)\tickets\[ticketId]\page.tsx, c:\Users\cfarias\Documents\zentikk\zentik\src\app\(dashboard)\tickets\resumen\page.tsx, c:\Users\cfarias\Documents\zentikk\zentik\postcss.config.js, c:\Users\cfarias\Documents\zentikk\zentik\Dockerfile, c:\Users\cfarias\Documents\zentikk\zentik\.github\workflows\ci.yml
