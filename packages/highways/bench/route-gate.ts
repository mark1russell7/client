/**
 * The command of the speed gate of `highways.route`: `[--times <count>]`. It reads the clock, prints the ratio of each board,
 * and fails for a `block` and for a `no read`. With `--times 2`, each call routes two times, and the gate must fail.
 *
 * Each outcome, also a pass, writes the gate record into the folder `GATE_RECORD_DIR`.
 */

import { parseArgs } from "node:util";
import { gateRecord, gateRunPlace, limitRecordCases, writeGateLine, writeGateRecord } from "@mark1russell7/rigor-bench";
import { routeCases } from "./route-cases.js";
import { routeGate, routeLine, TITLE } from "./route-speed.js";

const { values } = parseArgs({ options: { times: { type: "string", default: "1" } } });
const times = Number(values.times);
if (!Number.isInteger(times) || times < 1) throw new RangeError(`--times needs a whole number from 1, not ${values.times}`);

const read = await routeGate(routeCases(times));
const { gate, verdict } = read;
const cases = limitRecordCases(verdict);
for (const item of cases) console.log(JSON.stringify(item));
console.log(`highways.route speed gate: ${gate.outcome}: ${gate.reason}`);
writeGateRecord(gateRecord({ gate: "route-speed", title: TITLE, enforced: true, at: new Date(), ...gateRunPlace(process.env), cases }));
writeGateLine(routeLine(read, true));
if (gate.outcome !== "pass") process.exitCode = 1;
