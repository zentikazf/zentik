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
- **S10** (owner, 2026-12-23, after verify run 1, verbatim): "4A". Option 4A, as offered: "pasar R12 a `Kind: non-behavioral` en la spec. La aprobación queda vieja: la volvés a aprobar, y te muestra solo ese cambio. Después la cerrás con waiver, como R2. El test sigue en la suite como protección."
- Context, not a requirement of this spec (owner, 2026-12-21, verbatim): "quiero empezar a colocar componentes de manera correcta dentro de mi codigo! exactamente en el board!"

## Tasks

Spec approved 2026-12-22 (commit 4c6cb91). Every task runs inline: they are sequential, so no writer trigger applies.

**Delivery 1: Next 16 + React 19, still on Tailwind 3**
- [x] T1 (STACK-R5) [inline, evidence L6, L10, L12]: baseline before any change. Capture the 78 pages of `src/app` in light and dark at 1280 px against the local back, read-only. Save a PNG and a computed-style dump per page in a scratch folder outside the repo.
- [x] T2 (STACK-R3, STACK-R11, STACK-R15) [inline, RED L7, GREEN L8]:
  - preserve tests for STACK-R3 and STACK-R15;
  - RED test for STACK-R11.
- [x] T3 (STACK-R1 Next/React part, STACK-R2, STACK-R4) [inline, evidence L13, L14]:
  - re-check the 14-day versions and pin next, react, react-dom, @types/react, @types/react-dom and eslint-config-next;
  - run `pnpm audit`;
  - remove the `lint` script;
  - make the `[ticketId]` page read `params` as a promise;
  - suite, tsc and build.
- [x] T4 (STACK-R5) [inline, evidence L15]: compare all 78 pages against T1; expect zero differences.
- [ ] T5 [inline, evidence L16]: commit 7473969 (local); PR to develop waits for the owner (L11: no GitHub until the account change).

**Delivery 2: Tailwind 4 + TV stylesheet**
- [x] T6 (STACK-R1 rest, STACK-R12, STACK-R13, STACK-R14) [inline, RED L17, GREEN L19]:
  - Tailwind 4 deps and PostCSS config;
  - codemod;
  - move `tailwind.config.ts` into `globals.css`.
- [x] T7 (STACK-R6, STACK-R7, STACK-R8, STACK-R9) [inline, RED L18, GREEN L21, commit 018db0f, assess medium `under_budget`]: `tv-compat` detection, TV stylesheet generator, coverage test.
- [x] T8 (STACK-R5) [inline, evidence L22-L25, commit 9a890be]: compare all 78 pages, plus the TV-mode capture.
- [ ] T9 (STACK-R10): owner checks the Vercel preview on the real TV.
- [ ] T10: `/cto-flow:verify actualizacion-stack`, then close and promote to main.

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
- L5 (2026-12-22, owner, verbatim): "avisame cuando termines eso!" (after approving the spec and the risk paths): build delivery 1 and report.
- L6 (2026-12-22, evidence, T1 setup):
  - **Local data**: the local DB has the planner project and its tasks, but no clients, tickets, SLA packages or invoices, and no portal user. Client, cycle, package, ticket and invoice routes use an id that does not exist, so they capture their empty or not-found state; portal routes capture what the demo owner gets. Loading test data is a DB change, so it waits for the owner's OK (relevant for delivery 2).
  - **Production build, not dev**: captures run on `next build` + `next start` so dev-only overlays do not enter the comparison.
  - **Local build exit code**: `pnpm build` compiles and generates all pages, then exits 1 on Windows while copying `output: 'standalone'` (`EPERM: operation not permitted, symlink`): Windows does not allow the symlink without Developer Mode. This already happens on Next 14, before any change. STACK-R4 is proven by CI (Linux), where symlinks work.
