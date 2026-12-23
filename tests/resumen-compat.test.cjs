// La tele LG (webOS 5/6 = Chromium 68/79) no entiende oklch(): el Resumen de Soporte repite los colores del
// tema en hex en su hoja propia (src/styles/resumen-tv.css, bloques `html.resumen-tv` y `html.resumen-tv.dark`).
// Este test compara las dos copias: si cambiás un color del tema, corré `pnpm tv-css`.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const css = readFileSync(join(__dirname, "../src/app/globals.css"), "utf8");
const sheet = readFileSync(join(__dirname, "../src/styles/resumen-tv.css"), "utf8");

/** oklch(L C H [/ A%]) como lo pinta un navegador sRGB (recorta lo que queda fuera de gama): hex, con el alfa al final si tiene. */
function oklchToCss(value) {
  const m = value.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)%\s*)?\)$/);
  if (!m) throw new Error(`no es oklch: ${value}`);
  const [L, C, H] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180];
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ];
  const hex = (n) => Math.round(n).toString(16).padStart(2, "0");
  const rgb = linear.map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055;
    return Math.min(1, Math.max(0, v)) * 255;
  });
  return `#${rgb.map(hex).join("")}${m[4] === undefined ? "" : hex((Number(m[4]) / 100) * 255)}`;
}

const varsOf = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const block = (text, re, name) => {
  const m = text.match(re);
  assert.ok(m, `falta el bloque ${name}`);
  return varsOf(m[1]);
};

const oklchVars = (vars) => Object.entries(vars).filter(([, v]) => v.startsWith("oklch("));

test("el convertidor da los grises conocidos del tema (shadcn neutral)", () => {
  assert.equal(oklchToCss("oklch(0.922 0 0)"), "#e5e5e5");
  assert.equal(oklchToCss("oklch(0.145 0 0)"), "#0a0a0a");
  assert.equal(oklchToCss("oklch(1 0 0 / 10%)"), "#ffffff1a");
});

for (const [theme, themeRe, compatRe] of [
  ["claro", /:root\s*\{([^}]*)\}/, /html\.resumen-tv\s*\{([^}]*)\}/],
  ["oscuro", /\n\s*\.dark\s*\{([^}]*)\}/, /html\.resumen-tv\.dark\s*\{([^}]*)\}/],
]) {
  test(`el Resumen tiene en hex cada color oklch del tema ${theme}`, () => {
    const themeVars = oklchVars(block(css, themeRe, `del tema ${theme} en globals.css`));
    const compat = block(sheet, compatRe, `de la tele del tema ${theme} en resumen-tv.css`);
    assert.ok(themeVars.length > 30, `pocas variables leídas del tema ${theme}: ${themeVars.length}`);
    for (const [name, value] of themeVars) {
      assert.equal(compat[name], oklchToCss(value), `--${name}: ${value}`);
    }
    assert.ok(!Object.values(compat).some((v) => v.includes("oklch")), "la copia no puede usar oklch");
  });
}
