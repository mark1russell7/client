/**
 * The wait for the hold of a root (`root-hold.ts`, `holdRoot()` of `root.ts`):
 * - Calls of two folders do not wait for each other. Calls of one tree do.
 * - Each wait has a time limit, and it ends at the abort of its signal.
 * - Two loaded copies of the package share one lock.
 * - Each wait is a span and a measurement.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { confineToRoot } from "./module.js";
import { coreProcedures, createRegistry, defineModule, defineProcedure, invokePath, outputSchema, outputValue } from "@procedures/client";
import { ROOT_HOLD_ATTRIBUTES, ROOT_HOLD_WAIT } from "./hold-telemetry.js";
import { holdRoot, type RootHoldMode } from "./root.js";
import { holdRoots } from "./root-hold.js";

let base: string;
let one: string;
let two: string;
/** The ends of the holds that a test left open. */
let ends: Array<() => void> = [];

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-wait-")));
  one = join(base, "one");
  two = join(base, "two");
  for (const folder of [one, two, join(one, "inner"), join(base, "one-more")]) mkdirSync(folder);
});

afterEach(() => {
  for (const end of ends) end();
  ends = [];
  rmSync(base, { recursive: true, force: true });
});

/** This function takes the hold of a root. Its result ends the hold and waits for the end. */
async function take(root: string, mode: RootHoldMode, hold: typeof holdRoot = holdRoot): Promise<() => Promise<void>> {
  let end!: () => void;
  const open = new Promise<void>((resolve) => (end = resolve));
  let started!: () => void;
  const start = new Promise<void>((resolve) => (started = resolve));
  const work = hold(root, mode, async () => {
    started();
    await open;
  });
  ends.push(end);
  await start;
  return async () => {
    end();
    await work;
  };
}

/** This function tells if a call gets its hold at once. */
async function isFree(root: string, mode: RootHoldMode, hold: typeof holdRoot = holdRoot): Promise<boolean> {
  return hold(root, mode, () => true, { waitMs: 0 }).catch((error: unknown) => {
    expect(error).toMatchObject({ code: "TIMEOUT" });
    return false;
  });
}

/** A link to a folder: a junction on Windows (no privilege needed), a symlink elsewhere. */
function linkFolder(target: string, path: string): void {
  symlinkSync(target, path, process.platform === "win32" ? "junction" : "dir");
}

describe("the tree of a hold", () => {
  it("is one root folder: two different folders do not wait for each other", async () => {
    await take(one, "exclusive");
    expect(await isFree(two, "exclusive")).toBe(true);
    // The name of this folder starts with the name of the first folder
    expect(await isFree(join(base, "one-more"), "exclusive")).toBe(true);
    expect(await isFree(one, "shared")).toBe(false);
  });

  it("has the folders in the root and the folders above it", async () => {
    await take(one, "exclusive");
    expect(await isFree(join(one, "inner"), "shared")).toBe(false);
    expect(await isFree(base, "shared")).toBe(false);
  });

  it("has the symlinks that the path of the root goes through", async () => {
    mkdirSync(join(base, "links"));
    mkdirSync(join(base, "more"));
    linkFolder(join(base, "more", "second"), join(base, "links", "first"));
    linkFolder(one, join(base, "more", "second"));
    const linked = join(base, "links", "first", "inner");
    await holdRoot(linked, "shared", ({ real }) => expect(real).toBe(join(one, "inner")));
    await take(linked, "shared");
    // A move in one of these folders can change the root
    for (const folder of [join(base, "links"), join(base, "more"), one]) expect(await isFree(folder, "exclusive")).toBe(false);
    expect(await isFree(two, "exclusive")).toBe(true);
  });

  it("follows a root whose symlink changed", async () => {
    const link = join(base, "link");
    linkFolder(one, link);
    expect(await holdRoot(link, "shared", ({ real }) => real)).toBe(one);
    rmSync(link);
    linkFolder(two, link);
    await take(two, "exclusive");
    expect(await isFree(link, "shared")).toBe(false);
    expect(await isFree(one, "exclusive")).toBe(true);
  });

  it("lets a nested call pass a waiter that waits for its caller", async () => {
    const inner = join(one, "inner");
    let goOn!: () => void;
    const open = new Promise<void>((resolve) => (goOn = resolve));
    const caller = holdRoot(inner, "shared", async () => {
      await open;
      return holdRoot(one, "shared", () => "nested", { waitMs: 0 });
    });
    const waiter = holdRoot(inner, "exclusive", () => "after the caller");
    // A call with no caller stays behind the waiter
    expect(await isFree(one, "shared")).toBe(false);
    goOn();
    expect(await caller).toBe("nested");
    expect(await waiter).toBe("after the caller");
  });

  it("is each path of the process for a hold with no places", async () => {
    let end!: () => void;
    const work = holdRoots("exclusive", () => new Promise<void>((resolve) => (end = resolve)));
    expect(await isFree(one, "shared")).toBe(false);
    end();
    await work;
    expect(await isFree(one, "shared")).toBe(true);
  });
});