- L7 (2026-12-22, T2 RED): `node --test tests/actualizacion-stack.test.cjs` on the unchanged code: STACK-R3 and STACK-R15 pass (preserve); STACK-R11 fails with `actual: '/tickets?ticket=undefined&panel=open'`, `expected: '/tickets?ticket=tk_123&panel=open'`.
- L8 (2026-12-22, T2 GREEN): with `[ticketId]/page.tsx` async and awaiting `params`, the three tests pass. The 14-day re-check on install day gives the same versions as L4 for next, eslint-config-next, react, react-dom, @types/react and @types/react-dom.
- L9 (2026-12-22, owner, verbatim): "podes crear datos de prueba pero en otro proyecto digo yo o depsues eliminas lo que creas para el ejemplo de prueba por favor"
- L10 (2026-12-22, T1 test data): a separate test organization in the LOCAL DB only, created through the local API by a scratch script (outside the repo): owner `stack-test-owner@zentik.test` with its personal org, clients Alfa (portal on, portal user `stack-test-portal@zentik.test`) and Beta, projects "Portal Alfa" and "Soporte Beta", tasks in several states with approved support hours, SLA calendar, categories, policies, types, coverage and a package, 5 tickets (open, in progress, waiting, resolved), a December invoice sent, and an invite code. The planner org is untouched. It stays until the end of delivery 2 (both comparisons need it), then it is deleted from the local DB.
  - The baseline runs twice: the planner org (`demo@zentik.app`) and the test org, both on the unchanged code.
  - Capture browser: Edge headless with sync and extensions off, and a guard that aborts if any extension or foreign tab appears (a first run got signed in and synced, so it was discarded).
- L11 (2026-12-22, owner, verbatim): "Bueno no subas nada a github ahora por que voy a cambiar de cuenta entonces no quiero que hagas nada! en github pero segui con lo que puedas". T5 commits locally only; push and PR wait until the owner says the account change is done.
- L12 (2026-12-22, T1 evidence): baselines on the unchanged code (Next 14.2.35, `next build` + `next start`): planner org 156/156 captures, test org 156/156. Noise floor, two runs of the test org on the same code: 11 of 156 pages differ, all explained by data that changes per run (relative-time text widths; the sessions list and the audit log grow with each login). Any other difference after the upgrade is a real change.
- L13 (2026-12-22, T3 install): `pnpm add` wrote `^` even with `-E`, so the six packages were pinned by hand to exact versions and the lockfile refreshed (`pnpm install`). One React in the tree (19.3.1). Only peer warning: `better-call 1.3.2` (from better-auth) wants `zod@^4`; it was already there before.
  - `pnpm audit` before vs after (same command on the base lockfile in a temp dir): 96 advisories before (6 critical, 54 high), 51 after (3 critical, 34 high). New after the upgrade: none. Gone: 45, the Next 14 ones included (3 critical RCE). The 51 left were all there before: better-auth 16, eslint 15, postcss 8, socket.io-client 4, autoprefixer 3, recharts 2, tailwindcss 2, eslint-config-next 1. Out of this spec's scope.
  - `node --test`: 177 pass, 0 fail. `pnpm exec tsc --noEmit`: exit 0.
- L14 (2026-12-22, T3 build): `pnpm build` on Next 16.5.1 (Turbopack) exits 0 on this machine, the standalone copy included; 51/51 static pages. Next set `jsx: react-jsx` and added `.next/dev/types/**/*.ts` to `include` in `tsconfig.json` (kept with the original formatting; a second build leaves it as is) and rewrote `next-env.d.ts`. `next start` serves the five security headers.
- L15 (2026-12-22, T4 comparison): 156 captures per org (78 pages, light and dark) on Next 16 vs the T1 baselines, comparing computed styles.
  - Colors are compared as sRGB bytes. Next 14 left the `globals.css` colors as `oklch()`; Turbopack (Lightning CSS) compiles each one to a hex fallback plus `lab()`, the same color (for example `oklch(0.145 0 0)` = `lab(2.75381 0 0)` = `#0a0a0a`). Side effect: browsers without `lab()`, like the TV, now get the hex fallbacks.
  - Next 16 adds a hidden `<div>` (`display: none`) at the start of `<body>`; hidden elements are left out of the comparison.
  - Result: no real visual difference. Pages that differ: the noise set from L12 (portal-notifications, profile-security, project-task, projects, settings-audit-log) plus two explained ones:
    - `settings-billing`: 0.14 px in the error card. The page already crashes before the upgrade with "(e.features || []).map is not a function" (pre-existing, not fixed here); the width follows the minified variable name inside that message.
    - `portal-projects` (planner org, light only): a button captured mid-animation (0.016 px).
  - `/tickets/{id}` lands on `/tickets?ticket={id}&panel=open` before and after. On Next 16 the HTTP status is 200 with a streamed `NEXT_REDIRECT;replace;...;307`; the Next 14 status code was not captured.
