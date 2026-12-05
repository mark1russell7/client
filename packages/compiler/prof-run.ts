import fc from "fast-check";
import { makeHarness } from "./test/harness.js";
import { programArbitrary, repairNames } from "./test/programs.js";

const harness = makeHarness();
const programs = fc.sample(programArbitrary({ depth: 5, sequentialParallel: true, store: true, failures: false }), { numRuns: 500, seed: 42 });
const facts = harness.facts();
const repaired = programs.map((p) => repairNames(p, facts));
for (let round = 0; round < 8; round++) {
  const t = performance.now();
  for (const p of repaired) await harness.interpret(p);
  console.log("interp", performance.now() - t);
}
