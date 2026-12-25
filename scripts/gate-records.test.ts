/**
 * A speed gate writes the record of each outcome into the folder `GATE_RECORD_DIR`. With no such folder, it writes nothing,
 * and the gate stays green. Thus a job with no folder loses each record, and no reader sees it. This test holds that each
 * job of a workflow that starts a gate with a record has the shared action `gate-record` two times: `start` before the
 * gate, and `upload` after it with `if: always()`, because a gate that blocks also keeps its record. A job that needs a
 * different job has `!cancelled()`, because a failed bench is a no read, and a no read also keeps its record.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { trackedFiles, type TrackedFile } from "./lib/tracked-files.ts";

/** A call that writes a record. The function `keepRun` of the datastore calls `writeGateRecord`. */
const WRITES = /^(?!export function ).*\b(?:writeGateRecord|keepRun)\(/m;
/** A step with the action, and its mode. */
const ACTION = /uses: mark1russell7\/template\/\.github\/actions\/gate-record@[\s\S]*?mode: (start|upload)/;

/** This function gives the scripts of the benches that write a gate record, as the part of the path that a step names. */
function gatesOf(files: readonly TrackedFile[]): string[] {
  return files.filter(({ path, text }) => !path.endsWith(".test.ts") && WRITES.test(text)).map(({ path }) => path.split("/").slice(2).join("/"));
}

/** This function gives the jobs of a workflow, each with its steps as text. */
function jobsOf(workflow: string): { readonly name: string; readonly head: string; readonly steps: readonly string[] }[] {
  const jobs = workflow.slice(workflow.search(/^jobs:$/m)).split(/^ {2}(?=[\w-]+:$)/m).slice(1);
  return jobs.map((job) => ({ name: job.slice(0, job.indexOf(":")), head: job.split(/^ {4}steps:$/m)[0]!, steps: job.split(/^ {6}- /m).slice(1) }));
}

/** This function tells if a step starts one of the gates. A look with `--more` is not the last look, so it has no outcome to keep. */
function startsGate(step: string, gates: readonly string[]): boolean {
  return !step.includes(" --more ") && gates.some((file) => step.split(/\s+/).includes(file));
}

/** This function gives each job that starts a gate and does not keep its record. */
function lostRecords(gates: readonly string[], workflows: readonly TrackedFile[]): string[] {
  return workflows.flatMap(({ path, text }) =>
    jobsOf(text).flatMap(({ name, head, steps }) => {
      const gate = steps.findIndex((step) => startsGate(step, gates));
      if (gate === -1) return [];
      const last = steps.findLastIndex((step) => startsGate(step, gates));
      const start = steps.findIndex((step) => ACTION.exec(step)?.[1] === "start");
      const upload = steps.findIndex((step) => ACTION.exec(step)?.[1] === "upload");
      return [
        ...(start === -1 || start > gate ? [`${path}, job ${name}: no folder of the records before the gate`] : []),
        ...(/^ {4}needs:/m.test(head) && !/^ {4}if: .*!cancelled\(\)/m.test(head) ? [`${path}, job ${name}: a failed job before the gate gives no record`] : []),
        ...(upload < last ? [`${path}, job ${name}: no upload of the records after the gate`] : []),
        ...(upload >= last && !steps[upload]!.includes("if: always()") ? [`${path}, job ${name}: a gate that blocks loses its record`] : []),
      ];
    }),
  );
}

describe("the records of the speed gates", () => {
  const gates = gatesOf(trackedFiles("packages/*/bench/*.ts"));

  it("have a folder and an upload in each job that starts a gate", () => {
    assert.ok(gates.length >= 9, `the scan found only ${gates.join(", ")}`);
    const workflows = trackedFiles(".github/workflows/*.yml");
    assert.deepEqual(lostRecords(gates, workflows), []);
    const started = gates.filter((file) => workflows.some(({ text }) => text.includes(` ${file} `)));
    assert.ok(started.length >= 8, `the workflows start only ${started.join(", ")}`);
  });

  it("are lost with no action, with an action after the gate and with no always", () => {
    const step = (mode: string, more = ""): string => `      - uses: mark1russell7/template/.github/actions/gate-record@abc # main\n${more}        with:\n          mode: ${mode}\n`;
    const gate = "      - run: node --import tsx bench/a-gate.ts --jobs out\n";
    const read = (...steps: string[]): string[] => lostRecords(["bench/a-gate.ts"], [{ path: "a.yml", text: `name: A\njobs:\n  gate:\n    steps:\n${steps.join("")}` }]);
    const always = step("upload", "        if: always()\n");
    assert.deepEqual(read(step("start"), gate, always), []);
    assert.equal(read(gate).length, 2);
    assert.deepEqual(read(gate, step("start"), always), ["a.yml, job gate: no folder of the records before the gate"]);
    assert.deepEqual(read(step("start"), gate, step("upload")), ["a.yml, job gate: a gate that blocks loses its record"]);
    assert.deepEqual(read(gate.replace("--jobs out", "--jobs out --more cases.txt")), []);
    assert.equal(read(gate.replace(" --jobs out", "")).length, 2);
    const after = (head: string): string[] => lostRecords(["bench/a-gate.ts"], [{ path: "a.yml", text: `name: A\njobs:\n  gate:\n    needs: bench\n${head}    steps:\n${step("start")}${gate}${always}` }]);
    assert.deepEqual(after(""), ["a.yml, job gate: a failed job before the gate gives no record"]);
    assert.deepEqual(after("    if: ${{ !cancelled() }}\n"), []);
    assert.deepEqual(lostRecords(["bench/a-gate.ts"], [{ path: "b.yml", text: "name: B\njobs:\n  build:\n    steps:\n      - run: pnpm build\n" }]), []);
  });
});
