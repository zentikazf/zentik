# Capability: STACK

<!-- Written only by sdd.mjs close. Do not edit by hand. -->

## Requirements

### STACK-R1
El sistema DEBE declarar en `package.json`, como versiones exactas sin `^` ni `~`, `next` 16, `react` 19, `react-dom` 19, `@types/react` 19, `@types/react-dom` 19, `eslint-config-next` en la misma versión que `next`, `tailwindcss` 4, `@tailwindcss/postcss` 4, `tailwind-merge` 3 y `tw-animate-css`.
Source: S1
Feature: actualizacion-stack (2026-12-23)

### STACK-R2
Cada versión que fija STACK-R1 DEBE estar publicada en npm como versión estable, sin sufijo de pre-release, al menos 14 días antes del commit que la instala.
Source: S7
Feature: actualizacion-stack (2026-12-23)
Kind: non-behavioral

### STACK-R3
El sistema DEBE mantener en `package.json` las versiones mayores actuales de `recharts` (2), `zod` (3), `lucide-react` (0.x), `react-day-picker` (9), `react-markdown` (9) y `typescript` (5).
Source: S6
Feature: actualizacion-stack (2026-12-23)
Kind: preserve

### STACK-R4
El build de producción (`pnpm build`, que incluye la revisión de tipos de Next) DEBE terminar con código de salida 0.
Source: S3
Feature: actualizacion-stack (2026-12-23)
Kind: non-behavioral

### STACK-R5
Cuando se abren las 78 páginas de `src/app` en tema claro y en tema oscuro a 1280 px de ancho, el sistema DEBE mostrarlas con los mismos estilos calculados que `origin/develop` antes de este cambio, salvo cada diferencia que el dueño apruebe en el informe de verificación.
Source: S8
Feature: actualizacion-stack (2026-12-23)
Kind: non-behavioral

### STACK-R6
Cuando el navegador no entiende `color-mix()`, el sistema DEBE agregar la clase `resumen-tv` al elemento `<html>` mientras la página Soporte › Resumen está abierta.
Source: S5
Feature: actualizacion-stack (2026-12-23)

### STACK-R7
La hoja de estilos de la tele DEBE usar solo colores en hex y no contener `@layer`, `@property`, `oklch(`, `color-mix(`, `:where(` ni `:is(`.
Source: S5
Feature: actualizacion-stack (2026-12-23)

### STACK-R8
La hoja de estilos de la tele DEBE definir, bajo `.resumen-tv`, cada clase escrita en los archivos que importa la página Soporte › Resumen y en los que importa el layout del panel que la envuelve.
Source: S5
Feature: actualizacion-stack (2026-12-23)

### STACK-R9
El sistema DEBE cargar la hoja de estilos de la tele solo desde la página Soporte › Resumen.
Source: S5
Feature: actualizacion-stack (2026-12-23)

### STACK-R10
Cuando el dueño abre la vista previa del Resumen en la tele LG, el sistema DEBE mostrarlo con los mismos colores y la misma distribución que la captura en modo tele.
Source: S5
Feature: actualizacion-stack (2026-12-23)
Kind: non-behavioral

### STACK-R11
Cuando se abre `/tickets/{ticketId}`, el sistema DEBE redirigir a `/tickets?ticket={ticketId}&panel=open`, leyendo `ticketId` de los parámetros de ruta que Next 16 entrega como promesa.
Source: S3
Feature: actualizacion-stack (2026-12-23)

### STACK-R12
Cuando `cn()` recibe dos clases de Tailwind 4 para la misma propiedad, el sistema DEBE conservar solo la última.
Source: S3
Feature: actualizacion-stack (2026-12-23)
Kind: non-behavioral

### STACK-R13
El sistema DEBE importar `tw-animate-css` en `src/app/globals.css`, que es lo que genera las animaciones `animate-in`, `fade-in-*`, `zoom-in-*` y `slide-in-from-*` de diálogos y menús.
Source: S3
Feature: actualizacion-stack (2026-12-23)

### STACK-R14
El sistema DEBE conservar los valores de las variables de color y de `--radius` que `src/app/globals.css` define en `:root` y en `.dark`.
Source: S8
Feature: actualizacion-stack (2026-12-23)
Kind: preserve

### STACK-R15
El sistema DEBE devolver desde `headers()` de `next.config.mjs` los mismos headers de seguridad, con los mismos valores, que antes de este cambio.
Source: proposed
Feature: actualizacion-stack (2026-12-23)
Kind: preserve

## Removed
