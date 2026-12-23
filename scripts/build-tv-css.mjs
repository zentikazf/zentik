// Generates src/styles/resumen-tv.css, the stylesheet of Soporte › Resumen on the LG TV (webOS 5/6, Chromium 68/79).
// That browser skips every Tailwind 4 rule, so this sheet restyles the page with plain CSS, under `.resumen-tv`
// (src/lib/tv-compat.ts puts that class on <html> only there).
//
// How: Tailwind 3.4 (`tailwindcss-v3`) runs over the files that the Resumen page and the dashboard layout import,
// once with the light theme and once with the dark theme, both in hex. Light rules go under `.resumen-tv`; the
// properties whose value changes in dark go again under `.resumen-tv.dark`, one class stronger. Class names that
// only Tailwind 4 knows (`outline-hidden`, `z-100`, `h-13`...) are generated under their Tailwind 3 name and renamed back.
//
// BoardUI (src/styles/boardui.css) is read from that file: its color tokens (light and dark), type styles, radii,
// shadows, `@utility` blocks and `.bui-*` rules all reach Tailwind 3, so a component that uses them needs nothing here.
//
// Run `pnpm tv-css` after changing the Resumen, a component it imports or the theme in globals.css or boardui.css.
// tests/resumen-tv.test.cjs fails while the committed sheet is out of date.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import postcss from 'postcss';

const require = createRequire(import.meta.url);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The root layout too: its <body> classes, toaster and version banner also show on the TV.
const ENTRIES = [
  'src/app/(dashboard)/tickets/resumen/page.tsx',
  'src/app/(dashboard)/tickets/resumen-tv/page.tsx',
  'src/app/(dashboard)/layout.tsx',
  'src/app/layout.tsx',
];
const OUT = 'src/styles/resumen-tv.css';

/** Files that the Resumen page and the layouts around it import, directly or not (only `src`, not packages). */
export function resumenSources(root = ROOT) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(join(root, file), 'utf8');
    for (const [, spec] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      const target = resolveImport(root, file, spec);
      if (target) visit(target);
    }
  };
  ENTRIES.forEach(visit);
  return [...seen].sort();
}

function resolveImport(root, from, spec) {
  let base;
  if (spec.startsWith('@/')) base = 'src/' + spec.slice(2);
  else if (spec.startsWith('.')) base = join(dirname(from), spec).split('\\').join('/');
  else return null;
  for (const ext of ['', '.tsx', '.ts', '/index.tsx', '/index.ts']) {
    const file = base + ext;
    if (/\.tsx?$/.test(file) && existsSync(join(root, file))) return file;
  }
  return null;
}

// ---- theme: the values of :root and .dark in globals.css, oklch converted to hex as an sRGB screen shows it

function themeVars(css, selector) {
  const open = new RegExp('(^|[\\s}])' + selector.replace('.', '\\.') + '\\s*\\{').exec(css);
  if (!open) throw new Error(`globals.css has no ${selector} block`);
  const start = open.index + open[0].length;
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], toHex(m[2].trim())]));
}

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');

const OKLCH = /oklch\(\s*([\d.]+)(%?)\s+([\d.]+|none)\s+([\d.]+|none)\s*(?:\/\s*([\d.]+)(%?)\s*)?\)/g;
/** Every `oklch()` in a value → hex. Tailwind's theme writes the lightness as `%` and a missing hue as `none`. */
function toHex(value) {
  return value.replace(OKLCH, (_, l, percent, chroma, hue, alpha, alphaPercent) => {
    const [L, C] = [Number(l) / (percent ? 100 : 1), chroma === 'none' ? 0 : Number(chroma)];
    const H = ((hue === 'none' ? 0 : Number(hue)) * Math.PI) / 180;
    const a = alpha === undefined ? 1 : Number(alpha) / (alphaPercent ? 100 : 1);
    return oklabToHex([L, C * Math.cos(H), C * Math.sin(H)], a);
  });
}

/** oklab → #rrggbb[aa], clipped to sRGB as a screen shows it. */
function oklabToHex([L, a, b], alpha) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ].map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055;
    return Math.min(1, Math.max(0, v)) * 255;
  });
  return '#' + rgb.map(hex2).join('') + (alpha >= 1 ? '' : hex2(alpha * 255));
}

