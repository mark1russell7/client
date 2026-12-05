import { it } from "vitest";
import fc from "fast-check";
import { makeHarness } from "../test/harness.js";
import { programArbitrary, repairNames } from "../test/programs.js";
import { checkProgram } from "./program.js";

it("prof", async () => {
  const harness = makeHarness();
  const programs = fc.sample(programArbitrary({ depth: 5, sequentialParallel: true, store: true, failures: false }), { numRuns: 500, seed: 42 });
  const facts = harness.facts();
  let t = performance.now();
  for (const p of programs) checkProgram(p, { facts });
  const check = performance.now() - t;
  const repaired = programs.map((p) => repairNames(p, facts));
  t = performance.now();
  for (const p of repaired) await harness.interpret(p);
  const interp = performance.now() - t;
  t = performance.now();
  for (const p of repaired) { const c = await harness.compile(p); await harness.runCompiled(c.run); }
  const comp = performance.now() - t;
  process.stdout.write(JSON.stringify({ check, interp, comp }) + "\n");
}, 60000);
