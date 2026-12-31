/**
 * The stop of each file procedure (`stop.ts`). The slow file system of these tests is a fake: each
 * function of `node:fs/promises` waits for a latch, so no test waits for a real time.
 *
 * - Each procedure ends at the abort of its signal, with a root and without one.
 * - After the stop, no new operation starts, and the hold of the root stays until the started one ends.
 * - A procedure with no row makes the first test fail.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { invokePath, coreProcedures, createRegistry, defineModule, pathToKey, type AnyProcedure } from "@procedures/client";
import { HANDLER_NAMES, rootedHandlers, type FsHandlers } from "./handlers.js";
import { createFsModule, fsModule } from "./module.js";
import { statOf } from "./procedures/fs/stat.js";

/** The gate of the fake file system. Each call of a function waits for the result of `before`, and its result waits for `after`. */
const gate = vi.hoisted(() => ({ before: undefined as ((name: string, path: string) => Promise<void> | undefined) | undefined, after: undefined as ((name: string) => void) | undefined, calls: [] as string[] }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const slow = Object.entries(actual).map(([name, value]) => {
    if (typeof value !== "function") return [name, value];
    const start = value as (...values: unknown[]) => unknown;
    if (name === "glob") {
      const glob = async function* (...values: unknown[]): AsyncGenerator<unknown> {
        await gate.before?.(name, String(values[0]));
        yield* start(...values) as AsyncIterable<unknown>;
      };
      return [name, glob];
    }
    return [
      name,
      async (...values: unknown[]) => {
        gate.calls.push(name);
        await gate.before?.(name, String(values[0]));
        const result = await start(...values);
        gate.after?.(name);
        return result;
      },
    ];
  });
  return Object.fromEntries(slow) as object;
});

vi.mock("@mark1russell7/files/atomic", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mark1russell7/files/atomic")>();
  const writeFileAtomic = async (...values: Parameters<typeof actual.writeFileAtomic>): Promise<void> => {
    await gate.before?.("writeFileAtomic", String(values[0]));
    await actual.writeFileAtomic(...values);
  };
  return { ...actual, writeFileAtomic };
});

let base: string;
let root: string;

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-stop-")));
  root = join(base, "root");
  for (const folder of [root, join(base, "second"), join(root, "sub")]) mkdirSync(folder);
  writeFileSync(join(root, "a.json"), "{}");
  writeFileSync(join(base, "second", "a.json"), "{}");
  gate.calls = [];
});

afterEach(() => {
  gate.before = undefined;
  gate.after = undefined;
  rmSync(base, { recursive: true, force: true });
});

/** The input of each procedure, by its key. The paths are absolute, so they are the same with and without a root. */
const INPUTS: Record<string, () => object> = {
  "fs.read": () => ({ path: join(root, "a.json"), encoding: "utf8" }),
  "fs.read.json": () => ({ path: join(root, "a.json") }),
  "fs.hash": () => ({ path: join(root, "a.json") }),
  "fs.stat": () => ({ path: join(root, "a.json") }),
  "fs.exists": () => ({ path: join(root, "a.json") }),
  "fs.readdir": () => ({ path: root, recursive: true, includeStats: true }),
  "fs.watch": () => ({ path: root }),
  "fs.glob": () => ({ pattern: "**/*", cwd: root }),
  "fs.write": () => ({ path: join(root, "new.txt"), content: "x", encoding: "utf8", mode: "write" }),
  "fs.write.json": () => ({ path: join(root, "new.json"), value: 1 }),
  "fs.mkdir": () => ({ path: join(root, "new"), recursive: true }),
  "fs.rm": () => ({ path: join(root, "sub"), recursive: true, force: true }),
  "fs.copy": () => ({ src: join(root, "sub"), dest: join(root, "new"), recursive: true, overwrite: false }),
  "fs.move": () => ({ src: join(root, "sub"), dest: join(root, "new"), overwrite: false }),
  "fs.temp": () => ({}),
};

/** This function starts the handler of a procedure and gives its end. A stream gives its first item. */
async function start(procedures: readonly AnyProcedure[], key: string, signal?: AbortSignal): Promise<unknown> {
  const procedure = procedures.find((one) => pathToKey(one.path) === key)!;
  const handler = procedure.handler as unknown as (input: object, ctx: { signal?: AbortSignal | undefined }) => unknown;
  const result = handler(INPUTS[key]!(), { signal });
  if (key !== "fs.watch") return result;
  const first = await (result as AsyncGenerator<unknown>).next();
  return first.done === true ? "ended" : first.value;
}

