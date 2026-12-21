// El logo de Onnix se servía desde https://onnix.com.py/assets/img/logo.svg; el sitio cambió y quedó en 404 (logo
// roto en el menú y en el portal). Ahora vive en la app (public/brand/): ninguna imagen depende de onnix.com.py.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, readdirSync, statSync, existsSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");
const sources = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(tsx?|css)$/.test(name) ? [path] : [];
  });

test("ninguna imagen apunta a onnix.com.py", () => {
  const offenders = sources(join(root, "src")).filter((f) => /src=["'{`]*https:\/\/onnix\.com\.py/.test(readFileSync(f, "utf8")));
  assert.deepEqual(offenders.map((f) => f.slice(root.length + 1)), []);
});

test("los logos que usa la app existen en public/brand", () => {
  const used = new Set(
    sources(join(root, "src")).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/["'](\/brand\/[\w.-]+)["']/g)].map((m) => m[1])),
  );
  assert.ok(used.size >= 2, `se esperaban el logo y el isotipo, se usan: ${[...used].join(", ")}`);
  for (const path of used) assert.ok(existsSync(join(root, "public", path)), `falta public${path}`);
});
