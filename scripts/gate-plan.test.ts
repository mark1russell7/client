// The timed gates of a pull request (scripts/gate-plan.ts and .github/workflows/gates.yml).
// Start: node --test scripts/gate-plan.test.ts

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { actionPinsOnly, GATES, inputsOf, lockedPackages, planOf } from "./gate-plan.ts";
import { root } from "./lib/workspace.ts";

const workflow = (id: string): string => readFileSync(join(root, ".github/workflows", `${id}.yml`), "utf8");
const none = new Set<string>();

/** The ids of the gates that a change starts. */
async function started(changed: readonly string[], locked: ReadonlySet<string> = none): Promise<string[]> {
  return [...(await planOf(changed, locked))].filter(([, reason]) => reason !== undefined).map(([id]) => id);
}

describe("the gates that a change starts", () => {
  // Each gate has the file that measures and a file that it loads through its imports
  const inputs: Readonly<Record<string, readonly string[]>> = {
    "store-gate-spread": ["packages/client-mongo/bench/write-paired-arm.ts", "packages/client-mongo/bench/write-blocks.ts", ".github/actions/start-mongo/action.yml"],
    "event-fan-out": ["packages/client/bench/fan-out-arm.ts", "packages/client/src/events/bus.ts", "packages/client/src/procedures/invoke.ts"],
    harness: ["harness/procedures-subject/Dockerfile", "harness/procedures-subject/server-ws.ts", "packages/client/src/adapters/websocket/client/transport.ts", ".github/scripts/harness-verdicts.ts"],
    "workflow-speed": ["packages/workflow/bench/speed-arm.ts", "packages/workflow/src/module.ts", "packages/client/src/procedures/invoke.ts"],
    "page-speed": ["packages/pages/bench/page-arm.ts", "packages/pages/test/pages.ts", "packages/pages/src/draw.ts", "packages/client/src/procedures/invoke.ts"],
    "schema-change-speed": ["packages/datastore/bench/change-arm.ts", "packages/datastore/src/catalog/index.ts", "packages/datastore/bench/store-arm.ts", "packages/datastore/src/sqlite/index.ts"],
    "driver-speed": ["packages/datastore/bench/driver-arm.ts", "packages/datastore/bench/driver-cases.ts", "packages/datastore/src/mongo/index.ts", ".github/actions/start-mongo/action.yml"],
    "mongo-contract-repeat": ["packages/client-mongo/src/storage/document-storage.ts", "packages/client-mongo/test/contract-it.ts", "packages/client-collections/src/testing/storage-contract.ts"],
    "eventlog-gates": ["packages/eventlog/bench/gates.ts", "packages/eventlog/src/index.ts"],
    "live-query-delay": ["packages/datastore/bench/live-rig.ts", "packages/datastore/src/contract/live/session.ts", "packages/client/src/adapters/websocket/client/transport.ts"],
    "event-brokers": ["packages/eventlog/bench/backends.ts", "packages/eventlog/src/brokers/nats.ts", "packages/eventlog/src/conformance.test.ts", "packages/eventlog/test/broker-targets.ts", "packages/datastore/src/eventlog/backend-live-source.test.ts", "packages/datastore/src/eventlog/index.ts"],
    "mcp-cold-start": ["scripts/mcp-cold-start.ts", "packages/client-mcp/src/bin.ts", "packages/client-mcp/src/lean.ts", "packages/client-mcp/src/standalone.ts", "packages/client-mcp/scripts/bundle.ts", "packages/client-mcp/package.json"],
  };

  for (const { id } of GATES) {
    it(`starts ${id} for its workflow, its bench and its imports`, async () => {
      for (const file of [`.github/workflows/${id}.yml`, ...inputs[id]!]) assert.ok((await started([file])).includes(id), `${file} does not start ${id}`);
    });
  }

  it("starts no gate for a file that no gate loads", async () => {
    assert.deepEqual(await started(["README.md", ".changeset/a.md", ".github/workflows/ci.yml", "packages/weather/src/index.ts", "packages/client/src/procedures/invoke.test.ts"]), []);
  });

  it("starts only the gates that load a file", async () => {
    assert.deepEqual(await started(["packages/workflow/src/module.ts"]), ["workflow-speed"]);
    // The bench of the datastore opens a store, and the bench of the event log opens a log in a thread. The two load the client
    assert.deepEqual(await started(["packages/client/src/procedures/invoke.ts"]), ["event-fan-out", "workflow-speed", "page-speed", "schema-change-speed", "driver-speed", "eventlog-gates", "live-query-delay"]);
    // The bench of the backends and the bench of the live queries each start an HTTP server, thus only their gates start
    assert.deepEqual(await started(["packages/client/src/adapters/http/server/handler.ts"]), ["eventlog-gates", "live-query-delay"]);
  });

  it("starts a gate for a new version of an npm package that it imports", async () => {
    const locked = lockedPackages(["--- a/pnpm-lock.yaml", "+++ b/pnpm-lock.yaml", "-  '@mark1russell7/lag@0.1.0':", "+  '@mark1russell7/lag@0.1.1':", "+  left-pad@1.0.0:", "+      zod: 4.0.0"].join("\n"));
    assert.deepEqual([...locked], ["@mark1russell7/lag", "left-pad"]);
    assert.deepEqual(await started(["pnpm-lock.yaml"], locked), ["eventlog-gates"]);
    assert.deepEqual(await started(["pnpm-lock.yaml"], new Set(["left-pad"])), []);
  });

  it("reads a new pin of a shared action as no input, and each other change of a workflow as an input", () => {
    const text = workflow("driver-speed");
    const [path, pin] = [".github/workflows/driver-speed.yml", "0".repeat(40)];
    const changed = (from: string | RegExp, to: string): boolean => {
      const after = text.replace(from, to);
      assert.notEqual(after, text, String(from));
      return !actionPinsOnly(path, text, after);
    };
    assert.equal(changed(/(uses: actions\/checkout@)[0-9a-f]{40}/g, `$1${pin}`), false);
    assert.equal(changed(/(template\/\.github\/actions\/[\w-]+@)[0-9a-f]{40}.*/g, `$1${pin} # v2`), false);
    assert.equal(changed("runs-on: ubuntu-latest", "runs-on: ubuntu-22.04"), true);
    // The commit of a shared workflow or of another action is an input
    for (const used of ["mark1russell7/template/.github/workflows/reusable-a.yml", "docker/login-action"]) {
      assert.equal(actionPinsOnly(path, `uses: ${used}@${pin}`, `uses: ${used}@${"1".repeat(40)}`), false, used);
    }
    assert.equal(actionPinsOnly("packages/a/a.yml", `uses: actions/checkout@${pin}`, `uses: actions/checkout@${"1".repeat(40)}`), false);
  });

  it("starts a gate when a program of its folder is gone, because a text can still name it", async () => {
    assert.deepEqual(await started(["packages/workflow/bench/gone-arm.ts"]), ["workflow-speed"]);
    assert.deepEqual(await started(["packages/workflow/bench/gone.md", "packages/workflow/src/gone.ts"]), []);
  });

  it("fails for a gate whose workflow names no program", async () => {
    await assert.rejects(inputsOf({ id: "security", folder: "packages/client" }), /names no program/);
  });
});

