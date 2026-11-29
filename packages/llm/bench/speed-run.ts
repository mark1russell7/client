/**
 * The speed run of a local model on one computer: the memory bandwidth and compute probes of rigor-bench, then `llama-bench` of llama.cpp.
 * The workflow `llm-speed.yml` starts this script on each kind of runner. The script writes one record of the format `llm-speed-run/1`.
 * The record holds the bandwidth and the compute rate at each count of threads, and each test of `llama-bench`.
 * The compute rate has two kernels: plain JavaScript (`compute`) and WebAssembly SIMD (`computeSimd`).
 * A fit of the speed against the two limits uses it.
 *
 * node packages/llm/bench/speed-run.ts --bench <llama-bench> --model <file.gguf> --model-id <id> --tool "llama-bench b12843" --out <record.json>
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { arch, availableParallelism, cpus, platform, totalmem } from "node:os";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { measureBandwidth, nodeLanes } from "@mark1russell7/rigor-bench/bandwidth/node";
import { COMPUTE_LANE_SOURCE, COMPUTE_SIMD_LANE_SOURCE, measureCompute } from "@mark1russell7/rigor-bench/compute";
import { parseLlamaBench } from "@procedures/llm";

/** The format of the record of one speed run. */
const FORMAT = "llm-speed-run/1";

const { values } = parseArgs({
  options: {
    bench: { type: "string" },
    model: { type: "string" },
    "model-id": { type: "string" },
    tool: { type: "string" },
    runner: { type: "string", default: process.env["RUNNER_LABEL"] ?? "" },
    threads: { type: "string", default: "1,2,4" },
    prompt: { type: "string", default: "512" },
    gen: { type: "string", default: "128" },
    repeats: { type: "string", default: "5" },
    out: { type: "string" },
  },
});

/** This function gives the value of a necessary option, or stops the script with a message. */
function required(name: keyof typeof values): string {
  const value = values[name];
  if (typeof value !== "string" || value === "") throw new Error(`speed-run: the option --${name} is necessary`);
  return value;
}

/** This function gives the name of a CPU, or undefined for an empty name or the name "unknown". */
function knownCpu(name: string | undefined): string | undefined {
  const text = name?.trim() ?? "";
  return text === "" || text.toLowerCase() === "unknown" ? undefined : text;
}

/** This function reads a list of positive whole numbers, for example "1,2,4". */
function counts(name: string, text: string): number[] {
  const items = text.split(",").map((item) => Number(item.trim()));
  if (items.length === 0 || items.some((item) => !Number.isSafeInteger(item) || item < 1)) throw new Error(`speed-run: --${name} must be positive whole numbers with commas, not "${text}"`);
  return items;
}

const bench = required("bench");
const model = required("model");
const out = required("out");
// More threads than processors measures the wait of the scheduler, not the speed: 4 threads on 3 processors gave 1 token per second.
const processors = availableParallelism();
const asked = counts("threads", values.threads ?? "");
const threads = asked.filter((count) => count <= processors);
const skipped = asked.filter((count) => count > processors);
if (threads.length === 0) throw new Error(`speed-run: each count of threads in --threads is more than the ${processors} processors`);
if (skipped.length > 0) console.warn(`speed-run: the computer has ${processors} processors, so the run skips the counts of threads ${skipped.join(", ")}`);
const [prompt, gen, repeats] = (["prompt", "gen", "repeats"] as const).map((name) => counts(name, values[name] ?? "")[0] as number);

// The probe runs first, while no other process of the job uses the memory bus.
const bandwidth = await measureBandwidth(nodeLanes(), { threads });
// The compute probe keeps its vectors in the cache, so the order of the two probes does not change its rate.
const compute = await measureCompute(nodeLanes(COMPUTE_LANE_SOURCE), { threads });
// The SIMD lane runs the int8 kernel of the WebAssembly builds of llama.cpp, the class of code that runs a model in a browser.
const computeSimd = await measureCompute(nodeLanes(COMPUTE_SIMD_LANE_SOURCE), { threads });

// -ngl 0 keeps all layers on the CPU, also on a build with Metal or another GPU backend.
const argv = ["-m", model, "-t", threads.join(","), "-p", String(prompt), "-n", String(gen), "-r", String(repeats), "-ngl", "0", "-o", "json"];
const tests = parseLlamaBench(execFileSync(bench, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] }));
const decode = tests.filter((test) => test.promptTokens === 0 && test.genTokens > 0);
if (decode.length === 0) throw new Error("speed-run: llama-bench gave no test of the answer (n_prompt 0)");

const record = {
  format: FORMAT,
  date: new Date().toISOString().slice(0, 10),
  runner: values.runner ?? "",
  os: platform(),
  arch: arch(),
  // Node gives "unknown" for some ARM processors on Linux. Then the record uses the CPU name of llama-bench.
  cpu: knownCpu(cpus()[0]?.model) ?? knownCpu(tests[0]?.cpu) ?? "",
  processors,
  skippedThreads: skipped,
  cores: cpus().length,
  memoryBytes: totalmem(),
  model: { id: required("model-id"), fileBytes: statSync(model).size },
  tool: required("tool"),
  argv,
  bandwidth,
  compute,
  computeSimd,
  tests,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);

const level = (count: number) => bandwidth.levels.find((item) => item.threads === count);
const rate = (count: number) => compute.levels.find((item) => item.threads === count);
const simdRate = (count: number) => computeSimd.levels.find((item) => item.threads === count);
for (const test of decode) {
  const gbs = (level(test.threads)?.bytesPerSecond ?? Number.NaN) / 1e9;
  const gops = (rate(test.threads)?.opsPerSecond ?? Number.NaN) / 1e9;
  const simd = (simdRate(test.threads)?.opsPerSecond ?? Number.NaN) / 1e9;
  console.log(`${record.runner} ${test.threads} threads: ${test.tokensPerSecond.toFixed(2)} tokens/s of the answer, ${gbs.toFixed(2)} GB/s of copy bandwidth, ${gops.toFixed(2)} G multiply-adds/s, ${simd.toFixed(2)} G with SIMD`);
}