/** A promise that a test opens. */
function latch(): { wait: Promise<void>; open: () => void } {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { wait, open };
}

/** The turns of the event loop that let the started work go on. */
async function turns(): Promise<void> {
  for (let turn = 0; turn < 20; turn++) await new Promise<void>((resolve) => setImmediate(resolve));
}

const never = (): Promise<void> => new Promise<void>(() => undefined);

describe("the stop of each procedure", () => {
  it("has a row for each procedure of the module", () => {
    expect(Object.keys(INPUTS).sort()).toEqual(Object.keys(HANDLER_NAMES).sort());
    expect(Object.keys(INPUTS).sort()).toEqual(fsModule.procedures.map((procedure) => pathToKey(procedure.path)).sort());
  });

  for (const kind of ["without a root", "with a root"] as const) {
    const procedures = (): readonly AnyProcedure[] => (kind === "with a root" ? createFsModule({ root }).procedures : fsModule.procedures);

    it.each(Object.keys(INPUTS))(`${kind}, a slow file system does not stop the end of %s at an abort`, async (key) => {
      gate.before = never;
      const control = new AbortController();
      const end = start(procedures(), key, control.signal);
      const settled = vi.fn();
      end.then(settled, settled);
      await turns();
      expect(settled).not.toHaveBeenCalled();
      control.abort();
      // A stream has no answer, so its abort is a normal end
      if (key === "fs.watch") expect(await end).toBe("ended");
      else await expect(end).rejects.toMatchObject({ code: "ABORTED" });
    });

    it.each(Object.keys(INPUTS))(`${kind}, %s starts no operation for a signal that has already stopped`, async (key) => {
      const before = readdirSync(root);
      const end = start(procedures(), key, AbortSignal.abort());
      if (key === "fs.watch") expect(await end).toBe("ended");
      else await expect(end).rejects.toMatchObject({ code: "ABORTED" });
      expect(gate.calls).toEqual([]);
      expect(readdirSync(root)).toEqual(before);
    });
  }

  it("gives the code TIMEOUT for a signal that stopped at a time limit", async () => {
    gate.before = never;
    const control = new AbortController();
    const end = start(fsModule.procedures, "fs.stat", control.signal);
    control.abort(new DOMException("the limit", "TimeoutError"));
    await expect(end).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("gets the signal of a call of the registry", async () => {
    gate.before = never;
    const registry = createRegistry(createFsModule({ root }), defineModule("core", coreProcedures));
    const control = new AbortController();
    const end = invokePath(["fs", "stat"], { path: "a.json" }, { registry, signal: control.signal });
    await turns();
    control.abort();
    await expect(end).rejects.toMatchObject({ code: "ABORTED" });
  });
});

describe("a call that is slow in one root", () => {
  let handlers: FsHandlers;
  beforeEach(() => {
    handlers = rootedHandlers(root, { waitMs: 0 });
  });

  it("does not stop the calls of another root", async () => {
    // The copy has the exclusive hold of its root, and it never ends
    gate.before = (name) => (name === "mkdir" ? never() : undefined);
    void handlers.copy({ src: "sub", dest: "new", recursive: true, overwrite: false });
    await turns();
    const second = rootedHandlers(join(base, "second"), { waitMs: 0 });
    expect(await second.read({ path: "a.json", encoding: "utf8" })).toMatchObject({ content: "{}" });
    expect(await second.move({ src: "a.json", dest: "b.json", overwrite: false })).toBeDefined();
    await expect(handlers.read({ path: "a.json", encoding: "utf8" })).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("keeps its hold after an abort until its operation ends", async () => {
    const copying = latch();
    gate.before = (name) => (name === "mkdir" ? copying.wait : undefined);
    const control = new AbortController();
    const end = handlers.copy({ src: "sub", dest: "new", recursive: true, overwrite: false }, { signal: control.signal });
    await turns();
    control.abort();
    await expect(end).rejects.toMatchObject({ code: "ABORTED" });
    await expect(handlers.stat({ path: "a.json" })).rejects.toMatchObject({ code: "TIMEOUT" });
    copying.open();
    await vi.waitFor(async () => expect(await handlers.stat({ path: "a.json" })).toMatchObject({ type: "file" }));
  });
});

describe.skipIf(process.platform === "win32")("a pipe that comes after the first look at a file", () => {
  it("does not stop the read: the second look refuses it", async () => {
    const path = join(root, "a.json");
    gate.after = (name) => {
      if (name !== "stat") return;
      gate.after = undefined;
      rmSync(path);
      execFileSync("mkfifo", [path]);
    };
    await expect(rootedHandlers(root).read({ path, encoding: "utf8" })).rejects.toMatchObject({ code: "ERR_FS_NOT_A_FILE" });
  });
});

describe("the work of a stopped call", () => {
  /** This function stops a call in its first operation of one name, lets the operation end, and waits for the end of the work. */
  async function stopIn(name: string, call: (signal: AbortSignal) => Promise<unknown>): Promise<void> {
    const slow = latch();
    const reached = latch();
    gate.before = (called) => {
      if (called !== name) return undefined;
      reached.open();
      return slow.wait;
    };
    const control = new AbortController();
    const end = call(control.signal);
    end.catch(() => undefined);
    await reached.wait;
    control.abort();
    await expect(end).rejects.toMatchObject({ code: "ABORTED" });
    slow.open();
    // The exclusive hold of the same root starts after the end of the work
    await rootedHandlers(root).move({ src: "a.json", dest: "b.json", overwrite: false });
  }

  it("does not remove the other files of a folder", async () => {
    for (let file = 0; file < 200; file++) writeFileSync(join(root, "sub", `${file}.txt`), "x");
    await stopIn("rm", (signal) => rootedHandlers(root).rm({ path: "sub", recursive: true, force: false }, { signal }));
    expect(readdirSync(join(root, "sub")).length).toBeGreaterThan(100);
  });

  it("removes each file of a folder when no stop comes", async () => {
    mkdirSync(join(root, "sub", "deep"));
    for (let file = 0; file < 70; file++) writeFileSync(join(root, "sub", "deep", `${file}.txt`), "x");
    await rootedHandlers(root).rm({ path: "sub", recursive: true, force: false }, { signal: new AbortController().signal });
    expect(existsSync(join(root, "sub"))).toBe(false);
    expect(existsSync(join(root, "a.json"))).toBe(true);
  });

  it("does not start a move after the check of its paths", async () => {
    await stopIn("realpath", (signal) => rootedHandlers(root).move({ src: "sub", dest: "new", overwrite: true }, { signal }));
    expect(readdirSync(root).sort()).toEqual(["b.json", "sub"]);
  });

  it("does not copy the other entries of a folder, and leaves no part", async () => {
    for (const name of ["a.txt", "b.txt"]) writeFileSync(join(root, "sub", name), "x");
    await stopIn("copyFile", (signal) => rootedHandlers(root).copy({ src: "sub", dest: "new", recursive: true, overwrite: false }, { signal }));
    expect(gate.calls.filter((name) => name === "copyFile")).toHaveLength(1);
    // The part of the copy goes away too
    expect(readdirSync(root).sort()).toEqual(["b.json", "sub"]);
  });

  it("leaves no temporary folder that has no owner", async () => {
    await stopIn("mkdtemp", (signal) => rootedHandlers(root).temp({}, { signal }));
    expect(readdirSync(join(root, ".tmp"))).toEqual([]);
  });

  it("opens no file after the check of its path", async () => {
    const control = new AbortController();
    // The first check reads the root, and the second one reads the path
    let checks = 0;
    gate.after = (name) => {
      if (name === "realpath" && ++checks === 2) control.abort();
    };
    await expect(rootedHandlers(root).read({ path: "a.json", encoding: "utf8" }, { signal: control.signal })).rejects.toMatchObject({ code: "ABORTED" });
    await rootedHandlers(root).move({ src: "sub", dest: "new", overwrite: false });
    expect(checks).toBeGreaterThan(2);
    expect(gate.calls).not.toContain("open");
  });

  it("writes no file", async () => {
    await stopIn("stat", (signal) => rootedHandlers(root).write({ path: "new.txt", content: "x", encoding: "utf8", mode: "write" }, { signal }));
    expect(existsSync(join(root, "new.txt"))).toBe(false);
  });

  it("reads no stats of the other entries of a folder", async () => {
    for (let file = 0; file < 20; file++) writeFileSync(join(root, "sub", `${file}.txt`), "x");
    await stopIn("stat", (signal) => rootedHandlers(root).readdir({ path: "sub", recursive: false, includeStats: true }, { signal }));
    expect(gate.calls.filter((name) => name === "stat").length).toBeLessThan(3);
    expect(await statOf(join(root, "sub"))).toMatchObject({ type: "directory" });
  });
});