describe("gates.yml", () => {
  const gates = workflow("gates");
  const job = (id: string): string => new RegExp(`^  ${id}:\\n(?:(?: {3}.*)?\\n)*`, "m").exec(gates)?.[0] ?? "";

  it("calls each gate of the plan, and no other", () => {
    const called = [...gates.matchAll(/uses: \.\/\.github\/workflows\/([\w-]+)\.yml/g)].map(([, id]) => id!);
    assert.deepEqual([...called].sort(), GATES.map(({ id }) => id).sort());
    for (const { id } of GATES) assert.match(job(id), new RegExp(`needs: changes\\n    if: contains\\(needs\\.changes\\.outputs\\.gates, '${id}'\\)`));
  });

  it("reads the id of each gate in the output, so no id is a part of another id", () => {
    for (const { id } of GATES) assert.deepEqual(GATES.filter((other) => other.id.includes(id)).map((other) => other.id), [id]);
  });

  it("holds the required check until each gate ends", () => {
    const needs = /needs: \[(.*)\]/.exec(job("harness-ok"))![1]!.split(", ");
    assert.deepEqual([...needs].sort(), ["changes", ...GATES.map(({ id }) => id)].sort());
  });

  it("starts nothing on a draft, starts at ready, and gives a draft no check with the required name", () => {
    assert.match(gates, /types: \[opened, synchronize, reopened, ready_for_review\]/);
    assert.match(job("changes"), /if: \$\{\{ !github\.event\.pull_request\.draft \}\}/);
    assert.match(job("harness-ok"), /if: \$\{\{ !cancelled\(\) && !github\.event\.pull_request\.draft \}\}/);
    assert.match(job("harness-ok"), /name: \$\{\{ github\.event\.pull_request\.draft && '[^']*[^K]' \|\| 'Harness OK' \}\}/);
  });

  it("is the only workflow that starts these gates on a pull request, and each group has its own name", () => {
    for (const { id } of GATES) {
      const text = workflow(id);
      assert.match(text, /^ {2}workflow_call:/m);
      assert.doesNotMatch(text, /^ {2}pull_request:/m);
      // In a called workflow github.workflow is the name of the caller, so two gates would cancel each other
      assert.match(text, new RegExp(`\\n  group: ${id}-`));
    }
  });

  it("knows each workflow with a required name", () => {
    const owners = readdirSync(join(root, ".github/workflows")).filter((file) => readFileSync(join(root, ".github/workflows", file), "utf8").includes("Harness OK' }}"));
    assert.deepEqual(owners, ["gates.yml"]);
  });
});
