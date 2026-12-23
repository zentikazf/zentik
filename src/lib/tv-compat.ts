/**
 * La tele LG (webOS 5/6, Chromium 68/79) no entiende `color-mix()` ni las reglas de Tailwind 4. Ahí el Resumen
 * de Soporte usa su propia hoja (src/styles/resumen-tv.css, generada por `pnpm tv-css`), activa con la clase
 * `resumen-tv` en `<html>`. En un navegador moderno la clase nunca se pone y la hoja no aplica.
 */
type CssSupport = { supports(property: string, value: string): boolean };

export function needsTvStyles(css: CssSupport): boolean {
  return !css.supports('color', 'color-mix(in srgb, red, red)');
}

/** Pone `resumen-tv` en `root` si hace falta; devuelve la función que la saca (para el cleanup de un efecto). */
export function markTvStyles(root: { classList: Pick<DOMTokenList, 'add' | 'remove'> }, css: CssSupport): () => void {
  if (!needsTvStyles(css)) return () => {};
  root.classList.add('resumen-tv');
  return () => root.classList.remove('resumen-tv');
}
