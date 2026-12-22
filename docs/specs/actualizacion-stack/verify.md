# Verify: actualizacion-stack

<!-- Written by sdd.mjs evidence. /cto-flow:verify fills ## Verdict. Never edit the matrix by hand. -->

Code-fingerprint: c4db37ff646542ff147b6d8a78042d4e1023247a28ab7cd75496803dba16d3fa
HEAD: be395ed53329e4205eb683125840b0ffcca85ae9
Base-SHA: 51b94fb21e81261438b48889d3df8dea319b9de3
Spec-commit: 98fa7fb4de8e08bea37c01d11d074b4a1f8363a3
Generated: 2026-12-22T20:13:27.408Z

| ID | S# | tests | result @be395ed vs base 51b94fb | file:line | Status |
|---|---|---|---|---|---|
| STACK-R1 | S1 | [STACK-R1] package.json pins the upgraded stack to exact versions | HEAD 1/1 pass; base 0/1 pass | tests/actualizacion-stack.test.cjs:79 | Unverified: mutation not configured |
| STACK-R2 | S7 | - | - | - | Unverified: non-behavioral, needs waive |
| STACK-R3 | S6 | [STACK-R3] package.json keeps the current majors of the packages left out of the upgrade | HEAD 1/1 pass; base 1/1 pass | tests/actualizacion-stack.test.cjs:14 | Met |
| STACK-R4 | S3 | - | - | - | Unverified: non-behavioral, needs waive |
| STACK-R5 | S8 | - | - | - | Unverified: non-behavioral, needs waive |
| STACK-R6 | S5 | [STACK-R6] without color-mix(), the html element gets resumen-tv while the Resumen is open | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:20 | Unverified: mutation not configured |
| STACK-R7 | S5 | [STACK-R7] the TV stylesheet uses only hex colors and no syntax the TV ignores | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:40 | Unverified: mutation not configured |
| STACK-R8 | S5 | [STACK-R8] the TV stylesheet has a rule for every class the Resumen page and the dashboard layout write; [STACK-R8] the committed TV stylesheet is exactly what pnpm tv-css generates; [STACK-R8] in dark mode the TV stylesheet keeps the one-side border colors; [STACK-R8] the TV stylesheet applies the dark: classes inside html.dark | HEAD 4/4 pass; base 0/4 pass | tests/resumen-tv.test.cjs:99 | Unverified: mutation not configured |
| STACK-R9 | S5 | [STACK-R9] only the Resumen page loads the TV stylesheet | HEAD 1/1 pass; base 0/1 pass | tests/resumen-tv.test.cjs:145 | Unverified: mutation not configured |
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
- 188 test case(s) at base

## Verdict
Verdict: pending
Evidence: c4db37ff646542ff147b6d8a78042d4e1023247a28ab7cd75496803dba16d3fa
Runs: 1
