const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const loader = require("./load-typescript.cjs");

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const major = (name) => {
  const spec = pkg.dependencies[name] ?? pkg.devDependencies[name];
  return Number(/(\d+)/.exec(spec)[1]);
};

test("[STACK-R3] package.json keeps the current majors of the packages left out of the upgrade", () => {
  assert.deepEqual(
    {
      recharts: major("recharts"),
      zod: major("zod"),
      "lucide-react": major("lucide-react"),
      "react-day-picker": major("react-day-picker"),
      "react-markdown": major("react-markdown"),
      typescript: major("typescript"),
    },
    { recharts: 2, zod: 3, "lucide-react": 0, "react-day-picker": 9, "react-markdown": 9, typescript: 5 },
  );
});

test("[STACK-R11] /tickets/{ticketId} redirects to the open panel, reading params as a promise", async () => {
  let target;
  const load = loader({
    "next/navigation": {
      redirect: (url) => {
        target = url;
        throw new Error("NEXT_REDIRECT");
      },
    },
  });
  const page = load("src/app/(dashboard)/tickets/[ticketId]/page.tsx").default;
  await assert.rejects(async () => page({ params: Promise.resolve({ ticketId: "tk_123" }) }), /NEXT_REDIRECT/);
  assert.equal(target, "/tickets?ticket=tk_123&panel=open");
});

test("[STACK-R15] next.config.mjs headers() returns the same security headers as before the upgrade", async () => {
  const saved = { api: process.env.NEXT_PUBLIC_API_URL, env: process.env.NODE_ENV };
  process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
  process.env.NODE_ENV = "production";
  try {
    const url = pathToFileURL(path.resolve("next.config.mjs")).href + "?r15";
    const config = (await import(url)).default;
    assert.deepEqual(await config.headers(), [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
              "img-src 'self' data: blob: https://lh3.googleusercontent.com https://avatars.githubusercontent.com https://onnix.com.py; " +
              "font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://api.example.test wss://api.example.test; " +
              "frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
        ],
      },
    ]);
  } finally {
    if (saved.api === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = saved.api;
    process.env.NODE_ENV = saved.env;
  }
});

const EXACT = /^\d+\.\d+\.\d+$/;
const spec = (name) => pkg.dependencies[name] ?? pkg.devDependencies[name];

test("[STACK-R1] package.json pins the upgraded stack to exact versions", () => {
  const majors = {
    next: 16,
    react: 19,
    "react-dom": 19,
    "@types/react": 19,
    "@types/react-dom": 19,
    tailwindcss: 4,
    "@tailwindcss/postcss": 4,
    "tailwind-merge": 3,
    "tw-animate-css": undefined,
  };
  for (const [name, wanted] of Object.entries(majors)) {
    assert.match(spec(name) ?? "missing", EXACT, `${name} is not an exact version`);
    if (wanted !== undefined) assert.equal(Number(spec(name).split(".")[0]), wanted, name);
  }
  assert.equal(spec("eslint-config-next"), spec("next"));
});

test("[STACK-R12] cn() keeps only the last of two Tailwind 4 classes for the same property", () => {
  const { cn } = loader()("src/lib/utils.ts");
  assert.equal(cn("h-(--sidebar-width)", "h-4"), "h-4");
  assert.equal(cn("inset-shadow-sm", "inset-shadow-md"), "inset-shadow-md");
});

test("cn() merges classes the same way it did with tailwind-merge 2", () => {
  const { cn } = loader()("src/lib/utils.ts");
  assert.equal(cn("px-2 py-1", "px-4"), "py-1 px-4");
  assert.equal(cn("a", false, undefined, null, "", "b"), "a b");
  assert.equal(cn("text-muted-foreground", "text-xs"), "text-muted-foreground text-xs");
  assert.equal(cn("bg-card", { "bg-muted": true, hidden: false }), "bg-muted");
});

test("[STACK-R13] globals.css imports tw-animate-css", () => {
  const css = fs.readFileSync("src/app/globals.css", "utf8");
  assert.ok(/@import\s+["']tw-animate-css["']\s*;/.test(css), "globals.css has no @import 'tw-animate-css'");
});

// Values of :root and .dark in globals.css before the upgrade. Fonts are left out: STACK-R14 covers colors and --radius.
function themeVars(selector) {
  const css = fs.readFileSync("src/app/globals.css", "utf8");
  const open = new RegExp("(^|[\\s}])" + selector.replace(".", "\\.") + "\\s*\\{").exec(css);
  assert.ok(open, `${selector} block not found`);
  const start = open.index + open[0].length;
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]).filter(([name]) => !name.startsWith("--font-")),
  );
}

