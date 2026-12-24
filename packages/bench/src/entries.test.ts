/**
 * The tests of the generated procedures of the entries `/bandwidth`, `/code-stamp`, `/compute`, `/fresh` and
 * `/stamp-gate` of `@mark1russell7/rigor-bench`. Each procedure gives the value of the function of its entry,
 * through JSON. The timed code is a small package in a temporary folder. No test compares two times.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as bandwidth from "@mark1russell7/rigor-bench/bandwidth";
import * as codeStamp from "@mark1russell7/rigor-bench/code-stamp";
import * as compute from "@mark1russell7/rigor-bench/compute";
import * as fresh from "@mark1russell7/rigor-bench/fresh";
import * as stampGate from "@mark1russell7/rigor-bench/stamp-gate";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { benchBandwidthManifest, benchCodeStampManifest, benchComputeManifest, benchFreshManifest, benchModule, benchStampGateManifest } from "./module.js";

const registry = createRegistry(benchModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["bench", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A checkout with one package. Its timed code imports one engine, and `other` stays out of the stamp. */
const folder = mkdtempSync(join(tmpdir(), "procedures-bench-entries-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const LOCK = `lockfileVersion: '9.0'

importers:

  packages/a:
    dependencies:
      engine:
        specifier: ^1.0.0
        version: 1.2.3
      other:
        specifier: ^2.0.0
        version: 2.0.0

packages:

  engine@1.2.3:
    resolution: {integrity: sha512-a}

  other@2.0.0:
    resolution: {integrity: sha512-b}

snapshots:

  engine@1.2.3: {}

  other@2.0.0: {}
`;
const PACKAGE = { name: "a", dependencies: { engine: "^1.0.0", other: "^2.0.0" } };
const SOURCE = "import { fast } from \"engine\";\nexport const timed = (n: number): number => fast(n) + 1;\n";
mkdirSync(join(folder, "packages", "a", "src"), { recursive: true });
writeFileSync(join(folder, "pnpm-lock.yaml"), LOCK);
writeFileSync(join(folder, "packages", "a", "package.json"), JSON.stringify(PACKAGE));
writeFileSync(join(folder, "packages", "a", "src", "timed.ts"), SOURCE);
const git = (...argv: string[]): string => execFileSync("git", ["-C", folder, "-c", "user.name=t", "-c", "user.email=t@example.com", ...argv], { encoding: "utf8" });
git("init", "--quiet");
git("add", ".");
git("commit", "--quiet", "--no-gpg-sign", "-m", "one");

const CONFIG = { schema: "stamp-config/1", package: "packages/a", entries: ["src/timed.ts"] } as const;
const STAMP = await stampGate.configStamp(folder, CONFIG);
const RECORD = stampGate.stampRecord(STAMP);
const OPTIONS = { cwd: join(folder, "packages", "a"), entries: ["src/timed.ts"], engines: { names: ["engine"], lockFile: "../../pnpm-lock.yaml", importer: "packages/a" } };
const FIXTURE = { file: "src/timed.ts", sha256: createHash("sha256").update(SOURCE).digest("hex") };
const TIMES = [[10, 11], [10.5, 10.8], [9.9, 11.2], [10.1, 10.9]];
const MEMORY = { rss: 10, peakRss: 20, anon: null, file: 3, heapUsed: 5, external: 1 };
const LATER = { rss: 12, peakRss: 15, anon: 4, file: 9, heapUsed: 2, external: 1 };
const PROCESSES = [10, 12, 11].map((ms, round) => ({ arm: "a", case: "one", round, position: 0, ms }));
const EXIT = { stdout: "", stderr: "FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory", code: 134 };
const CHILD = "a log line\n{\"ms\": 12.5, \"peakRss\": 1024, \"count\": 3}\n";
const CONTAINER = { image: "node:26", memory: 512 * 1024 * 1024, user: "1000:1000", cpuset: "0" };
const STATUS = "Name:\tnode\nVmHWM:\t    2048 kB\nVmRSS:\t    1024 kB\nRssAnon:\t     512 kB\nRssFile:\t     512 kB\n";

/** One call of each procedure with a repeatable value: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  "bandwidth.bandwidthLevel": [{ threads: 2, bytes: 1e6, passes: 4, times: TIMES, options: { seed: "s" } }, bandwidth.bandwidthLevel(2, 1e6, 4, TIMES, { seed: "s" })],
  "bandwidth.roundRates": [{ probe: "read", work: 1e6, threads: 2, times: TIMES }, bandwidth.roundRates("read", 1e6, 2, TIMES)],
  "codeStamp.codeStamp": [{ options: OPTIONS }, await codeStamp.codeStamp(OPTIONS)],
  "codeStamp.lockClosure": [{ lockText: LOCK, importer: "packages/a", names: ["engine"] }, [{ name: "engine", version: "1.2.3", closure: ["engine@1.2.3 {integrity: sha512-a}"] }]],
  "compute.computeLevel": [{ threads: 2, length: 1000, passes: 4, times: TIMES, options: { seed: "s" } }, compute.computeLevel(2, 1000, 4, TIMES, { seed: "s" })],
  "fresh.armTimes": [{ processes: PROCESSES }, fresh.armTimes(PROCESSES)],
  "fresh.benchEnv": [{}, fresh.benchEnv()],
  "fresh.checkFixtures": [{ folder: join(folder, "packages", "a"), files: [FIXTURE] }, [{ ...FIXTURE, bytes: SOURCE.length }]],
  "fresh.childLine": [{ stdout: CHILD }, { ms: 12.5, peakRss: 1024, extra: { count: 3 } }],
  "fresh.containerArgv": [{ options: CONTAINER, name: "one", argv: ["node", "a.js"] }, fresh.containerArgv(CONTAINER, "one", ["node", "a.js"])],
  "fresh.fixtureDifferences": [{ a: [FIXTURE], b: [{ ...FIXTURE, sha256: "0".repeat(64) }] }, ["src/timed.ts"]],
  "fresh.limitStopOf": [{ exit: EXIT }, "heap"],
  "fresh.memoryPeak": [{ a: MEMORY, b: LATER }, { rss: 12, peakRss: 20, anon: null, file: 9, heapUsed: 5, external: 1 }],
  "fresh.pairOrder": [{ pairs: 3, round: 2, caseIndex: 1 }, fresh.pairOrder(3, 2, 1)],
  "fresh.repoCommit": [{ ref: "HEAD", options: { repo: folder } }, git("rev-parse", "HEAD").trim()],
  "fresh.statusMemory": [{ text: STATUS }, { rss: 1024 ** 2, peakRss: 2 * 1024 ** 2, anon: 512 * 1024, file: 512 * 1024 }],
  "stampGate.configStamp": [{ root: folder, config: CONFIG }, STAMP],
  "stampGate.enginesOf": [{ manifest: PACKAGE, sources: [SOURCE] }, ["engine"]],
  "stampGate.importSpecifiers": [{ text: SOURCE }, ["engine"]],
  "stampGate.packageOf": [{ specifier: "@s/engine/part" }, "@s/engine"],
  "stampGate.stampChanges": [{ base: RECORD, head: { ...RECORD, hash: "x", parts: { ...RECORD.parts, code: "x" } } }, ["code"]],
  "stampGate.stampConfig": [{ value: CONFIG }, CONFIG],
  "stampGate.stampRecord": [{ stamp: STAMP }, RECORD],
};

/** The procedures that read the state of the process or of the computer. Two reads can give two values. */
const LIVE = ["fresh.diskOf", "fresh.peakRss", "fresh.processIo", "fresh.processMemory"];

const MANIFESTS = [benchBandwidthManifest, benchCodeStampManifest, benchComputeManifest, benchFreshManifest, benchStampGateManifest];
const nameOf = ({ path }: { readonly path: readonly string[] }): string => path.slice(1).join(".");

describe("the generated procedures of the entries of @mark1russell7/rigor-bench", () => {
  it.each(Object.entries(CASES))("bench.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure", () => {
    const names = MANIFESTS.flatMap(({ procedures }) => procedures.map(nameOf));
    expect(names.sort()).toEqual([...Object.keys(CASES), ...LIVE].sort());
    expect(names).toHaveLength(27);
  });

  it("read the memory and the disk of the process of the host", async () => {
    const before = fresh.peakRss();
    expect(await call("fresh.peakRss", {})).toBeGreaterThanOrEqual(before);
    const memory = await call<fresh.ProcessMemory>("fresh.processMemory", {});
    expect(Object.keys(memory).sort()).toEqual(Object.keys(fresh.processMemory()).sort());
    expect(memory.heapUsed).toBeGreaterThan(0);
    const absent = { proc: join(folder, "no-proc"), cgroup: join(folder, "no-cgroup") };
    const { at, ...sample } = await call<fresh.IoSample>("fresh.processIo", { options: absent });
    expect(at).toBeGreaterThan(0);
    expect(sample).toEqual((({ at: _at, ...rest }) => rest)(fresh.processIo(absent)));
  });

  it("give the disk of a path, or the error of the library for a path with no disk", async () => {
    const direct = await Promise.resolve().then(() => fresh.diskOf(folder)).catch((error: Error) => `error: ${error.message}`);
    const called = await call<string>("fresh.diskOf", { path: folder }).catch((error: Error) => `error: ${error.message}`);
    if (direct.startsWith("error: ")) expect(called).toContain(direct.slice("error: ".length));
    else expect(called).toBe(direct);
  });

  it("move the stamp for a change of the timed code, and keep it for a change of a comment", async () => {
    const file = join(folder, "packages", "a", "src", "timed.ts");
    const stamp = async (text: string): Promise<unknown> => {
      writeFileSync(file, text);
      try {
        return await call("stampGate.stampRecord", { stamp: await call("stampGate.configStamp", { root: folder, config: CONFIG }) });
      } finally {
        writeFileSync(file, SOURCE);
      }
    };
    expect(await call("stampGate.stampChanges", { base: RECORD, head: await stamp(`// A comment.\n${SOURCE}`) })).toEqual([]);
    expect(await call("stampGate.stampChanges", { base: RECORD, head: await stamp(SOURCE.replace("+ 1", "+ 2")) })).toEqual(["code"]);
  });

  it("give the error of the library for a bad input", async () => {
    await expect(call("fresh.childLine", { stdout: "no line" })).rejects.toThrow(/no line that starts/);
    await expect(call("fresh.checkFixtures", { folder, files: [{ file: "absent.txt", sha256: "0".repeat(64) }] })).rejects.toThrow(/absent\.txt/);
    await expect(call("fresh.repoCommit", { ref: "--all", options: { repo: folder } })).rejects.toThrow(/does not start with/);
    await expect(call("stampGate.stampConfig", { value: { schema: "other/1" } })).rejects.toThrow();
  });

  it("refuse a file root when the input can name a file outside it, and confine the path of a disk", () => {
    const rules = MANIFESTS.flatMap(({ procedures }) => procedures).filter(({ effects }) => effects?.reads?.includes("fs") === true);
    const decisions = Object.fromEntries(rules.map((procedure) => [nameOf(procedure), procedure.fsRoot !== undefined && "refuse" in procedure.fsRoot ? "refused" : "confined"]));
    expect(decisions).toEqual({
      "codeStamp.codeStamp": "refused",
      "fresh.benchEnv": "refused",
      "fresh.checkFixtures": "refused",
      "fresh.diskOf": "confined",
      "fresh.processIo": "refused",
      "fresh.processMemory": "refused",
      "fresh.repoCommit": "refused",
      "stampGate.configStamp": "refused",
    });
  });

  it("give each pair one time in a round, for generated counts", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 12 }), fc.nat(50), fc.nat(50), async (pairs, round, caseIndex) => {
        const slots = await call<fresh.PairSlot[]>("fresh.pairOrder", { pairs, round, caseIndex });
        expect(slots).toEqual(fresh.pairOrder(pairs, round, caseIndex));
        expect(slots.map(({ pair }) => pair).sort((a, b) => a - b)).toEqual(Array.from({ length: pairs }, (_, index) => index));
      }),
      { seed: seedOf("bench: the order of the pairs"), numRuns: 100 },
    );
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/bench, the other entries",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["bench", "stampGate", "importSpecifiers"], input: { text: "import \"secret-text\";" }, secret: "secret-text" },
      { path: ["bench", "fresh", "childLine"], input: { stdout: 3, name: "secret-line" }, error: "VALIDATION_ERROR", secret: "secret-line" },
    ],
  },
);