- L16 (2026-12-22, T5): local commit 7473969 `feat(stack): Next 16.5.1 y React 19.3.1, todavía con Tailwind 3`. Not pushed (L11).
  - `gentle-ai review assess` over b680df4..HEAD, committed-only, escalated with item 5: risk high, `review_due: true`.
  - Native review START stopped with `lens_context_budget_exceeded` (the lockfile diff alone is about 2.3k lines); no review authority was created. Not split: the reviewable remainder is the redirect page and its tests, while the dependency risk is covered by the audit diff (L13), the build (L14), the suite and the 78-page comparison (L15). Native review for this slice: unavailable. The independent check is `/cto-flow:verify` at T10.
- L17 (2026-12-22, T6 RED): four tests added to `tests/actualizacion-stack.test.cjs` before any Tailwind change. `node --test tests/actualizacion-stack.test.cjs`: 4 pass, 3 fail.
  - `[STACK-R1]` fails: `tailwindcss` is `^3.4.0`, not an exact version.
  - `[STACK-R12]` fails: with tailwind-merge 2.6.1, `cn("h-(--sidebar-width)", "h-4")` returns `h-(--sidebar-width) h-4`. The same happens with `inset-shadow-sm inset-shadow-md`.
  - `[STACK-R13]` fails: `globals.css` has no `@import 'tw-animate-css'`.
  - `[STACK-R14]` (preserve) passes: it pins the 46 `:root` and 45 `.dark` values of today. The font variables are left out, because R14 covers colors and `--radius`.
  - Versions older than 14 days, checked on 2026-12-22 (STACK-R2): `tailwindcss` 4.3.5, `@tailwindcss/postcss` 4.3.5 and `@tailwindcss/upgrade` 4.3.5 (2026-11-06), `tailwind-merge` 3.7.3 (2026-12-01), `tw-animate-css` 1.4.0 (2025-09-24). The TV generator alias `tailwindcss-v3` uses 3.4.19, the version that builds the CSS today.
  - Delivery 2 comparisons use a new delivery 1 baseline that records each element's position. A margin change whose box stays in place counts as equal, which is how Tailwind 4 moves the `space-x/y` margins.
- L18 (2026-12-22, T7 RED): new `tests/resumen-tv.test.cjs`. `node --test tests/resumen-tv.test.cjs`: 0 pass, 4 fail.
  - `[STACK-R6]`: `src/lib/tv-compat.ts` does not exist (ENOENT).
  - `[STACK-R7]`: `src/styles/resumen-tv.css` does not exist (ENOENT).
  - `[STACK-R8]`: `scripts/build-tv-css.mjs` does not exist (ERR_MODULE_NOT_FOUND).
  - `[STACK-R9]`: no file imports the sheet (`[]` instead of the Resumen page).
  - Finding: on today's build, theme colors with an opacity modifier (`bg-success/10`, `bg-destructive/...`) already compile to `color-mix()`, which the TV ignores. So the generator builds the sheet from the hex theme with one Tailwind 3 run per mode: light rules go under `.resumen-tv`, dark rules under `.resumen-tv.dark`. A single run with `var()` colors would keep those `color-mix()` rules.