const srgbToHex = (rgb, alpha) => '#' + rgb.map(hex2).join('') + (alpha >= 1 ? '' : hex2(alpha * 255));

/** #rgb, #rgba, #rrggbb or #rrggbbaa → [[r, g, b] 0-255, alpha]. */
function hexToSrgb(hex) {
  let h = hex.slice(1);
  if (h.length <= 4) h = [...h].map((c) => c + c).join('');
  return [[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
}

/** A hex color → [oklab, alpha]. */
function hexToOklab(hex) {
  const [rgb, alpha] = hexToSrgb(hex);
  const [r, g, b] = rgb.map((x) => {
    const c = x / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lab = [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
  return [lab, alpha];
}

/**
 * `color-mix(in oklab|srgb, A p%, B [q%])` with theme variables, hex or `transparent` → hex, computed with the
 * values of one mode as CSS Color 5 does it (premultiplied alpha). The TV has no color-mix(); the Resumen
 * writes it in arbitrary classes such as `bg-[color-mix(in_oklab,var(--destructive)_12%,transparent)]` and
 * BoardUI in its tokens.
 */
function resolveColorMix(value, vars) {
  let out = value;
  for (let start = out.indexOf('color-mix('); start >= 0; start = out.indexOf('color-mix(', start + 1)) {
    let depth = 0;
    let end = start + 'color-mix('.length;
    const parts = [''];
    for (; end < out.length; end++) {
      const ch = out[end];
      if (ch === '(') depth++;
      if (ch === ')' && depth-- === 0) break;
      if (ch === ',' && depth === 0) parts.push('');
      else parts[parts.length - 1] += ch;
    }
    const space = parts[0].trim();
    if (parts.length !== 3 || (space !== 'in oklab' && space !== 'in srgb')) continue;
    const stops = parts.slice(1).map((p) => {
      const m = /^\s*(.+?)\s*(?:\s([\d.]+)%)?\s*$/.exec(p);
      const color = m[1].replace(/^var\((--[\w-]+)\)$/, (_, name) => vars[name] ?? name);
      return { color, pct: m[2] === undefined ? undefined : Number(m[2]) / 100 };
    });
    if (stops.some((s) => s.color !== 'transparent' && !/^#[0-9a-f]{3,8}$/i.test(s.color))) continue;
    const [p1, p2] = [stops[0].pct ?? 1 - (stops[1].pct ?? 0.5), stops[1].pct ?? 1 - (stops[0].pct ?? 0.5)];
    const parse = space === 'in srgb' ? hexToSrgb : hexToOklab;
    const [[c1, a1], [c2, a2]] = stops.map((s) => (s.color === 'transparent' ? [[0, 0, 0], 0] : parse(s.color)));
    const alpha = a1 * p1 + a2 * p2;
    const mixed = alpha === 0 ? [0, 0, 0] : [0, 1, 2].map((i) => (c1[i] * a1 * p1 + c2[i] * a2 * p2) / alpha);
    const hex = space === 'in srgb' ? srgbToHex(mixed, alpha) : oklabToHex(mixed, alpha);
    out = out.slice(0, start) + hex + out.slice(end + 1);
  }
  return out;
}

// rgb(r g b / a) and rgba(r, g, b, a) with literal numbers → #rrggbb or #rrggbbaa.
const RGB = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[/,]\s*([\d.]+)(%?)\s*)?\)/g;
function rgbToHex(value) {
  return value.replace(RGB, (_, r, g, b, alpha, pct) => {
    const a = alpha === undefined ? 1 : Number(alpha) / (pct ? 100 : 1);
    return '#' + [r, g, b].map((x) => hex2(Number(x))).join('') + (a >= 1 ? '' : hex2(a * 255));
  });
}

// ---- BoardUI and Tailwind 4 theme values

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const declsOf = (node) => Object.fromEntries(node.nodes.filter((d) => d.type === 'decl').map((d) => [d.prop, d.value]));
const themeBlocks = (css, params) => {
  const out = {};
  postcss.parse(css).walkAtRules('theme', (at) => {
    if (params.test(at.params)) Object.assign(out, declsOf(at));
  });
  return out;
};

/** boardui.css split by what Tailwind 3 has to do with each part. */
function readBoardui() {
  const out = { theme: {}, light: {}, dark: {}, utilities: [], components: [], keyframes: [] };
  for (const node of postcss.parse(read('src/styles/boardui.css')).nodes) {
    if (node.type === 'comment') continue;
    if (node.type === 'atrule' && node.name === 'theme') {
      // `@theme inline` only re-exports the :root tokens as utilities.
      if (!node.params) Object.assign(out.theme, declsOf(node));
    } else if (node.type === 'rule' && node.selector === ':root') Object.assign(out.light, declsOf(node));
    else if (node.type === 'rule' && node.selector === '.dark') Object.assign(out.dark, declsOf(node));
    // The accent picker of BoardUI's templates; Zentik has none.
    else if (node.type === 'rule' && node.selector.startsWith('.dark[')) continue;
    else if (node.type === 'atrule' && node.name === 'utility') {
      // The `shadow-*` utilities only swap the value in dark, which the per-mode theme already does.
      if (!node.params.startsWith('shadow-')) out.utilities.push(node);
    } else if (node.type === 'atrule' && node.name === 'keyframes') out.keyframes.push(node);
    else out.components.push(node);
  }
  return out;
}

/**
 * The theme variables of each mode, in hex and without `var()` or `color-mix()` where they can be computed:
 * Tailwind 4's defaults, then BoardUI, then what globals.css overrides, as the app's build layers them.
 */
function themeModes(board = readBoardui()) {
  const globals = read('src/app/globals.css');
  const defaults = themeBlocks(createTailwindTheme(), /^default/);
  const literal = Object.fromEntries(Object.entries(themeBlocks(globals, /inline/)).filter(([, v]) => v.startsWith('#')));
  const rootVars = themeVars(globals, ':root');
  const darkOverrides = themeVars(globals, '.dark');
  const light = { ...defaults, ...board.theme, ...board.light, ...literal, ...rootVars };
  const resolveAll = (raw) => {
    const done = {};
    const resolveVar = (name, seen) => {
      if (name in done) return done[name];
      if (seen.has(name) || raw[name] === undefined) return null;
      seen.add(name);
      const value = raw[name].replace(/var\((--[\w-]+)\)/g, (all, inner) => resolveVar(inner, seen) ?? all);
      return (done[name] = rgbToHex(resolveColorMix(toHex(value), done)));
    };
    for (const name of Object.keys(raw)) resolveVar(name, new Set());
    return done;
  };
  return {
    light: resolveAll(light),
    dark: resolveAll({ ...light, ...board.dark, ...darkOverrides }),
    // What the sheet defines on <html>: the app's own variables, as before.
    own: { light: rootVars, dark: darkOverrides },
    semantic: Object.keys(board.light),
  };
}

const createTailwindTheme = () => readFileSync(join(dirname(require.resolve('tailwindcss/package.json')), 'theme.css'), 'utf8');

/** `--color-x-500` → `{ 'x-500': value }` for every variable of one family. */
const family = (vars, prefix, keep = () => true) =>
  Object.fromEntries(
    Object.entries(vars)
      .filter(([name, value]) => name.startsWith(prefix) && keep(value, name.slice(prefix.length)))
      .map(([name, value]) => [name.slice(prefix.length), value]),
  );

/** BoardUI's type styles (`text-body-medium`): size, line height, tracking and weight in one class. */
function typeStyles(theme) {
  return Object.fromEntries(
    Object.entries(family(theme, '--text-', (_, name) => !name.includes('--'))).map(([name, size]) => [
      name,
      [
        size,
        {
          lineHeight: theme[`--text-${name}--line-height`],
          letterSpacing: theme[`--text-${name}--letter-spacing`],
          fontWeight: theme[`--text-${name}--font-weight`],
        },
      ],
    ]),
  );
}

// ---- Tailwind 3 run: the old tailwind.config.ts with the colors of one mode in hex

function config(vars, sources) {
  const c = (name) => vars[`--${name}`];
  const pair = (name) => ({ DEFAULT: c(name), foreground: c(`${name}-foreground`) });
  return {
    darkMode: ['class'],
    content: sources.map((file) => ({ raw: readFileSync(join(ROOT, file), 'utf8'), extension: 'tsx' })),
    // Plain hex instead of rgb(... / var(--tw-bg-opacity)): the opacity utilities are not used for colors here.
    corePlugins: {
      backgroundOpacity: false,
      borderOpacity: false,
      divideOpacity: false,
      placeholderOpacity: false,
      ringOpacity: false,
      textOpacity: false,
    },
    theme: {
      container: { center: true, padding: '2rem', screens: { '2xl': '1400px' } },
      extend: {
        fontSize: typeStyles(readBoardui().theme),
        boxShadow: family(vars, '--shadow-'),
        fontFamily: {
          sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
          mono: ['var(--font-mono)', 'monospace'],
        },
        colors: {
          ...family(vars, '--color-', (value) => /^(#[0-9a-f]{3,8}|transparent|currentColor)$/i.test(value)),
          border: c('border'),
          input: c('input'),
          ring: c('ring'),
          background: c('background'),
          foreground: c('foreground'),
          primary: pair('primary'),
          secondary: pair('secondary'),
          destructive: pair('destructive'),
          muted: pair('muted'),
          accent: pair('accent'),
          popover: pair('popover'),
          card: pair('card'),
          success: pair('success'),
          warning: pair('warning'),
          info: pair('info'),
          sidebar: {
            DEFAULT: c('sidebar-background'),
            foreground: c('sidebar-foreground'),
            primary: c('sidebar-primary'),
            'primary-foreground': c('sidebar-primary-foreground'),
            accent: c('sidebar-accent'),
            'accent-foreground': c('sidebar-accent-foreground'),
            border: c('sidebar-border'),
            ring: c('sidebar-ring'),
          },
          phase: Object.fromEntries(
            ['pendiente', 'desarrollo', 'testing', 'produccion', 'descubrimiento', 'planificacion', 'en-aprobacion'].map(
              (p) => [p, c(`phase-${p}`)],
            ),
          ),
          chart: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, c(`chart-${n}`)])),
        },
        borderRadius: {
          ...family(vars, '--radius-'),
          lg: 'var(--radius)',
          md: 'calc(var(--radius) - 2px)',
          sm: 'calc(var(--radius) - 4px)',
        },
        keyframes: {
          'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
          'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
          'slide-in': { from: { opacity: '0', transform: 'translateX(-8px)' }, to: { opacity: '1', transform: 'translateX(0)' } },
          'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
          'count-up': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        },
        animation: {
          'accordion-down': 'accordion-down 0.2s ease-out',
          'accordion-up': 'accordion-up 0.2s ease-out',
          'slide-in': 'slide-in 0.3s ease-out',
          'fade-in': 'fade-in 0.4s ease-out',
          'count-up': 'count-up 0.5s ease-out',
        },
      },
    },
    plugins: [require('tailwindcss-animate')],
  };
}

// The base rules and the `glass` utility of globals.css, in Tailwind 3 syntax. Keep them in step.
const INPUT = `@tailwind base;
@tailwind components;
@tailwind utilities;
@layer base {
  * { @apply border-border; }
  body { @apply bg-background text-foreground font-sans antialiased; }
  h1, h2, h3, h4, h5, h6 { @apply tracking-tight font-semibold; }
}
@layer utilities {
  .glass { @apply bg-card/80 backdrop-blur-sm border border-border/50; }
}
`;

// BoardUI's `@utility` blocks and `.bui-*` rules, written for Tailwind 3 (which purges the unused ones) and with
// their `&` nesting flattened.
function boarduiInput() {
  const board = readBoardui();
  const utilities = board.utilities.map((u) => `.${u.params} { ${u.nodes.map((n) => `${n}${n.type === 'decl' ? ';' : ''}`).join('\n')} }`);
  const components = board.components.map(String);
  const nested = createRequire(require.resolve('tailwindcss-v3/package.json'))('postcss-nested');
  const flat = postcss([nested]).process(utilities.join('\n'), { from: undefined }).css;
  return `@layer utilities {\n${flat}\n}\n@layer components {\n${components.join('\n')}\n}\n${board.keyframes.join('\n')}`;
}

// `extra`: more class names for Tailwind 3 to generate, besides those it finds in the sources.
async function runTailwind(vars, sources, extra = []) {
  const tailwind = require('tailwindcss-v3');
  const options = config(vars, sources);
  options.content.push({ raw: extra.join(' '), extension: 'html' });
  const result = await postcss([tailwind(options)]).process(INPUT + boarduiInput(), { from: undefined });
  return dropShadowColors(postcss.parse(result.css), family(vars, '--shadow-'));
}

// `card` and `sidebar` name both a color and a shadow. Tailwind 3 writes both rules for `shadow-card` and the color
// one wins; Tailwind 4 takes only the shadow.
function dropShadowColors(root, shadows) {
  root.walkDecls('--tw-shadow', (d) => {
    const names = selectorClasses(d.parent.selector).map((c) => c.split(':').at(-1));
    if (d.value === 'var(--tw-shadow-colored)' && names.some((c) => c.startsWith('shadow-') && c.slice(7) in shadows)) {
      d.parent.remove();
    }
  });
  return root;
}

// ---- Tailwind 4 names: the same declarations under a name Tailwind 3 knows

// Spacing steps Tailwind 3 has; Tailwind 4 takes any number (`h-13`).
const TW3_STEPS = new Set('0 0.5 1 1.5 2 2.5 3 3.5 4 5 6 7 8 9 10 11 12 14 16 20 24 28 32 36 40 44 48 52 56 60 64 72 80 96'.split(' '));
const SPACED = /^(-?(?:[wh]|size|min-[wh]|max-[wh]|[pm][trblxyse]?|gap(?:-[xy])?|top|right|bottom|left|start|end|inset(?:-[xy])?|space-[xy]|translate-[xy]|basis))-(\d+(?:\.\d+)?)$/;
const DIRECTION = { t: 'to top', tr: 'to top right', r: 'to right', br: 'to bottom right', b: 'to bottom', bl: 'to bottom left', l: 'to left', tl: 'to top left' };

const TW3_UTILITY = [
  [/^outline-hidden$/, 'outline-none'],
  [/^bg-linear-to-(t|tr|r|br|b|bl|l|tl)$/, (_, side) => `bg-[linear-gradient(${DIRECTION[side].replaceAll(' ', '_')},var(--tw-gradient-stops))]`],
  [/^ease$/, 'ease-[ease]'],
  // Arbitrary values that Tailwind 3 cannot tell apart from tailwindcss-animate's: written as plain properties.
  [/^duration-\[(var\(.+\))\]$/, '[transition-duration:$1]'],
  [/^ease-\[(cubic-bezier\(.+\))\]$/, '[transition-timing-function:$1]'],
  [/^underline-offset-(3|5|6|7)$/, 'underline-offset-[$1px]'],
  [SPACED, (all, utility, n) => (TW3_STEPS.has(n) ? all : `${utility}-[${Number(n) / 4}rem]`)],
  // Tailwind 3 only has opacity steps of 5 (`bg-text-primary/8`).
  [/^(.+)\/(\d+)$/, (all, utility, n) => (Number(n) % 5 ? `${utility}/[${Number(n) / 100}]` : all)],
  [/^(backdrop-)?blur-xs$/, '$1blur-sm'],
  [/^wrap-break-word$/, 'break-words'],
  [/^z-(\d+)$/, 'z-[$1]'],
  [/^(-?[a-z][\w-]*?)-\((--[\w-]+)\)$/, '$1-[var($2)]'],
];
const TW3_VARIANT = [
  [/^data-([a-z][\w-]*)$/, 'data-[$1]'],
  [/^aria-invalid$/, 'aria-[invalid=true]'],
];

const rewrite = (part, table) => {
  const hit = table.find(([re]) => re.test(part));
  return hit ? part.replace(hit[0], hit[1]) : part;
};

/** `focus-visible:outline-hidden` → `focus-visible:outline-none`; unknown names come back unchanged. */
export function tw3Spelling(name) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < name.length; i++) {
    if ('[('.includes(name[i])) depth++;
    else if ('])'.includes(name[i])) depth--;
    else if (name[i] === ':' && depth === 0) {
      parts.push(name.slice(start, i));
      start = i + 1;
    }
  }
  let utility = name.slice(start);
  const important = utility.endsWith('!') ? '!' : '';
  if (important) utility = utility.slice(0, -1);
  return [...parts.map((v) => rewrite(v, TW3_VARIANT)), important + rewrite(utility, TW3_UTILITY)].join(':');
}

const escapeClass = (name) => name.replace(/[^\w-]/g, (ch) => `\\${ch}`);
const CLASS_TOKEN = /\.((?:\\[0-9a-fA-F]{1,6} ?|\\.|[\w-])+)/g;
const unescapeClass = (s) => s.replace(/\\([0-9a-fA-F]{1,6}) ?|\\(.)/g, (_, h, ch) => (h ? String.fromCodePoint(parseInt(h, 16)) : ch));

// Rules that Tailwind 3 wrote for a respelled name get the Tailwind 4 name the page uses. If the page also writes
// the Tailwind 3 name itself, the rule keeps it and gets a copy.
function respell(root, respelled, written) {
  root.walkRules((rule) => {
    if (inKeyframes(rule)) return;
    rule.selectors = rule.selectors.flatMap((selector) => {
      const names = selectorClasses(selector).filter((c) => respelled.has(c));
      if (!names.length) return [selector];
      const out = names.some((c) => written.has(c)) ? [selector] : [];
      for (const tw3 of names) {
        for (const tw4 of respelled.get(tw3)) {
          out.push(selector.replace(CLASS_TOKEN, (token, escaped) => (unescapeClass(escaped) === tw3 ? `.${escapeClass(tw4)}` : token)));
        }
      }
      return out;
    });
  });
}

// ---- scoping

// `:is(x)` and `:where(x)` with a single argument become `x`; the TV understands neither.
function unwrap(selector) {
  let out = selector;
  for (let guard = 0; guard < 20; guard++) {
    const m = /:(is|where)\(/.exec(out);
    if (!m) return out;
    let depth = 0;
    let end = m.index + m[0].length;
    let comma = false;
    for (; end < out.length; end++) {
      if (out[end] === '(') depth++;
      else if (out[end] === ')') {
        if (depth === 0) break;
        depth--;
      } else if (out[end] === ',' && depth === 0) comma = true;
    }
    if (comma) return null;
    out = out.slice(0, m.index) + out.slice(m.index + m[0].length, end) + out.slice(end + 1);
  }
  return null;
}

// Light rules get one class (`.resumen-tv`), dark rules two (`.resumen-tv.dark`), on top of their own selector.
function scope(selector, dark) {
  // Tailwind 3 writes `dark:x` as `.dark\:x:is(.dark *)`, that is `.dark .dark\:x`.
  const trimmed = selector.trim();
  const darkVariant = trimmed.includes(':is(.dark *)') ? `.dark ${trimmed.replaceAll(':is(.dark *)', '')}` : trimmed;
  // `rtl:x` comes as `.rtl\:x:where([dir="rtl"], [dir="rtl"] *)`.
  const RTL = ':where([dir="rtl"], [dir="rtl"] *)';
  const rtlVariant = darkVariant.includes(RTL) ? `[dir="rtl"] ${darkVariant.replaceAll(RTL, '')}` : darkVariant;
  const s = unwrap(rtlVariant);
  if (s === null || /^:host\b/.test(s)) return null;
  const root = dark ? '.resumen-tv.dark' : '.resumen-tv';
  if (/^html\b/.test(s)) return 'html' + root + s.slice(4);
  if (/^:root\b/.test(s)) return 'html' + root + s.slice(5);
  if (/^\.dark(?![\w\\-])/.test(s)) return root + s;
  return `${root} ${s}`;
}

function scopeRule(rule, dark) {
  const selectors = rule.selectors.map((s) => scope(s, dark)).filter(Boolean);
  if (!selectors.length) rule.remove();
  else rule.selectors = selectors;
}

const inKeyframes = (node) => node.parent?.type === 'atrule' && /keyframes$/.test(node.parent.name);
const context = (rule) => {
  const chain = [];
  for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) chain.unshift(`@${p.name} ${p.params}`);
  return chain.join(' ') + ' ' + rule.selector;
};

// Class names in a selector, with CSS escapes undone (`.hover\:bg-muted:hover` → `hover:bg-muted`).
function selectorClasses(selector) {
  return [...selector.matchAll(CLASS_TOKEN)].map((m) => unescapeClass(m[1]));
}

/**
 * Tailwind classes written in the Resumen sources, read as the app's build reads them: Tailwind 4's own scanner
 * finds the candidates and every one that Tailwind 4 turns into a utility counts. Tailwind 3 alone would miss the
 * names only Tailwind 4 knows (`outline-hidden`, `z-100`, `h-(--x)`...).
 */
export async function tvClasses() {
  const local = createRequire(require.resolve('@tailwindcss/postcss'));
  const { compile } = local('@tailwindcss/node');
  const { Scanner } = local('@tailwindcss/oxide');
  const candidates = new Scanner({}).scanFiles(
    resumenSources().map((file) => ({ content: readFileSync(join(ROOT, file), 'utf8'), extension: 'tsx' })),
  );
  const compiler = await compile(readFileSync(join(ROOT, 'src/app/globals.css'), 'utf8'), {
    base: join(ROOT, 'src/app'),
    onDependency() {},
  });
  const written = new Set(candidates);
  const classes = new Set();
  postcss.parse(compiler.build(candidates)).walkAtRules('layer', (layer) => {
    if (layer.params !== 'utilities') return;
    layer.walkRules((rule) => {
      if (!inKeyframes(rule)) rule.selectors.forEach((s) => selectorClasses(s).forEach((c) => written.has(c) && classes.add(c)));
    });
  });
  return [...classes].sort();
}

// Chromium < 87 has no logical properties (`ps-2`, `start-0`): the app is left to right, so they become physical ones.
const SIDE = { start: 'left', end: 'right' };
const AXIS = { inline: ['left', 'right'], block: ['top', 'bottom'] };
function physical(root) {
  root.walkDecls(/^(padding|margin|scroll-margin|scroll-padding|inset|border)-(inline|block)/, (d) => {
    const [, base, axis, side, rest = ''] = /^(.+?)-(inline|block)(?:-(start|end))?(-\w+)?$/.exec(d.prop);
    const sides = side ? [axis === 'inline' ? SIDE[side] : AXIS.block[side === 'start' ? 0 : 1]] : AXIS[axis];
    const values = side || base === 'border' ? [d.value, d.value] : postcss.list.space(d.value);
    sides.forEach((to, i) => d.cloneBefore({ prop: (base === 'inset' ? '' : `${base}-`) + to + rest, value: values[i] ?? values[0] }));
    d.remove();
  });
}

/** `extra`: class names to include besides the ones the sources write. */
export async function buildTvCss(extra = []) {
  const modes = themeModes();
  const { light: lightVars, dark: darkVars } = modes;
  const sources = resumenSources();

  // Classes only Tailwind 4 knows: Tailwind 3 generates them under its own name, then the rules take the page's name.
  const plain = new Set();
  (await runTailwind(lightVars, sources, extra)).walkRules((rule) => {
    if (!inKeyframes(rule)) rule.selectors.forEach((s) => selectorClasses(s).forEach((c) => plain.add(c)));
  });
  const respelled = new Map();
  for (const name of [...(await tvClasses()), ...extra]) {
    const tw3 = tw3Spelling(name);
    if (!plain.has(name) && tw3 !== name) respelled.set(tw3, [...(respelled.get(tw3) ?? []), name]);
  }
  const light = await runTailwind(lightVars, sources, [...extra, ...respelled.keys()]);
  const dark = await runTailwind(darkVars, sources, [...extra, ...respelled.keys()]);
  respell(light, respelled, plain);
  respell(dark, respelled, plain);

  for (const [root, vars] of [
    [light, lightVars],
    [dark, darkVars],
  ]) {
    root.walkDecls((d) => {
      // `in oklab` in a gradient needs Chrome 111; a color-mix() of a runtime variable cannot be computed here.
      d.value = resolveColorMix(toHex(d.value), vars).replace(/\s+in (oklab|oklch|srgb)(?=\s*,)/g, '');
      if (d.value.includes('color-mix(')) d.remove();
    });
  }

  // Properties whose value changes between modes; the dark copy repeats every declaration of those properties,
  // so that rules keep their Tailwind order among themselves in dark too.
  const lightValues = new Map();
  light.walkDecls((d) => {
    if (d.parent.type === 'rule' && !inKeyframes(d.parent)) lightValues.set(context(d.parent) + '|' + d.prop, d.value);
  });
  const darkProps = new Set();
  dark.walkDecls((d) => {
    if (d.parent.type === 'rule' && !inKeyframes(d.parent) && lightValues.get(context(d.parent) + '|' + d.prop) !== d.value) {
      darkProps.add(d.prop);
    }
  });
  // A shorthand repeated in dark (`border-color`) would reset the longhands of rules that stay light-only
  // (`border-t-transparent`), so its longhands (`border-top-color`) are repeated too.
  const lightProps = new Set([...lightValues.keys()].map((key) => key.slice(key.lastIndexOf('|') + 1)));
  for (const shorthand of [...darkProps].filter((prop) => !prop.startsWith('--') && prop.includes('-'))) {
    const [first, last] = [shorthand.split('-')[0], shorthand.split('-').at(-1)];
    for (const prop of lightProps) {
      if (prop !== shorthand && prop.startsWith(`${first}-`) && prop.endsWith(`-${last}`)) darkProps.add(prop);
    }
  }

  const keyframes = new Set();
  light.walkAtRules(/keyframes$/, (at) => {
    keyframes.add(at.params);
    at.params = `resumen-tv-${at.params}`;
  });
  const renameAnimations = (root) =>
    root.walkDecls(/^animation(-name)?$/, (d) => {
      d.value = d.value.replace(/[\w-]+/g, (word) => (keyframes.has(word) ? `resumen-tv-${word}` : word));
    });

  dark.walkAtRules(/keyframes$/, (at) => at.remove());
  dark.walkDecls((d) => {
    if (!darkProps.has(d.prop)) d.remove();
  });

  for (const [root, isDark] of [
    [light, false],
    [dark, true],
  ]) {
    root.walkComments((c) => c.remove());
    renameAnimations(root);
    root.walkDecls((d) => {
      d.value = rgbToHex(d.value);
    });
    // Chromium < 87 has no `inset`: spell it out.
    root.walkDecls('inset', (d) => {
      const [top, right = top, bottom = top, left = right] = postcss.list.space(d.value);
      for (const [prop, value] of Object.entries({ top, right, bottom, left })) d.cloneBefore({ prop, value });
      d.remove();
    });
    physical(root);
    root.walkRules((rule) => {
      if (!inKeyframes(rule)) scopeRule(rule, isDark);
    });
    root.walkRules((rule) => {
      if (!rule.nodes.length) rule.remove();
    });
    root.walkAtRules((at) => {
      if (at.nodes && !at.nodes.length) at.remove();
    });
  }

  const block = (selector, vars) =>
    `${selector} {\n${Object.entries(vars)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n')}\n}\n`;
  // On <html>: the app's variables, BoardUI's tokens (components also read them from `style`) and any other theme
  // variable that a rule or a source still names.
  const named = new Set(modes.semantic);
  for (const text of [light.toString(), ...sources.map(read)]) {
    for (const [, name] of text.matchAll(/var\((--[\w-]+)/g)) if (lightVars[name] !== undefined) named.add(name);
  }
  const extraVars = [...named].filter((name) => !(name in modes.own.light));
  const pick = (vars, names) => Object.fromEntries(names.map((name) => [name, vars[name]]));

  return (
    '/* Generated by scripts/build-tv-css.mjs (pnpm tv-css). Do not edit by hand. */\n' +
    block('html.resumen-tv', { ...modes.own.light, ...pick(lightVars, extraVars) }) +
    block('html.resumen-tv.dark', {
      ...modes.own.dark,
      ...pick(darkVars, extraVars.filter((name) => darkVars[name] !== lightVars[name])),
    }) +
    light.toString().trim() +
    '\n' +
    dark.toString().trim() +
    '\n'
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const sheet = await buildTvCss();
  mkdirSync(join(ROOT, dirname(OUT)), { recursive: true });
  writeFileSync(join(ROOT, OUT), sheet);
  console.log(`${OUT}: ${resumenSources().length} source files, ${(sheet.length / 1024).toFixed(0)} KB`);
}
