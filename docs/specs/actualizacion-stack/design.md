# Diseño: actualizacion-stack

<!-- Solo las secciones `## Risk: item N (...)` entran en el hash de la aprobación. Una por cada ítem declarado en la línea Risk de requirements.md. -->

## Enfoque

Dos entregas, cada una con su PR a develop y su vista previa de Vercel. La rama `feat/79-migracion-stack` sirve solo como referencia: está 55 commits atrás de develop y no se retoma.

**Antes de tocar nada (base de STACK-R5).** Se capturan las 78 páginas de `src/app` en `origin/develop`, en tema claro y oscuro, a 1280 px:

- con el back local y su seed, solo lectura (las páginas con parámetros usan IDs del seed);
- una captura PNG y un volcado de estilos calculados por elemento, con el mismo script CDP que ya se usó para el Resumen;
- todo en una carpeta temporal fuera del repo; al ledger va solo el informe.

**Entrega 1: Next 16 y React 19, con Tailwind 3 todavía.**

- `package.json` fija las versiones de STACK-R1 que no son de Tailwind (`next`, `react`, `react-dom`, `@types/react`, `@types/react-dom`, `eslint-config-next`) y las anota con su fecha de publicación en el ledger (STACK-R2).
  - Se borra el script `"lint": "next lint"`, porque el comando no existe en Next 16 y el repo no tiene config de ESLint.
  - STACK-R3 queda cubierto por un test que fija las versiones mayores que no se tocan.
- `src/app/(dashboard)/tickets/[ticketId]/page.tsx` pasa a `params: Promise<{ ticketId: string }>`, con una función `async` y `await params` (STACK-R11).
- `tsconfig.json` y `next-env.d.ts` reciben lo que reescribe `next build` (`jsx: react-jsx` y los tipos de rutas).
- Se comprueba que `next.config.mjs` sigue igual: `output: 'standalone'`, `rewrites`, `headers` y `images.remotePatterns` valen en 16. STACK-R15 queda cubierto por un test que llama a `headers()` y compara contra los valores de hoy.
- El build pasa a Turbopack, que es el default de Next 16; el repo no tiene config de webpack propia (STACK-R4).
- Node 20 del CI y del `Dockerfile` cumple el mínimo de Next 16 (20.9). Se revisa la versión de Node del proyecto en Vercel.
- Comparación STACK-R5 contra la base: se espera cero diferencias.

**Entrega 2: Tailwind 4 y la hoja de la tele.**

- Dependencias:
  - entran `tailwindcss` 4, `@tailwindcss/postcss` 4, `tailwind-merge` 3 (STACK-R12) y `tw-animate-css` (STACK-R13);
  - salen `tailwindcss-animate` y `autoprefixer`;
  - `postcss.config.js` pasa a `{ plugins: { '@tailwindcss/postcss': {} } }`.
- Clases: se corre `@tailwindcss/upgrade`, en la misma versión, para renombrar clases (shadow, rounded, blur, `outline-none` → `outline-hidden`, `flex-shrink`/`flex-grow`). Después se revisa a mano `space-x/y` (591 líneas) y `divide` (38 líneas) contra las capturas.
- `tailwind.config.ts` se borra y su contenido pasa a `src/app/globals.css`:
  - `@import` de la fuente antes de `@import 'tailwindcss'`, después `@import 'tw-animate-css'`;
  - `@custom-variant dark (&:is(.dark *))` y `@custom-variant hover (&:hover)`, para conservar el hover de Tailwind 3 en pantallas táctiles;
  - `@theme inline` con los colores y la escala de radios (`--radius-lg: var(--radius)`, `md` −2px, `sm` −4px);
  - `@utility container` con el centrado y el padding de hoy.
  - Las variables de `:root` y `.dark` no cambian de valor (STACK-R14).
- La tele (S5, opción 1A):
  - `src/lib/tv-compat.ts` exporta `needsTvStyles(css)`, que devuelve `true` cuando `css.supports('color', 'color-mix(in srgb, red, red)')` es falso.
  - `soporte-resumen.tsx` usa esa función para agregar `resumen-tv` a `<html>` al montarse y sacarla al desmontarse (STACK-R6). Va en `<html>` y no en el contenedor del Resumen, para que también alcance a los menús que Radix abre en un portal y al layout del panel.
  - `src/styles/resumen-tv.css` es CSS común y solo se importa desde la página del Resumen (STACK-R9):
    - colores en hex, tomados de los valores de `.resumen-compat` de hoy;
    - sin `@layer`, `@property`, `oklch()`, `color-mix()`, `:where()` ni `:is()` (STACK-R7);
    - cada regla bajo `.resumen-tv`.
  - En un navegador moderno esa clase nunca está, así que la hoja no afecta nada. En la tele, Tailwind 4 no aplica (descarta sus bloques `@layer`) y esta hoja da todos los estilos, incluido el reset base.
  - La hoja no se escribe a mano. La genera `scripts/build-tv-css.mjs`:
    - corre Tailwind 3.4 (`tailwindcss-v3`, alias de dev) sobre los archivos que importan, directa o indirectamente, la página del Resumen y el layout del panel;
    - usa el tema en hex y `darkMode: 'class'`;
    - pasa las reglas por PostCSS para anteponer `.resumen-tv` a cada selector (y `.resumen-tv.dark` cuando el selector empieza en `.dark`).
    - La hoja generada se commitea. Cuando cambia el diseño del Resumen se corre `pnpm tv-css`.
  - El test de STACK-R8 calcula el mismo grafo de imports, extrae las clases escritas en esos archivos y verifica que cada una tenga regla en la hoja. Así una hoja desactualizada rompe el CI.
  - Se conservan la detección de `flex gap` y `.no-flex-gap` de hoy: la tele tampoco entiende `gap` en flex.