- L19 (2026-12-22, T6 GREEN): Tailwind 4 in place.
  - `pnpm dlx @tailwindcss/upgrade@4.3.5 --force` (`--force` because of uncommitted tests and ledger it does not touch). It migrated 71 template files, `globals.css`, `postcss.config.js` and the dependencies, and deleted `tailwind.config.ts`. Most frequent renames: `shadow-sm`→`shadow-xs` (26), `focus:outline-none`→`focus:outline-hidden` (25), `focus-visible:outline-none`→`focus-visible:outline-hidden` (21), `outline-none`→`outline-hidden` (14), `backdrop-blur-sm`→`backdrop-blur-xs` (7), `shadow`→`shadow-sm` (5), `break-words`→`wrap-break-word` (5). No bare `ring` is left.
  - Codemod output fixed by hand:
    - it renamed the button variant `'outline'` to `'outline-solid'` in four `variant={...}` props (backlog, board, billing, tickets pagination), which broke the type check. Reverted;
    - it added `layer(base)` to the Google font `@import`, which Chromium 68 drops whole (the TV would lose Inter). Removed;
    - `@theme` → `@theme inline`, as the design says; with plain `@theme`, `--font-sans: var(--font-sans), ...` refers to itself;
    - added `@import 'tw-animate-css'` (STACK-R13) and `@custom-variant hover (&:hover)` (design);
    - kept its border compatibility block (`border-color: var(--color-gray-200, currentcolor)` on `*`, pseudo-elements and `::file-selector-button`), which keeps Tailwind 3's default gray border.
  - Dependencies (exact): `tailwindcss` 4.3.5, `@tailwindcss/postcss` 4.3.5, `tailwind-merge` 3.7.3, `tw-animate-css` 1.4.0. `autoprefixer` is gone. `pnpm add -E` again wrote `^3.7.3` for `tailwind-merge`; fixed by hand.
  - Change from the design: `tailwindcss-animate` 1.0.7 stays, moved to devDependencies, next to the new alias `tailwindcss-v3` (`npm:tailwindcss@3.4.19`). Both are for the TV generator (T7), which builds the dialog animations with that plugin. The app build no longer uses either.
  - Checks: `node --test tests/actualizacion-stack.test.cjs` 7/7 pass. `pnpm exec tsc --noEmit` exit 0. `pnpm build` exit 0, 51/51 static pages. Full `node --test`: 177 pass, 5 fail, all from T7 that has no code yet (`[STACK-R6]`..`[STACK-R9]` and `tests/resumen-compat.test.cjs`, which now reads `src/styles/resumen-tv.css`).
  - The visual comparison against the delivery 1 baseline runs in T8.
- L20 (2026-12-22, T6 native review): `gentle-ai review assess` on 398b750..3b7e85c, committed-only, untracked T7 files excluded, escalated with item 5: risk high (dependencies; the codemod touched `profile/security/page.tsx`), `review_due: true`. Owner standing choice: "Review this change" (granted). Lenses `review-risk` and `review-reliability`, lineage `review-50c511b4800eaec3`.
  - `review-risk`: completed. `review-reliability`: one CRITICAL, candidate-caused finding, `R3-001` (`src/app/globals.css:3-4`): with `@import 'tailwindcss'` every Tailwind rule sits in `@layer`, which Chromium 68/79 drops, so on the LG TV the Resumen loses its styles until the TV stylesheet of T7 exists.
  - The finding is right about this commit alone. T7 fixes it, but the correction budget is 200 lines and T7 is well over that (the generated sheet alone is about 2.4k lines). No correction plan was submitted; the lineage stays in `correction_required`. The owner decides whether to release it or to review T6 and T7 together. Until then, 3b7e85c must not ship without T7.
- L21 (2026-12-22, T7 GREEN):
  - `src/lib/tv-compat.ts`: `needsTvStyles(css)` is true when `CSS.supports('color', 'color-mix(in srgb, red, red)')` is false; `markTvStyles(root, css)` then adds `resumen-tv` to `<html>` and returns its cleanup. `soporte-resumen.tsx` calls it in one `useEffect`, so the class lives only while the Resumen is open.
  - `scripts/build-tv-css.mjs` (`pnpm tv-css`) writes `src/styles/resumen-tv.css`. It runs Tailwind 3.4.19 (alias `tailwindcss-v3`) over the Resumen page, the dashboard layout, the root layout and everything they import (61 files), once light and once dark, with the theme in hex. Every rule is scoped under `.resumen-tv`, dark values under `.resumen-tv.dark`; `color-mix(in oklab, ...)` in arbitrary classes is resolved to hex per mode; keyframes are renamed `resumen-tv-*`. Output: 644 rules, 55 KB, 0 rules outside `.resumen-tv`.
  - Only `src/app/(dashboard)/tickets/resumen/page.tsx` imports the sheet. The old `.resumen-compat` block (105 lines under `@supports not (color: oklch(0 0 0))`) left `globals.css`.
  - Checks: `node --test tests/resumen-tv.test.cjs tests/resumen-compat.test.cjs` 7/7. `pnpm exec tsc --noEmit` exit 0. Full `node --test`: 184/184.
  - Differential of `cn()`: the 146 calls in `src` with two or more literal classes, merged with tailwind-merge 2.6.1 (scratch install outside the repo) and 3.7.3: 0 differences. Sanity check: `h-(--x)` + `h-4` does differ (2.6.1 keeps both, 3.7.3 keeps `h-4`). New test `cn() merges classes the same way it did with tailwind-merge 2` pins four of those cases.