test("[STACK-R14] globals.css keeps the color and --radius values of :root and .dark", () => {
  assert.deepEqual(themeVars(":root"), {
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.145 0 0)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.145 0 0)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.145 0 0)",
      "--primary": "oklch(0.205 0 0)",
      "--primary-foreground": "oklch(0.985 0 0)",
      "--secondary": "oklch(0.97 0 0)",
      "--secondary-foreground": "oklch(0.205 0 0)",
      "--muted": "oklch(0.97 0 0)",
      "--muted-foreground": "oklch(0.556 0 0)",
      "--accent": "oklch(0.97 0 0)",
      "--accent-foreground": "oklch(0.205 0 0)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--destructive-foreground": "oklch(0.985 0 0)",
      "--success": "oklch(0.648 0.15 160)",
      "--success-foreground": "oklch(0.985 0 0)",
      "--warning": "oklch(0.75 0.183 55)",
      "--warning-foreground": "oklch(0.205 0 0)",
      "--info": "oklch(0.588 0.158 241)",
      "--info-foreground": "oklch(0.985 0 0)",
      "--border": "oklch(0.922 0 0)",
      "--input": "oklch(0.922 0 0)",
      "--ring": "oklch(0.708 0 0)",
      "--chart-1": "oklch(0.646 0.222 41.116)",
      "--chart-2": "oklch(0.6 0.118 184.704)",
      "--chart-3": "oklch(0.398 0.07 227.392)",
      "--chart-4": "oklch(0.828 0.189 84.429)",
      "--chart-5": "oklch(0.769 0.188 70.08)",
      "--radius": "0.625rem",
      "--sidebar-background": "oklch(0.985 0 0)",
      "--sidebar-foreground": "oklch(0.145 0 0)",
      "--sidebar-primary": "oklch(0.205 0 0)",
      "--sidebar-primary-foreground": "oklch(0.985 0 0)",
      "--sidebar-accent": "oklch(0.97 0 0)",
      "--sidebar-accent-foreground": "oklch(0.205 0 0)",
      "--sidebar-border": "oklch(0.922 0 0)",
      "--sidebar-ring": "oklch(0.708 0 0)",
      "--phase-pendiente": "oklch(0.556 0 0)",
      "--phase-desarrollo": "oklch(0.588 0.158 241)",
      "--phase-testing": "oklch(0.75 0.183 55)",
      "--phase-produccion": "oklch(0.648 0.15 160)",
      "--phase-descubrimiento": "oklch(0.627 0.265 303.9)",
      "--phase-planificacion": "oklch(0.646 0.222 41.116)",
      "--phase-en-aprobacion": "oklch(0.769 0.188 70.08)",
    });
  assert.deepEqual(themeVars(".dark"), {
      "--background": "oklch(0.145 0 0)",
      "--foreground": "oklch(0.985 0 0)",
      "--card": "oklch(0.205 0 0)",
      "--card-foreground": "oklch(0.985 0 0)",
      "--popover": "oklch(0.205 0 0)",
      "--popover-foreground": "oklch(0.985 0 0)",
      "--primary": "oklch(0.922 0 0)",
      "--primary-foreground": "oklch(0.205 0 0)",
      "--secondary": "oklch(0.269 0 0)",
      "--secondary-foreground": "oklch(0.985 0 0)",
      "--muted": "oklch(0.269 0 0)",
      "--muted-foreground": "oklch(0.708 0 0)",
      "--accent": "oklch(0.269 0 0)",
      "--accent-foreground": "oklch(0.985 0 0)",
      "--destructive": "oklch(0.704 0.191 22.216)",
      "--destructive-foreground": "oklch(0.985 0 0)",
      "--success": "oklch(0.696 0.17 162.48)",
      "--success-foreground": "oklch(0.985 0 0)",
      "--warning": "oklch(0.769 0.188 70.08)",
      "--warning-foreground": "oklch(0.205 0 0)",
      "--info": "oklch(0.488 0.243 264.376)",
      "--info-foreground": "oklch(0.985 0 0)",
      "--border": "oklch(1 0 0 / 10%)",
      "--input": "oklch(1 0 0 / 15%)",
      "--ring": "oklch(0.556 0 0)",
      "--chart-1": "oklch(0.488 0.243 264.376)",
      "--chart-2": "oklch(0.696 0.17 162.48)",
      "--chart-3": "oklch(0.769 0.188 70.08)",
      "--chart-4": "oklch(0.627 0.265 303.9)",
      "--chart-5": "oklch(0.645 0.246 16.439)",
      "--sidebar-background": "oklch(0.205 0 0)",
      "--sidebar-foreground": "oklch(0.985 0 0)",
      "--sidebar-primary": "oklch(0.488 0.243 264.376)",
      "--sidebar-primary-foreground": "oklch(0.985 0 0)",
      "--sidebar-accent": "oklch(0.269 0 0)",
      "--sidebar-accent-foreground": "oklch(0.985 0 0)",
      "--sidebar-border": "oklch(1 0 0 / 10%)",
      "--sidebar-ring": "oklch(0.556 0 0)",
      "--phase-pendiente": "oklch(0.708 0 0)",
      "--phase-desarrollo": "oklch(0.488 0.243 264.376)",
      "--phase-testing": "oklch(0.828 0.189 84.429)",
      "--phase-produccion": "oklch(0.696 0.17 162.48)",
      "--phase-descubrimiento": "oklch(0.627 0.265 303.9)",
      "--phase-planificacion": "oklch(0.645 0.246 16.439)",
      "--phase-en-aprobacion": "oklch(0.769 0.188 70.08)",
    });
});
