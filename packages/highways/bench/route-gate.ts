/**
 * The command of the speed gate of `highways.route`: `[--times <count>]`. It reads the clock, prints the ratio of each board,
 * and fails for a `block` and for a `no read`. With `--times 2`, each call routes two times, and the gate must fail.
 *
 * Each outcome, also a pass, writes the gate record into the folder `GATE_RECORD_DIR`.
 */

import { parseArgs } from "node:util";
import { gateLine, gateRecord, gateRunPlace, limitRecordCases, writeGateLine, writeGateRecord } from "@mark1russell7/rigor-bench";
import { routeCases } from "./route-cases.js";
import { routeGate } from "./route-speed.js";

const { values } = parseArgs({ options: { times: { type: "string", default: "1" } } });
const times = Number(values.times);
if (!Number.isInteger(times) || times < 1) throw new RangeError(`--times needs a whole number from 1, not ${values.times}`);

const { gate, verdict } = await routeGate(routeCases(times));
const cases = limitRecordCases(verdict);
for (const item of cases) console.log(JSON.stringify(item));
console.log(`highways.route speed gate: ${gate.outcome}: ${gate.reason}`);
const title = "The speed gate of highways.route";
writeGateRecord(gateRecord({ gate: "route-speed", title, enforced: true, at: new Date(), ...gateRunPlace(process.env), cases }));
if (gate.outcome !== "pass") {
  const outcome = gate.outcome === "block" ? "beyond" : "no read";
  writeGateLine(gateLine(verdict.cases.map((item) => ({ case: item.case, outcome })), { title, enforced: true, reason: gate.reason }));
  process.exitCode = 1;
}