- L22 (2026-12-22, T8 first comparison): delivery 1 baseline (`stack-d1-*`) against the T6 build (`stack-d2-*`), demo org: 156 of 156 captures differ. Grouped by property:
  - `cursor: pointer -> default` on buttons, 150 pages: Tailwind 4 preflight. Restored in `globals.css` with the upgrade guide rule.
  - Line height: Tailwind 4 gives `text-xs`..`text-4xl` a unitless line height, so a child with another size (`text-[10px]`) gets a smaller one (16px -> 13.33px). Restored with fixed rem values in `@theme`.
  - `space-y-*`: Tailwind 4 puts the margin under every child but the last; a first child that is inline (the `<Label>` of about 158 forms) ignores it, and the field moves up 4-8px (162 elements, 52 pages). Restored with `@utility space-y-*` (Tailwind 3 selector) plus a `:where([class*=space-y-] > :not(:last-child))` reset in a later `@layer utilities` block, which cancels the Tailwind 4 rule and still loses to the child's own classes (`mb-4`). Checked with `@tailwindcss/node` 4.3.5: custom `@utility` rules come before the core ones, so the reset needs its own block.
  - `td`, `th`, `option` padding 1-2px -> 0: Tailwind 4 preflight. Restored with `padding: revert-layer`.
  - Same render, no change: `rounded-full` (9999px -> `calc(infinity * 1px)`), `space-y` margins that moved from top to bottom with the same box, `rotate-*` now in the `rotate` property instead of `transform`.
  - Owner decision pending: 112 of 127 opacity classes in `src` (`bg-primary/15`, `bg-success/10`, `text-sidebar-foreground/70`, ...) were never generated by Tailwind 3, because the theme colors are `var(--x)` without an alpha channel (checked by compiling `src` with the old config through `tailwindcss-v3`). Tailwind 4 generates them, so badges, alerts and pills get the tinted backgrounds the code asks for, and the sidebar text goes to 70%. R5 needs the owner to approve this or keep today's look.
- L23 (2026-12-22, T8 second comparison): build with the L22 fixes (`stack-d3-demo`): cursor, line height, `space-y` and cell padding no longer differ. Left:
  - Default palette: Tailwind 4 moved its colors to oklch, so `text-indigo-500` went from #6366f1 to about #615fff (10 elements, 2 pages). The code uses 17 shades (`amber-400`..`violet-500`, `gray-800`); all 17 are pinned in `@theme` with their Tailwind 3 hex.
  - Same render or noise: `rotate-*` in the `rotate` property, `ring-0` and `outline-hidden` drawing nothing either way, audit log widths (each capture adds login entries), animations caught mid-way.
  - TV capture (`tv-capture.mjs`, Resumen at 1920x1080, TV simulated by dropping `@layer`, `oklch`, `color-mix`, `:is`/`:where` and flex `gap`): same layout and colors as the normal mode, except the logo in dark mode, which stayed black. Cause: Tailwind 3.4 writes `dark:x` as `.dark\:x:is(.dark *)`, and the generator unwrapped it to `.dark\:x.dark *`, which never matches. RED: new `[STACK-R8] the TV stylesheet applies the dark: classes inside html.dark` failed with 11 broken selectors. GREEN: the generator rewrites `x:is(.dark *)` as `.dark x` before scoping; `pnpm tv-css` changed only those 11 selectors. Full `node --test`: 186/186.
- L24 (2026-12-22, T8 final comparison): build with the palette pinned and the `dark:` fix (`stack-d4-*`, both orgs, 156 captures each, against the delivery 1 baseline `stack-d1-*`):
  - Two more spots where Tailwind 3 let a responsive size override an explicit `leading-*` and Tailwind 4 does not (14px title: 20px -> 19.25px): `portal/tickets/page.tsx` gets `sm:leading-5`, `soporte/ticket-pane.tsx` gets `lg:leading-8`, which keep the Tailwind 3 result.
  - Everything else that differs, apart from the opacity classes: same render (`rotate`/`scale` properties, `rounded-full`, `ring-0`, `outline-hidden`, `divide-y` moving the line from the top of one row to the bottom of the previous one) or data that changes between captures (sessions list +121 rows, audit log entries, SLA badges that appear with time, animations caught mid-way).
  - Opacity classes: 18530 elements in the demo org and 17706 in the test org change only their alpha (owner decision, L22).
  - TV capture: normal and TV mode differ only in flex `gap` replaced by margins, `rounded-full` written as 9999px, and the sizes that follow from those; no color differs. The dark logo is pixel-identical in both modes.
  - Checks: full `node --test` 186/186; `pnpm build` exit 0.
