// Mutation testing for the SDD spec actualizacion-stack (`node scripts/mutation.mjs`).
// docs/specs/sdd.config.json runs it from `sdd evidence` and from the CI sdd-check, and reads the report.
// It mutates the code the spec's behavioral tests execute; the rows that check package.json, CSS or
// imports have nothing Stryker can mutate.
// Two runs: the Resumen imports tv-compat.ts, and Stryker's instrumentation adds code to it that the TV
// stylesheet generator then scans as classes. So the mutants of tv-compat.ts run without the generator tests.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { Stryker } from '@stryker-mutator/core';

const REPORT = 'reports/mutation/mutation.json';
const RUNS = [
  { mutate: ['scripts/build-tv-css.mjs'], command: 'node --test tests/resumen-tv.test.cjs' },
  {
    // `?` stands for the ( ) [ ] of the route folders, which are glob syntax.
    mutate: ['src/lib/tv-compat.ts', 'src/app/?dashboard?/tickets/?ticketId?/page.tsx'],
    command: 'node --test --test-name-pattern=STACK-R6 --test-name-pattern=STACK-R11 tests/resumen-tv.test.cjs tests/actualizacion-stack.test.cjs',
  },
];

// A failed run must leave no report behind, or the evidence would score the previous run.
rmSync(REPORT, { force: true });
const files = {};
for (const { mutate, command } of RUNS) {
  const results = await new Stryker({
    testRunner: 'command',
    commandRunner: { command },
    coverageAnalysis: 'off',
    // Parallel runs of the Tailwind builds are slow; with the default 5 s, mutants that only ran slowly
    // were counted as timeouts (detected) instead of killed or survived.
    timeoutMS: 60000,
    mutate,
    ignorePatterns: ['.next', 'coverage', 'reports', '.stryker-tmp'],
    reporters: ['clear-text', 'progress'],
  }).runMutationTest();
  for (const { fileName, id, mutatorName, replacement, location, status } of results) {
    const file = relative(process.cwd(), fileName).split('\\').join('/');
    (files[file] ??= { mutants: [] }).mutants.push({ id, mutatorName, replacement, location, status });
  }
}
mkdirSync(dirname(REPORT), { recursive: true });
writeFileSync(REPORT, `${JSON.stringify({ files }, null, 2)}\n`);
console.log(`Mutation report: ${REPORT}`);
