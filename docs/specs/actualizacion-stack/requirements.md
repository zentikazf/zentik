# Requisitos: actualizacion-stack

Capability: STACK
Story: -
Risk: item 2 (CSP y headers de seguridad de next.config.mjs pasan por la actualización de Next), item 5 (dependencias, build y deploy de toda la app), item 6 (cambios visuales que ningún test unitario detecta)

<!-- sdd:informative -->
> Reglas (este bloque no entra en el hash de la aprobación):
>
> - Un ID permanente `STACK-R<n>` por requisito. Nunca se reutiliza, ni siquiera después de un `REMOVED`.
> - EARS, un solo `SHALL` (o `DEBE`) por requisito, sin verbos blandos.
> - `Source: S#` cita la respuesta textual del líder en `odd/tasks/actualizacion-stack.md`. `Source: proposed` marca lo que agregó Claude; obliga recién cuando se aprueba.
> - `Kind:` `behavioral` (default; su test falla en `base_sha` y pasa en HEAD), `preserve` (su test pasa en la base y en HEAD) o `non-behavioral` (sin test; se cierra con `waive`).
> - Los tests llevan el ID en el nombre: `[STACK-R1] ...`.
>
> Contexto:
>
> - Alcance acordado (S6, opción 2A): Next, React y Tailwind, más lo que esas versiones obligan a cambiar.
> - Quedan afuera recharts 3, zod 4, lucide 1, react-day-picker 10, react-markdown 10, TypeScript 7 y BoardUI.
> - Versiones candidatas al 2026-12-21, con 14 días o más (S7): next y eslint-config-next 16.5.1, react y react-dom 19.3.1, @types/react 19.3.3, @types/react-dom 19.3.0, tailwindcss y @tailwindcss/postcss 4.3.5, tailwind-merge 3.7.3 y tw-animate-css 1.4.0. Se vuelven a calcular el día de la instalación.
> - `base_sha` (51b94fb) salió del `develop` local, que estaba atrasado; `origin/develop` era b680df4. La comparación visual de STACK-R5 toma como referencia `origin/develop` antes del cambio, no `base_sha`.
<!-- /sdd:informative -->

## ADDED

### STACK-R1
El sistema DEBE declarar en `package.json`, como versiones exactas sin `^` ni `~`, `next` 16, `react` 19, `react-dom` 19, `@types/react` 19, `@types/react-dom` 19, `eslint-config-next` en la misma versión que `next`, `tailwindcss` 4, `@tailwindcss/postcss` 4, `tailwind-merge` 3 y `tw-animate-css`.
Source: S1

### STACK-R2
Cada versión que fija STACK-R1 DEBE estar publicada en npm como versión estable, sin sufijo de pre-release, al menos 14 días antes del commit que la instala.
Source: S7
Kind: non-behavioral

### STACK-R3
El sistema DEBE mantener en `package.json` las versiones mayores actuales de `recharts` (2), `zod` (3), `lucide-react` (0.x), `react-day-picker` (9), `react-markdown` (9) y `typescript` (5).
Source: S6
Kind: preserve

### STACK-R4
El build de producción (`pnpm build`, que incluye la revisión de tipos de Next) DEBE terminar con código de salida 0.
Source: S3
Kind: non-behavioral

### STACK-R5
Cuando se abren las 78 páginas de `src/app` en tema claro y en tema oscuro a 1280 px de ancho, el sistema DEBE mostrarlas con los mismos estilos calculados que `origin/develop` antes de este cambio, salvo cada diferencia que el dueño apruebe en el informe de verificación.
Source: S8
Kind: non-behavioral

### STACK-R6
Cuando el navegador no entiende `color-mix()`, el sistema DEBE agregar la clase `resumen-tv` al elemento `<html>` mientras la página Soporte › Resumen está abierta.
Source: S5

### STACK-R7
La hoja de estilos de la tele DEBE usar solo colores en hex y no contener `@layer`, `@property`, `oklch(`, `color-mix(`, `:where(` ni `:is(`.
Source: S5

### STACK-R8
La hoja de estilos de la tele DEBE definir, bajo `.resumen-tv`, cada clase escrita en los archivos que importa la página Soporte › Resumen y en los que importa el layout del panel que la envuelve.
Source: S5

### STACK-R9
El sistema DEBE cargar la hoja de estilos de la tele solo desde la página Soporte › Resumen.
Source: S5

### STACK-R10
Cuando el dueño abre la vista previa del Resumen en la tele LG, el sistema DEBE mostrarlo con los mismos colores y la misma distribución que la captura en modo tele.
Source: S5
Kind: non-behavioral

### STACK-R11
Cuando se abre `/tickets/{ticketId}`, el sistema DEBE redirigir a `/tickets?ticket={ticketId}&panel=open`, leyendo `ticketId` de los parámetros de ruta que Next 16 entrega como promesa.
Source: S3

### STACK-R12
Cuando `cn()` recibe dos clases de Tailwind 4 para la misma propiedad, el sistema DEBE conservar solo la última.
Source: S3
Kind: non-behavioral

### STACK-R13
El sistema DEBE importar `tw-animate-css` en `src/app/globals.css`, que es lo que genera las animaciones `animate-in`, `fade-in-*`, `zoom-in-*` y `slide-in-from-*` de diálogos y menús.
Source: S3

### STACK-R14
El sistema DEBE conservar los valores de las variables de color y de `--radius` que `src/app/globals.css` define en `:root` y en `.dark`.
Source: S8
Kind: preserve

### STACK-R15
El sistema DEBE devolver desde `headers()` de `next.config.mjs` los mismos headers de seguridad, con los mismos valores, que antes de este cambio.
Source: proposed
Kind: preserve

## MODIFIED

## REMOVED