- L25 (2026-12-22, owner decision on the opacity classes, verbatim): "1 quiero yo pero decime que es t6 y t7 por favor". Answer to "¿'Todo correcto' quiere decir 1A (quedarse con los colores con opacidad) ...?": option 1A, keep the 112 opacity classes that Tailwind 4 now generates. For STACK-R5 this is the owner's approval of that difference; it goes into the verify report. Decision 2 (the open T6 review) still pending.
- L26 (2026-12-22, owner decision on the T6 review, verbatim): "2a y despues continuemos con que era?". Option 2A: release the open T6 review and review T6 and T7 together.
  - Released `review-50c511b4800eaec3` (`gentle-ai review abandon`, reason `operator_disposition`, discarded work: risk and reliability results, R3-001 present).
  - T6..T8 as one candidate (398b750..9a890be, 4490 lines) stopped at START with `lens_context_budget_exceeded`; no authority created. T6 alone had already been through risk (no blocker) and reliability (only R3-001, fixed by T7).
  - Reviewing T7+T8 (3b7e85c..9a890be, 3246 lines, medium): consent granted per the owner's standing preference and 2A; lineage `review-b003a60dd80ed522`, lenses risk and reliability.
- L27 (2026-12-22, review of T7+T8): `review-b003a60dd80ed522` approved and acknowledged (`gentle-ai.review-acknowledged/v1`). Risk: no finding. Reliability: two non-blocking warnings, both fixed:
  - R3-001 (`scripts/build-tv-css.mjs:331-342`): in TV dark mode `border-t-transparent` and `border-l-transparent` were lost (a spinner becomes a closed ring), because the dark copy repeated `border-color` but not the one-side colors. RED: new `[STACK-R8] in dark mode the TV stylesheet keeps the one-side border colors` listed both. GREEN: when the dark copy repeats a shorthand it also repeats its longhands (`border-top-color`...); the sheet gains only those two dark rules.
  - R3-002 (`tests/resumen-tv.test.cjs:72-87`): the coverage test did not catch a stale sheet whose values changed. New `[STACK-R8] the committed TV stylesheet is exactly what pnpm tv-css generates`; RED observed after the generator fix and before regenerating, GREEN after `pnpm tv-css`.
  - Full `node --test`: 188/188.
- L28 (2026-12-22, verify): `sdd evidence` refused: "sdd: commit the code first; evidence speaks for a commit. Uncommitted: AGENTS.md". The file is written by `next dev` (Next 16, `node_modules/next/dist/server/lib/generate-agent-files.js`; it can be turned off with `agentRules: false` in `next.config`). Owner, verbatim: "3b, y para que escribe el next dev?". `AGENTS.md` added to `.gitignore`.
- L29 (2026-12-22, verify, first evidence at e37e81e): two rows Not Met, neither from the code.
  - STACK-R6 "no test tagged [STACK-R6]": cto-flow's JUnit parser (`sdd-evidence.mjs:40`, `<testcase\b([^>]*?)...`) stops at the first `>`, and the test name had `<html>` (Node writes it as `&lt;html>`). The test is renamed to "the html element"; same assertions, 7/7 pass.
  - STACK-R12 "tagged tests already pass at base_sha": the base run links HEAD's `node_modules` into the base worktree (`sdd-evidence.mjs:115-118`), so at base `cn()` already runs on tailwind-merge 3. Decision pending with the owner.
  - The spec declares risk item 2, so every behavioral row also needs mutation (`mutation_command` is null): R1, R7, R8, R9, R11, R13 show "Unverified: mutation not configured".
