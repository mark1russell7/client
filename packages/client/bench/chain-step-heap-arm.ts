/**
 * The child process of the heap gate of a chain step. It counts bytes, and it reads no clock.
 *
 * `node --expose-gc --no-opt --no-maglev --no-sparkplug --import tsx bench/chain-step-heap-arm.ts [--src <folder>] [--calls <n>]`
 *
 * It runs `client.chain` as a host does: with an SDK of OpenTelemetry, the tracing interceptor, the metrics interceptor, a
 * signal and the scope of a request. The two chains have the same warm-up. `--src` names the folder `src` of another tree. The line of the
 * result starts with `chain-step-heap`.
 *
 * The number is for a comparison of two trees. The compiled code of a host allocates less: `scripts/server-request.ts`
 * with the profile kind `heap` gives the bytes of a real host.
 */
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { getHeapStatistics } from "node:v8";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { rootScope } from "@mark1russell7/service/scope";
import { CHAIN_HEAP_STEPS, type ChainStepHeap } from "./chain-step-heap-limit.js";

const { values } = parseArgs({
  options: {
    src: { type: "string", default: fileURLToPath(new URL("../src/", import.meta.url)) },
    calls: { type: "string", default: "20" },
  },
});
const calls = Number(values.calls);
if (!Number.isInteger(calls) || calls < 1) throw new RangeError("--calls is a whole number from 1");
const gc = (globalThis as { gc?: () => void }).gc;
if (gc === undefined) throw new Error("this process needs --expose-gc");

const root = pathToFileURL(`${resolve(values.src)}/`).href;
const { allCoreProcedures } = (await import(new URL("procedures/core/index.js", root).href)) as typeof import("../src/procedures/core/index.js");
const { ProcedureRegistry } = (await import(new URL("procedures/registry.js", root).href)) as typeof import("../src/procedures/registry.js");
const { invokePath, outputValue } = (await import(new URL("procedures/invoke.js", root).href)) as typeof import("../src/procedures/invoke.js");
const { metricsInterceptor, tracingInterceptor } = (await import(new URL("procedures/interceptors.js", root).href)) as typeof import("../src/procedures/interceptors.js");

captureTelemetry().register();
const registry = new ProcedureRegistry();
for (const procedure of allCoreProcedures) registry.register(procedure);
const service = rootScope({ name: "bench", trace: undefined, identity: { id: "bench", via: "token" } });
// The two interceptors that each host has, in their order
const interceptors = [tracingInterceptor({ onSpan: () => undefined }), metricsInterceptor().interceptor];
const add = (a: unknown, b: unknown) => ({ $proc: ["client", "add"], input: { a, b } });
const path = ["client", "chain"];

/** This function runs one request with a chain of `steps` steps. The input is new for each request, as the body of a request is. */
async function request(steps: number): Promise<void> {
  const input = { steps: Array.from({ length: steps }, (_, index) => add(index === 0 ? 0 : { $ref: "$last" }, 1)) };
  const scope = service.entry("request", "client.chain", { trace: undefined, identity: service.identity });
  const signal = new AbortController().signal;
  const { final } = (await outputValue(await invokePath(path, input, { registry, interceptors, scope, signal, metadata: { client: "bench" } }))) as { final: number };
  await scope.close();
  if (final !== steps) throw new Error(`the chain of ${steps} steps gave ${final}`);
}

const allocated = (): number => {
  const bytes = (getHeapStatistics() as { total_allocated_bytes?: number }).total_allocated_bytes;
  if (bytes === undefined) throw new Error("this version of Node.js does not count the allocated bytes");
  return bytes;
};

/** The bytes of one request, after the same warm-up for each count of steps. */
async function bytesOf(steps: number): Promise<number> {
  for (let call = 0; call < 20; call++) await request(steps);
  gc!();
  const before = allocated();
  for (let call = 0; call < calls; call++) await request(steps);
  return (allocated() - before) / calls;
}

const many = await bytesOf(CHAIN_HEAP_STEPS.many);
const few = await bytesOf(CHAIN_HEAP_STEPS.few);
const result: ChainStepHeap = { many, few, step: (many - few) / (CHAIN_HEAP_STEPS.many - CHAIN_HEAP_STEPS.few) };
console.log(`chain-step-heap ${JSON.stringify(result)}`);
// The SDK can have open handles
process.exit(0);
