import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { readTwice, type TwiceRead } from "@mark1russell7/rigor-bench";
import { describe, expect, it } from "vitest";
import { heapGrowth, heapSizes, type HeapSnapshot } from "./heap-growth.js";
import { HEAP_WINDOW_CALLS, HEAP_WINDOWS, heapFailures, OBJECT_BYTES_PER_CALL, TAIL_BYTES_PER_CALL, tailPerCall } from "./http-heap-limit.js";

/** This function gives a snapshot with these nodes: the type, the name and the size of each one. */
function snapshotOf(nodes: ReadonlyArray<readonly [type: string, name: string, size: number]>): HeapSnapshot {
  const types = ["hidden", "code", "object", "object shape", "string"];
  const strings = [...new Set(nodes.map(([, name]) => name))];
  return {
    snapshot: { meta: { node_fields: ["type", "name", "id", "self_size", "edge_count"], node_types: [types, "string", "number", "number", "number"] } },
    nodes: nodes.flatMap(([type, name, size], index) => [types.indexOf(type), strings.indexOf(name), index * 2 + 1, size, 0]),
    strings,
  };
}

describe("heapGrowth", () => {
  it("tells the growth of the objects of the program from the growth of the engine", () => {
    const before = heapSizes(snapshotOf([["object", "Request", 100], ["object", "Gone", 40], ["hidden", "system / WeakArrayList", 64], ["code", "f", 500]]));
    const after = heapSizes(
      snapshotOf([["object", "Request", 100], ["object", "Request", 100], ["string", "text", 10], ["hidden", "system / WeakArrayList", 300], ["object shape", "system / Map", 80], ["code", "f", 450]]),
    );
    const growth = heapGrowth(before, after, 3);
    expect(growth.objects).toBe(100 - 40 + 10);
    expect(growth.engine).toBe(236 + 80 - 50);
    expect(growth.top).toEqual([
      { name: "hidden system / WeakArrayList", bytes: 236, engine: true },
      { name: "object Request", bytes: 100, engine: false },
      { name: "object shape system / Map", bytes: 80, engine: true },
    ]);
  });

  it("gives an error for a snapshot with other fields", () => {
    expect(() => heapSizes({ snapshot: { meta: { node_fields: ["type"], node_types: [["object"]] } }, nodes: [], strings: [] })).toThrow("self_size");
  });
});

/**
 * This function reads the growth of the objects with `readTwice` of rigor-bench. A table that doubles gives the same bytes for each number
 * of calls, and an object of each call grows with the calls. So a first read above the limit has no outcome: it gets one second
 * read with two times the calls, and the limit stays the same.
 */
function objectsRead<Run extends { readonly objectsPerCall: number }>(read: (windows: number) => Promise<Run>): Promise<TwiceRead<Run>> {
  return readTwice(read, { rounds: HEAP_WINDOWS, outcomeOf: (run) => (run.objectsPerCall < OBJECT_BYTES_PER_CALL ? "pass" : "no read") });
}

describe("the second read of the heap gate", () => {
  it.each([
    ["a first read below the limit is final", [1], 1],
    ["a first read above the limit gets two times the windows", [5, 2], 2],
    ["a second read above the limit is final", [5, 5], 5],
  ])("%s", async (_name, bytes, objectsPerCall) => {
    const starts: number[] = [];
    const { read } = await objectsRead(async (windows) => ({ objectsPerCall: bytes[starts.push(windows) - 1]! }));
    expect(starts).toEqual([HEAP_WINDOWS, 2 * HEAP_WINDOWS].slice(0, bytes.length));
    expect(read.objectsPerCall).toBe(objectsPerCall);
  });
});

describe("the calls of the heap gate", () => {
  const calls = HEAP_WINDOW_CALLS * HEAP_WINDOWS;
  const perCall = (bytes: number): number => heapGrowth(heapSizes(snapshotOf([])), heapSizes(snapshotOf([["object", "", bytes]]))).objects / calls;

  it("are enough for a table that doubles one time, and one pointer for each call stays above the limit", () => {
    // The growth of the objects in a run on Node.js 22 with no leak: 32,768 bytes of it are one table
    expect(perCall(41_376)).toBeLessThan(OBJECT_BYTES_PER_CALL / 2);
    expect(perCall(8 * calls)).toBeGreaterThan(OBJECT_BYTES_PER_CALL);
    // The growth of the red run of 12-24, where the largest table doubled one time. It is below the limit with two times the calls
    expect(perCall(109_176)).toBeGreaterThan(OBJECT_BYTES_PER_CALL);
    expect(perCall(109_176) / 2).toBeLessThan(OBJECT_BYTES_PER_CALL);
  });
});

describe("the end of the growth", () => {
  /** The nightly run 51709883279 of 12-25: the run with the most growth in its last windows. */
  const nightly = { calls: 50_000, objectsPerCall: 0.03, perWindow: [7.53, 2.18, 0.78, 0.37, 0.81, 1.58] };

  it("is the mean of the windows after 200,000 calls, with the warm-up", () => {
    expect(tailPerCall(nightly)).toBeCloseTo((0.37 + 0.81 + 1.58) / 3, 10);
    expect(TAIL_BYTES_PER_CALL).toBe(2.1);
    expect(heapFailures(nightly)).toEqual([]);
  });

  it("fails for a list of the engine that grows at each call, which the gate of the objects does not see", () => {
    // Without an end, each window has the growth of the second one or more
    expect(heapFailures({ ...nightly, perWindow: [7.5, 3.3, 3.3, 3.3, 3.3, 3.3] })).toEqual([expect.stringContaining("3.30 bytes for each call after 200000 calls")]);
    expect(heapFailures({ ...nightly, objectsPerCall: 8, perWindow: [8, 8, 8, 8, 8, 8] })).toHaveLength(2);
  });

  it("gives no verdict for a run that is too short", () => {
    expect(tailPerCall({ calls: HEAP_WINDOW_CALLS, perWindow: [9, 9, 9] })).toBeUndefined();
    expect(tailPerCall({ calls: 50_000, perWindow: [9, 9, 9, 9, 9] })).toBeUndefined();
    expect(heapFailures({ calls: HEAP_WINDOW_CALLS, objectsPerCall: 0, perWindow: [9, 9, 9] })).toEqual([]);
  });
});

// The test takes approximately one minute, or three with the second read, so it runs in CI only
describe.runIf(process.env["CI"])("the heap of the HTTP path", () => {
  const packageFolder = fileURLToPath(new URL("..", import.meta.url));
  const child = async (windows: number, ...args: string[]) => {
    const command = ["--expose-gc", "--import", "tsx", "bench/http-heap-arm.ts", "--calls", String(HEAP_WINDOW_CALLS), "--windows", String(windows), ...args];
    const { stdout } = await promisify(execFile)(process.execPath, command, { cwd: packageFolder });
    return JSON.parse(stdout.split("http-heap ").at(-1)!) as { objectsPerCall: number; top: unknown };
  };

  it("keeps no object of a call, and the same gate finds a handler that keeps one", async () => {
    // Each process measures its own heap at rest, so the two can run at the same time. One window is enough to find a leak
    const [run, leak] = await Promise.all([objectsRead((windows) => child(windows)), child(1, "--leak")]);
    expect(run.read.objectsPerCall, JSON.stringify(run)).toBeLessThan(OBJECT_BYTES_PER_CALL);
    expect(leak.objectsPerCall, JSON.stringify(leak)).toBeGreaterThan(OBJECT_BYTES_PER_CALL);
  }, 300_000);
});
