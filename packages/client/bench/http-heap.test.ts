import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { readTwice, type TwiceRead } from "@mark1russell7/rigor-bench";
import { describe, expect, it } from "vitest";
import { heapGrowth, heapSizes, type HeapSnapshot } from "./heap-growth.js";
import { HEAP_WINDOW_CALLS, HEAP_WINDOWS, heapFailures, leakPerCall, middleWindow, OBJECT_BYTES_PER_CALL, TAIL_BYTES_PER_CALL, tailPerCall } from "./http-heap-limit.js";

/** This function gives a snapshot with these nodes: the type, the name and the size of each one, and the indexes of the nodes that it holds. */
function snapshotOf(nodes: ReadonlyArray<readonly [type: string, name: string, size: number, holds?: readonly number[]]>): HeapSnapshot {
  const types = ["hidden", "code", "object", "object shape", "string", "array", "synthetic"];
  const strings = [...new Set(nodes.map(([, name]) => name))];
  const fields = ["type", "name", "id", "self_size", "edge_count"];
  return {
    snapshot: { meta: { node_fields: fields, node_types: [types, "string", "number", "number", "number"], edge_fields: ["type", "name_or_index", "to_node"] } },
    nodes: nodes.flatMap(([type, name, size, holds = []], index) => [types.indexOf(type), strings.indexOf(name), index * 2 + 1, size, holds.length]),
    edges: nodes.flatMap(([, , , holds = []]) => holds.flatMap((node) => [3, 0, node * fields.length])),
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

  it.each([
    ["synthetic", "(Strong root list)", true],
    ["object", "FinalizationRegistry", true],
    ["object", "WeakMap", true],
    ["object", "WeakSet", true],
    ["object", "Map", false],
    ["object", "Set", false],
    ["string", "WeakMap", false],
  ])("counts the table of the %s %s apart from the objects: %s", (type, name, engine) => {
    // The nodes before and after the holder have edges too, so a wrong place in the list of the edges gives a wrong table
    const snapshot = (size: number) => heapSizes(snapshotOf([["object", "First", 8, [1, 2]], [type, name, 16, [0, 3, 4]], ["array", "", 8], ["array", "", size], ["array", "(object elements)", 24], ["object", "Last", 8, [2]]]));
    const growth = heapGrowth(snapshot(1000), snapshot(66_536));
    expect([growth.objects, growth.engine]).toEqual(engine ? [0, 65_536] : [65_536, 0]);
  });

  it("gives an error for a snapshot with other fields", () => {
    expect(() => heapSizes({ snapshot: { meta: { node_fields: ["type"], node_types: [["object"]], edge_fields: [] } }, nodes: [], edges: [], strings: [] })).toThrow("self_size");
  });
});

/**
 * This function reads the growth of the objects with `readTwice` of rigor-bench. Two tables can double in one run, one in each
 * part, and they give the same bytes for each number of calls. An object of each call grows with the calls. So a first read
 * above the limit has no outcome: it gets one second read with two times the calls, and the limit stays the same.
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

describe("the two parts of the heap gate", () => {
  /** This function gives the calls of each part of a run, without the warm-up. */
  const callsOf = (windows: number): [number, number] => [middleWindow(windows) * HEAP_WINDOW_CALLS, (windows - middleWindow(windows)) * HEAP_WINDOW_CALLS];
  const bytesOf = (bytes: number): number => heapGrowth(heapSizes(snapshotOf([])), heapSizes(snapshotOf([["array", "", bytes]]))).objects;

  it.each([
    ["the first read", 139_264],
    ["the second read", 200_704],
  ])("pass a table that doubles in one part, with the bytes of %s of the red run of 2027-01-01", (_name, bytes) => {
    const [first, second] = callsOf(HEAP_WINDOWS);
    for (const parts of [[bytesOf(bytes) / first, 0], [0, bytesOf(bytes) / second]] as const) {
      expect(Math.max(...parts)).toBeGreaterThan(OBJECT_BYTES_PER_CALL);
      expect(leakPerCall(parts)).toBe(0);
    }
  });

  it("make the number of calls two times as large or more in each part", () => {
    for (let windows = 3; windows <= 12; windows++) {
      const middle = middleWindow(windows) + 1;
      expect([windows, middle >= 2, windows + 1 >= 2 * middle]).toEqual([windows, true, true]);
    }
  });

  /** The bytes of a list of pointers. V8 gives a full list room for half of its length more, and 16. */
  const listBytes = (entries: number): number => {
    let room = 0;
    while (room < entries) room += 1 + Math.floor((room + 1) / 2) + 16;
    return 8 * room;
  };
  /** The bytes of a `Set`. V8 gives a full table two times the room: two words for each entry, and one bucket for two entries. */
  const tableBytes = (entries: number): number => {
    let room = 4;
    while (room < entries) room *= 2;
    return 20 * room;
  };

  it.each([
    ["a list of pointers of 8 bytes", listBytes, HEAP_WINDOWS],
    ["a list of pointers of 8 bytes", listBytes, 2 * HEAP_WINDOWS],
    ["a table", tableBytes, HEAP_WINDOWS],
    ["a table", tableBytes, 2 * HEAP_WINDOWS],
  ])("fail for %s with one entry or more for each call (%#)", (_name, sizeOf, windows) => {
    const [first, second] = callsOf(windows);
    // A part of the calls of the arm are streams and aborted calls, which do not reach the handler that leaks
    for (const perCall of [0.96, 1, 2, 3, 5]) {
      const [start, middle, end] = [HEAP_WINDOW_CALLS, HEAP_WINDOW_CALLS + first, HEAP_WINDOW_CALLS + first + second].map((calls) => sizeOf(Math.floor(perCall * calls))) as [number, number, number];
      expect(leakPerCall([(middle - start) / first, (end - middle) / second]), `${perCall} entries`).toBeGreaterThan(OBJECT_BYTES_PER_CALL);
    }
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

  it("does not read the window after the middle snapshot in the nightly run", () => {
    // Two such runs gave 4.1 and 4.2 bytes for that window, and 1.1 or less for each window of the end
    const perWindow = nightly.perWindow.map((_, index) => (index === middleWindow(nightly.perWindow.length) ? 1 : 0));
    expect(perWindow).toContain(1);
    expect(tailPerCall({ calls: nightly.calls, perWindow })).toBe(0);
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

  it("keeps no object of a call, and the same gate finds a handler that keeps an object, a pointer or a number", async () => {
    // Each process measures its own heap at rest, so they can run at the same time
    const kinds = ["object", "pointer", "table"];
    const [run, ...leaks] = await Promise.all([objectsRead((windows) => child(windows)), ...kinds.map((kind) => child(HEAP_WINDOWS, "--leak", kind))]);
    expect(run.read.objectsPerCall, JSON.stringify(run)).toBeLessThan(OBJECT_BYTES_PER_CALL);
    for (const [index, leak] of leaks.entries()) expect(leak.objectsPerCall, `${kinds[index]} ${JSON.stringify(leak)}`).toBeGreaterThan(OBJECT_BYTES_PER_CALL);
  }, 300_000);
});
