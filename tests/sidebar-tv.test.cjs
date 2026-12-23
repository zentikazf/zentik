// The LG TV (Chromium < 84) ignores `gap` in flex rows. The sidebar is on every dashboard page, the TV's Resumen
// included, so it marks itself with `.no-flex-gap` there and globals.css spaces its rows with margins.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const loader = require("./load-typescript.cjs");

/** A document whose flex probe measures `height`: 1 where `row-gap` works, 0 where it is ignored. */
function fakeDocument(height) {
  const attached = new Set();
  const element = () => ({ style: {}, children: [], appendChild(child) { this.children.push(child); }, scrollHeight: height });
  return {
    attached,
    createElement: element,
    body: { appendChild: (el) => attached.add(el), removeChild: (el) => attached.delete(el) },
  };
}

test("[BOARDUI-S2] the sidebar spaces its rows with margins where flex gap is missing", () => {
  const { flexGapUnsupported } = loader()("src/lib/tv-compat.ts");
  const previous = global.document;
  try {
    const tv = fakeDocument(0);
    global.document = tv;
    assert.equal(flexGapUnsupported(), true, "a browser without flex gap must be detected");
    assert.equal(tv.attached.size, 0, "the probe must be removed from the page");

    global.document = fakeDocument(1);
    assert.equal(flexGapUnsupported(), false, "a browser with flex gap must not be marked");
  } finally {
    global.document = previous;
  }

  const sidebar = fs.readFileSync("src/components/layout/sidebar.tsx", "utf8");
  assert.ok(/useEffect\(\(\) => setNoFlexGap\(flexGapUnsupported\(\)\), \[\]\)/.test(sidebar), "the sidebar does not detect flex gap on mount");
  assert.equal(sidebar.match(/noFlexGap && 'no-flex-gap'/g)?.length, 2, "the desktop panel and the mobile drawer must both get .no-flex-gap");
});

test("[BOARDUI-S2] the collapsed rail keeps the live counters visible, capped at 9+", () => {
  const sidebar = fs.readFileSync("src/components/layout/sidebar.tsx", "utf8");
  assert.ok(/collapsed && rail \?/.test(sidebar), "the rail needs its own counter over the icon");
  assert.equal(sidebar.match(/rail=\{railCount\(/g)?.length, 2, "nav rows and notifications must both pass their rail counter");
  assert.ok(/const railCount = \(n: number\) => \(n > 9 \? '9\+' : n > 0 \? String\(n\) : undefined\)/.test(sidebar), "the rail counter is capped at 9+");
});
