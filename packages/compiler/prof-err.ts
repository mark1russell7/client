import fc from "fast-check";
import { makeHarness } from "./test/harness.js";
import { programArbitrary } from "./test/programs.js";
import { checkProgram } from "./src/program.js";

const harness = makeHarness();
const programs = fc.sample(programArbitrary({ depth: 4, sequentialParallel: true, store: true, missing: true }), { numRuns: 600, seed: 7 });
const facts = harness.facts();
for (let round = 0; round < 3; round++) {
  let t = performance.now();
  for (const p of programs) await harness.interpret(p);
  const interp = performance.now() - t;
  t = performance.now();
  for (const p of programs) checkProgram(p, { facts });
  const check = performance.now() - t;
  t = performance.now();
  for (const p of programs) { const c = await harness.compile(p); await harness.runCompiled(c.run); await harness.runText(c.body); }
  const comp = performance.now() - t;
  console.log(JSON.stringify({ interp: Math.round(interp), check: Math.round(check), comp: Math.round(comp) }));
}
