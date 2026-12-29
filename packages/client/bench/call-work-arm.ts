/**
 * The child process of the work test: it counts the work of one core call, and it reads no clock.
 *
 * `node --expose-gc --no-opt --no-maglev --no-sparkplug --import tsx bench/call-work-arm.ts --case <name> [--src <folder>] [--calls <n>] [--top <n>]`
 *
 * The work is two counts: the JavaScript function calls (the precise coverage of V8) and the bytes that the heap
 * allocates (`total_allocated_bytes`). The load of the computer does not change them, so two commits
 * compare on any computer. The flags turn the optimizing compilers off, because a compiled function can leave out an allocation.
 *
 * `--src` names the folder `src` of another tree, so the same cases count the work of an old commit. The line of
 * the result starts with `call-work`. The field `top` has the functions with the most calls.
 *
 * A count is not a time. A function can get slower with the same count, for example when V8 cannot
 * compile it. `scripts/bench-paired.ts` measures the time.
 */
import { Session } from "node:inspector/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { getHeapStatistics } from "node:v8";
import { resolve } from "node:path";
import { CALL_WORK_CASES, type CallWork, type CallWorkCase } from "./call-work-limit.js";

const { values } = parseArgs({
  options: {
    case: { type: "string" },
    src: { type: "string", default: fileURLToPath(new URL("../src", import.meta.url)) },
    calls: { type: "string", default: "20" },
    top: { type: "string", default: "10" },
  },
});
const calls = Number(values.calls);
const top = Number(values.top);
const name = CALL_WORK_CASES.find((each) => each === values.case);
if (name === undefined) throw new RangeError(`--case is one of ${CALL_WORK_CASES.join(", ")}`);
if (!Number.isInteger(calls) || calls < 1 || !Number.isInteger(top) || top < 0) throw new RangeError("--calls is a whole number from 1, and --top from 0");
const gc = (globalThis as { gc?: () => void }).gc;
if (gc === undefined) throw new Error("this process needs --expose-gc");

const root = pathToFileURL(`${resolve(values.src)}/`).href;

/** The parts of the core that the cases use. They come from the folder of `--src`, thus they have the types of this tree. */
const load = async () => ({
  ...((await import(new URL("client/client.js", root).href)) as typeof import("../src/client/client.js")),
  ...((await import(new URL("adapters/local/client/transport.js", root).href)) as typeof import("../src/adapters/local/client/transport.js")),
  ...((await import(new URL("procedures/core/index.js", root).href)) as typeof import("../src/procedures/core/index.js")),
  ...((await import(new URL("procedures/registry.js", root).href)) as typeof import("../src/procedures/registry.js")),
  ...((await import(new URL("procedures/ref.js", root).href)) as typeof import("../src/procedures/ref.js")),
});

/** This function gives `hydrateInput`. It was in `ref.ts` before the module `program.ts` existed. */
async function hydrate(): Promise<typeof import("../src/procedures/program.js").hydrateInput> {
  const program = (await import(new URL("procedures/program.js", root).href).catch(() => ({}))) as Partial<typeof import("../src/procedures/program.js")>;
  if (program.hydrateInput !== undefined) return program.hydrateInput;
  return ((await import(new URL("procedures/ref.js", root).href)) as unknown as typeof import("../src/procedures/program.js")).hydrateInput;
}

/** The cases have the inputs of `core.bench.ts`. */
async function caseOf(which: CallWorkCase): Promise<() => Promise<unknown>> {
  const { Client, LocalTransport, allCoreProcedures, ProcedureRegistry, createRefScope } = await load();
  const registry = new ProcedureRegistry();
  for (const procedure of allCoreProcedures) registry.register(procedure);
  const client = new Client(new LocalTransport({ registry })).useRegistry(registry);
  const add = (a: unknown, b: unknown) => ({ $proc: ["client", "add"], input: { a, b } });
  switch (which) {
    case "exec-one-call":
      return () => client.exec(add(1, 2));
    case "exec-chain-50": {
      const chain = { $proc: ["client", "chain"], input: { steps: [add(0, 1), ...Array.from({ length: 49 }, () => add({ $ref: "$last" }, 1))] } };
      return () => client.exec(chain);
    }
    case "exec-map-100": {
      const map = { $proc: ["client", "map"], input: { items: Array.from({ length: 100 }, (_, index) => index), fn: add({ $ref: "item" }, 1) } };
      return () => client.exec(map);
    }
    case "hydrate-200-refs": {
      const hydrateInput = await hydrate();
      const scope = createRefScope();
      scope.outputs.set("a", { b: { c: 1 } });
      const data = { list: Array.from({ length: 200 }, () => ({ value: { $ref: "a.b.c" }, other: [1, 2, 3] })) };
      return () => hydrateInput(data, async () => undefined as never, { scope });
    }
  }
}

const run = await caseOf(name);
// The first calls build the lazy state: the schemas, the caches and the compiled code
for (let call = 0; call < 20; call++) await run();

gc();
const allocated = (): number | undefined => (getHeapStatistics() as { total_allocated_bytes?: number }).total_allocated_bytes;
const before = allocated();
for (let call = 0; call < calls; call++) await run();
const after = allocated();
const bytes = before === undefined || after === undefined ? null : (after - before) / calls;

const session = new Session();
session.connect();
await session.post("Profiler.enable");
await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: false });
await session.post("Profiler.takePreciseCoverage");
for (let call = 0; call < calls; call++) await run();
const { result } = await session.post("Profiler.takePreciseCoverage");
session.disconnect();

const own = fileURLToPath(import.meta.url);
const functions = result
  .filter((script) => script.url !== "" && !script.url.startsWith("node:") && !script.url.endsWith(own))
  .flatMap((script) => script.functions.map((each) => ({ name: `${script.url.split("/").slice(-2).join("/")} ${each.functionName || "(anonymous)"}@${each.ranges[0]!.startOffset}`, calls: each.ranges[0]!.count / calls })))
  .filter((each) => each.calls > 0)
  .sort((a, b) => b.calls - a.calls);
const work: CallWork = { case: name, functionCalls: functions.reduce((sum, each) => sum + each.calls, 0), bytes, top: functions.slice(0, top) };
console.log(`call-work ${JSON.stringify(work)}`);