- L30 (2026-12-22, verify run 1 of 2): verifier FAIL, recorded in `docs/specs/actualizacion-stack/verify.md` (evidence f53487683ab8). One blocker plus advisories; correction batch:
  - Blocker STACK-R8: 10 classes the Resumen writes with Tailwind 4 names had no rule in the TV sheet (`outline-hidden`, `focus:`/`focus-visible:outline-hidden`, `z-100`, `backdrop-blur-xs`, `h-(--radix-select-trigger-height)`, `min-w-(--radix-select-trigger-width)`, `data-disabled:opacity-50`, `data-disabled:pointer-events-none`, `wrap-break-word`). Cause: `tvClasses()` listed classes with Tailwind 3, which does not know those names, so neither the sheet nor the test saw them. RED: `tvClasses()` now uses Tailwind 4's own scanner (`@tailwindcss/oxide`) and compiler; the R8 coverage test listed exactly those 10. GREEN: the generator gives each one its Tailwind 3 spelling (`tw3Spelling()`), lets Tailwind 3 generate it and renames the rule back.
  - Advisory 3 (`inset` needs Chromium 87): RED, new test found `inset: 0px` twice; GREEN, the generator writes top/right/bottom/left.
  - Advisory 5 (JavaScript on the TV): confirmed. The Next 16 build had `?.`/`??` in 125 of 147 client chunks (Chromium 79 cannot parse them; Next 16 targets Chrome 111+, Next 14 targeted Chrome 64). Added Next 14's targets as `browserslist` in package.json: 0 of 147 chunks fail an ES2019 parse. Without it the CSS minifier also folds top/right/bottom/left back into `inset` in the shipped TV CSS. RED/GREEN: new test pinning the targets fails on HEAD's package.json and passes now.
  - Advisory 4 (classes whose meaning changed in Tailwind 4): none of shadow, shadow-sm, rounded, blur, blur-sm, ring or outline-none is written in the Resumen sources; `outline` appears only as a button variant name.
  - Not changed, reported to the owner: advisory 8 (`pnpm lint` gone with Next 16), advisory 9 (next.config.mjs:6 comment says "Next.js 14"), advisory 11 (pre-existing).
- L31 (2026-12-22, checks of the correction batch): `browserslist` changes the shipped CSS (165 KB → 196 KB: selector lists with `::backdrop` split, `@supports` fallbacks, vendor prefixes). D5 (demo org, 78 pages, light and dark, build with `browserslist`) against D4: no computed style changes in current Edge; only noise already seen (audit log widths, animations caught mid-way, the task's "Creada" relative time) and a web font not loaded yet on `auth-forgot-password` (identical on recapture). TV mode capture (`stack-tv5`) against `stack-tv4`: no differences. Full `node --test`: 191/191. Commits eb274aa (TV sheet) and this one (`browserslist`).
- L32 (2026-12-22, native review): slice 9a890be..be395ed assessed high (escalated, item 5: `browserslist` changes the build of the whole app); consent granted per the owner's standing preference; lineage `review-6da34af51092594f`, lenses resilience and reliability: approved and acknowledged. Reviewed boundary is now be395ed. Non-blocking advisories, left as later work:
  - R3-001 (warning): the `browserslist` test pins only the array; nothing in CI checks that the shipped chunks parse as ES2019 or that the shipped TV CSS keeps top/right/bottom/left (both were checked by hand, L30-L31).
  - R3-002 (suggestion): the dark longhand repetition in `buildTvCss()` matches longhands by name prefix and suffix, a heuristic.
  - R3-003 (suggestion): `respell()` renames one respelled class per selector; a selector with two respelled names would keep a Tailwind 3 name. No Resumen selector has two today.
  - R4-001 (suggestion): the JS bundle size change from `browserslist` is not measured (CSS: 165 KB → 196 KB).
  - The refreshed `verify.md` (evidence at be395ed, verifier runs 1 of 2) went through `review-725ccc66f701123b`: low risk, non-executable only, approved and acknowledged.
- L33 (2026-12-23, owner, verbatim): "4A". STACK-R12 gets `Kind: non-behavioral` (S10): the base run of `sdd evidence` reuses HEAD's `node_modules`, so no test can fail there for a dependency upgrade. The behavior was proven by hand in L17 (RED with tailwind-merge 2.6.1) and the `[STACK-R12]` test stays in the suite. The spec approval goes stale until the owner approves again; T6 stays done because the code does not change, and the row closes with a waiver in T10.