describe("the end of a wait", () => {
  it("comes at the time limit, and the error names the limit and the procedure", async () => {
    await take(one, "exclusive");
    const wait = holdRoot(one, "shared", () => "work", { waitMs: 5, procedure: ["fs", "stat"] });
    await expect(wait).rejects.toMatchObject({ code: "TIMEOUT", message: expect.stringMatching(/^fs\.stat: the time limit of \S+ ms/) as string });
  });

  it("comes at 60,000 milliseconds when the call gives no limit", async () => {
    const end = await take(one, "exclusive");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const wait = holdRoots("shared", () => "work", { places: [one] });
      const settled = vi.fn();
      wait.then(settled, settled);
      await vi.advanceTimersByTimeAsync(59_999);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await expect(wait).rejects.toMatchObject({ code: "TIMEOUT" });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
    await end();
  });

  it("comes at the abort of the signal, and the work does not start", async () => {
    const end = await take(one, "exclusive");
    const control = new AbortController();
    const work = vi.fn();
    const wait = holdRoot(one, "shared", work, { signal: control.signal });
    control.abort();
    await expect(wait).rejects.toMatchObject({ code: "ABORTED" });
    await end();
    expect(work).not.toHaveBeenCalled();
    expect(await isFree(one, "exclusive")).toBe(true);
  });

  it("starts the calls behind the call that left", async () => {
    await take(one, "shared");
    const control = new AbortController();
    const exclusive = holdRoot(one, "exclusive", () => "exclusive", { signal: control.signal });
    const behind = holdRoot(one, "shared", () => "shared");
    control.abort();
    await expect(exclusive).rejects.toMatchObject({ code: "ABORTED" });
    expect(await behind).toBe("shared");
  });

  it("gives an error for a limit that is not a number of milliseconds", async () => {
    for (const waitMs of [-1, Number.NaN]) await expect(holdRoot(one, "shared", () => "work", { waitMs })).rejects.toThrow(RangeError);
  });

  it("comes for a confined procedure of another package too", async () => {
    const procedure = defineProcedure({
      path: ["test", "touch"],
      input: outputSchema<{ path: string }>(),
      output: outputSchema<string>(),
      metadata: { description: "A test procedure", effects: { reads: ["fs"], writes: ["fs"] }, fsRoot: { paths: ["path"] } },
      handler: async () => "done",
    });
    const registry = createRegistry(defineModule("test", [procedure]), defineModule("core", coreProcedures));
    confineToRoot(registry, one, { waitMs: 0 });
    const call = async (): Promise<unknown> => outputValue(await invokePath(["test", "touch"], { path: "a" }, { registry }));
    expect(await call()).toBe("done");
    const end = await take(one, "shared");
    await expect(call()).rejects.toMatchObject({ code: "TIMEOUT" });
    await end();
    expect(await call()).toBe("done");
  });
});

describe("two loaded copies of the package", () => {
  it("share one lock for the roots", async () => {
    vi.resetModules();
    const copy = (await import("./root.js")).holdRoot;
    expect(copy).not.toBe(holdRoot);
    const end = await take(one, "exclusive", copy);
    expect(await isFree(one, "shared")).toBe(false);
    await end();
    expect(await isFree(one, "shared")).toBe(true);
    // A nested call of the other copy starts in the hold of its caller
    expect(await holdRoot(one, "exclusive", () => isFree(one, "exclusive", copy))).toBe(true);
  });

  it("share the keys of the locks and the paths of the edits", async () => {
    const first = await import("./files/index.js");
    vi.resetModules();
    const second = await import("./files/index.js");
    expect(second.withLock).not.toBe(first.withLock);
    const order: string[] = [];
    let end!: () => void;
    const held = first.withLock("key", async () => {
      await new Promise<void>((resolve) => (end = resolve));
      order.push("first");
    });
    const next = second.withLock("key", async () => void order.push("second"));
    await vi.waitFor(() => expect(end).toBeDefined());
    end();
    await Promise.all([held, next]);
    expect(order).toEqual(["first", "second"]);
  });
});

describe("the telemetry of a wait", () => {
  const capture = captureTelemetry();
  let unregister: () => void;
  beforeAll(() => {
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  it("has the outcome and the mode of each wait, and no path", async () => {
    await capture.reset();
    await holdRoot(one, "shared", () => "no wait");
    const end = await take(one, "exclusive");
    await isFree(one, "shared");
    await expect(holdRoot(one, "shared", () => "work", { waitMs: 1 })).rejects.toMatchObject({ code: "TIMEOUT" });
    const behind = holdRoot(one, "exclusive", () => "work");
    await end();
    await behind;
    const spans = (await capture.spans()).filter((span) => span.name === "root_hold.wait");
    expect(spans.map((span) => [span.attributes[ROOT_HOLD_ATTRIBUTES.outcome], span.attributes[ROOT_HOLD_ATTRIBUTES.mode]])).toEqual([
      ["timeout", "shared"],
      ["held", "exclusive"],
    ]);
    expect(JSON.stringify(spans.map((span) => span.attributes))).not.toContain(base);
    const points = (await capture.metricPoints()).filter((point) => point.name === ROOT_HOLD_WAIT);
    const outcomes = points.map((point) => String(point.attributes[ROOT_HOLD_ATTRIBUTES.outcome]));
    expect([...new Set(outcomes)].sort()).toEqual(["held", "timeout"]);
    expect(JSON.stringify(points.map((point) => point.attributes))).not.toContain(base);
  });
});