- Comparación STACK-R5 contra la base, más la captura en modo tele y la prueba del dueño en la tele real sobre la vista previa (STACK-R10).

## Alternativa descartada

- **Escribir la hoja de la tele a mano.** Son cientos de clases entre el Resumen, sus filtros y diálogos, y el layout del panel, y cada cambio de diseño obliga a rehacerla. Generarla desde las mismas clases, con un test que verifica la cobertura, convierte el "en contra" de S5 en un comando.
- **Parches de PostCSS sobre la salida de Tailwind 4 (opción 1B de S5).** Nadie lo probó con un Chromium tan viejo, y el polyfill de `@layer` agrega hacks de especificidad (`:not(#\#)`) sobre toda la hoja.
- **Retomar y rebasear `feat/79-migracion-stack`.** Está 55 commits atrás y `globals.css` cambió mucho en develop. Rehacerla en limpio, tomando sus ideas (el codemod y las variantes `dark` y `hover`), cuesta menos y deja una historia legible.

## Observabilidad

- **Cada PR:**
  - el CI de GitHub: `node --test`, el build con `--frozen-lockfile` y sdd-check;
  - la vista previa de Vercel, con su log de build y la consola del navegador durante las capturas, que también muestra si la CSP bloquea algo;
  - el informe de comparación STACK-R5, con cada diferencia (página, tema, elemento, propiedad, antes y después), que queda resumido en el ledger.
- **Después de cada paso a producción:**
  - los errores de runtime de Vercel durante 24 h;
  - una revisión de que el código publicado tiene las versiones nuevas;
  - los headers de la respuesta de app.zentikk.com, comparados con los de antes.

## Dependency gate

| Paquete | Versión (candidata al 2026-12-21) | Publicada | Licencia |
|---|---|---|---|
| next / eslint-config-next | 16.5.1 | 2026-12-07 | MIT |
| react / react-dom | 19.3.1 | 2026-10-14 | MIT |
| @types/react / @types/react-dom | 19.3.3 / 19.3.0 | 2026-11-25 / 2026-09-09 | MIT |
| tailwindcss / @tailwindcss/postcss | 4.3.5 | 2026-11-06 | MIT |
| tailwind-merge | 3.7.3 | 2026-12-01 | MIT |
| tw-animate-css | 1.4.0 | 2025-09-24 | MIT |
| tailwindcss-v3 (alias `npm:tailwindcss@3.4`, solo dev, para la hoja de la tele) | última 3.4.x con 14 días | a confirmar | MIT |
| @stryker-mutator/core (solo dev, mutation testing de la verificación; S11 del ledger) | 9.6.1 (la 10.x pide Node 22 y el CI usa 20) | 2026-04-10 | Apache-2.0 |

- Salen `tailwindcss-animate` y `autoprefixer`.
- CVE: el día de la instalación se corre `pnpm audit` y la salida va al ledger. Un CVE alto o crítico en estas versiones bloquea la entrega.
- Las fechas se vuelven a calcular el día de la instalación (STACK-R2).

## Risk: item 2 (CSP y headers de seguridad de next.config.mjs pasan por la actualización de Next)

**Qué puede salir mal.** Next 16 cambia cómo inyecta los scripts de hidratación. Con la CSP actual (`'unsafe-inline'` sin `'unsafe-eval'`), el navegador podría bloquear alguno y la app no hidrataría. También, al tocar `next.config.mjs`, un header de seguridad podría perderse o cambiar de valor.

**Cómo se detecta.**
- El test de STACK-R15 compara lo que devuelve `headers()` con los valores de hoy.
- La consola de la vista previa durante las capturas de STACK-R5 marca toda violación de CSP. Además, una página sin hidratar se ve distinta en la comparación.
- Se compara `curl -I` contra la vista previa y contra producción.

**Cómo se revierte.** Revert del PR, que es solo front. En producción, Vercel vuelve al deploy anterior en segundos (Instant Rollback).

## Risk: item 5 (dependencias, build y deploy de toda la app)

**Qué puede salir mal.**
- El build falla en Vercel o en el CI (Turbopack por defecto, lockfile nuevo).
- Una dependencia se comporta distinto con React 19 en runtime.
- La versión de Node del CI, del `Dockerfile` o de Vercel no cumple el mínimo de Next 16.

**Cómo se detecta.**
- El CI de cada PR: tests, y build con `--frozen-lockfile`.
- La vista previa de Vercel de cada PR.
- STACK-R4 y la comparación de STACK-R5, que abre las 78 páginas.
- Los errores de runtime de Vercel en las 24 h posteriores a cada paso a producción.

**Cómo se revierte.**
- Las dos entregas son PRs separados y cada una se revierte sola. Revertir la 2 deja Next 16 con Tailwind 3.
- El lockfile vuelve con el revert.
- En producción, Vercel vuelve al deploy anterior en segundos.
- El paso de develop a main se hace recién después de probar la vista previa.

## Risk: item 6 (cambios visuales que ningún test unitario detecta)

**Qué puede salir mal.**
- Los renombres de clases y el cambio de selector de `space-x/y` y `divide` alteran espaciados, bordes, sombras o el anillo de foco en alguna pantalla.
- La tele queda sin estilos o con una parte sin cubrir.

**Cómo se detecta.**
- La comparación de STACK-R5 en las 78 páginas, en claro y oscuro: estilos calculados más capturas.
- STACK-R7 y STACK-R8 en el CI, para la hoja de la tele.
- La captura en modo tele y la prueba del dueño en la tele real (STACK-R10).

**Cómo se revierte.** Cada diferencia se corrige antes del merge, o el dueño la aprueba en el informe. Si algo se escapa a producción, se revierte la entrega 2 sola y Next 16 queda en su lugar.
