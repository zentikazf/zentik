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
