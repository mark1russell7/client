/** The table of the slow partition bench on a fake clock, for each form of the places: `node --import tsx bench/slow-clock-report.ts`. */

import { createPrinter } from "@mark1russell7/text/print";
import { PASS_ARMS, type PassArm } from "../test/pass-arms.js";
import { SLOW_CASES, parseSlowCase } from "./slow-cases.js";
import { SLOW_KINDS, slowClock } from "./slow-clock.js";

const out = createPrinter({ out: process.stdout });
out.line("| Views | Slow | Form | p50 | p95 | p99 | Worst | Slow end |");
out.line("| --- | --- | --- | --- | --- | --- | --- | --- |");
for (const kind of SLOW_KINDS) {
  for (const slow of SLOW_CASES.map(parseSlowCase)) {
    for (const arm of Object.keys(PASS_ARMS) as PassArm[]) {
      const { p50, p95, p99, worst, slowEnd } = await slowClock({ arm, kind, slow });
      out.line(`| ${[kind, slow, arm, ...[p50, p95, p99, worst, slowEnd].map((ms) => Math.round(ms))].join(" | ")} |`);
    }
  }
}
