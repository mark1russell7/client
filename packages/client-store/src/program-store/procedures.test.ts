/**
 * The procedures of the program store (roadmap 3.2). The main case: a program of
 * procedure.define goes to a file, the process "restarts" (a new registry and a new store on the
 * same file), procedure.load defines it again, and the call gives the same result.
 */

import { describe, it, expect, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  Client,
  ProcedureRegistry,
  allCoreProcedures,
  isDataDriven,
  metaProcedures,
  runtimeProgramOf,
} from "@procedures/client";
import { InMemoryStorage } from "@procedures/collections";
import { programStoreProcedures } from "./procedures.js";
import { attachProgramStore, getProgramStore } from "./attach.js";
import { FileProgramStore } from "./file.js";
import { MemoryProgramStore } from "./memory.js";
import { CollectionProgramStore } from "./collection.js";
import { storedProgramVersion, type ProgramStore, type StoredProgram } from "./types.js";

interface SyncResult {
  pushed: number;
  pulled: number;
  conflicts: Array<{ path: string[]; reason: string }>;
}

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

/** A process: a registry with the core, the meta-procedures and the store procedures, and a client on it. */
function startProcess(store?: ProgramStore): { client: Client; registry: ProcedureRegistry } {
  const registry = new ProcedureRegistry();
  for (const procedure of [...allCoreProcedures, ...metaProcedures, ...programStoreProcedures]) registry.register(procedure);
  if (store) attachProgramStore(registry, store);
  const transport = { send: async function* () {} } as unknown as ConstructorParameters<typeof Client>[0];
  return { client: new Client(transport).useRegistry(registry), registry };
}

const add = (a: unknown, b: unknown) => ({ $proc: ["client", "add"], input: { a, b } });

async function define(client: Client, path: string[], aggregation: unknown, metadata?: Record<string, unknown>) {
  await client.exec({ $proc: ["procedure", "define"], input: { path, aggregation, ...(metadata ? { metadata } : {}) } });
}

describe("the program store procedures", () => {
  it("define, store, restart, load and call give the same result (a JSON file)", async () => {
    const folder = mkdtempSync(join(tmpdir(), "program-store-"));
    folders.push(folder);
    const file = join(folder, "programs.json");

    // The first process defines a program and stores it
    const first = startProcess(new FileProgramStore(file));
    await define(first.client, ["math", "addTen"], add({ $ref: "input.x" }, 10), { description: "Add ten" });
    expect(await first.client.exec(["math", "addTen"], { x: 5 })).toBe(15);
    expect(await first.client.exec(["procedure", "store"], { path: "math.addTen" })).toMatchObject({
      stored: true,
      path: ["math", "addTen"],
    });

    // A new process on the same file: the procedure is not there until the load
    const second = startProcess(new FileProgramStore(file));
    expect(second.registry.get(["math", "addTen"])).toBeUndefined();
    const loaded = await second.client.exec(["procedure", "load"], { all: true });
    expect(loaded).toMatchObject({ loaded: 1, paths: [["math", "addTen"]], conflicts: [] });

    const procedure = second.registry.get(["math", "addTen"])!;
    expect(await second.client.exec(["math", "addTen"], { x: 5 })).toBe(15);
    expect(procedure.metadata.description).toBe("Add ten");
    // A loaded program is runtime-defined and data-driven: a server with an expose rule limits its calls
    expect(runtimeProgramOf(procedure)).toEqual(add({ $ref: "input.x" }, 10));
    expect(isDataDriven(procedure)).toBe(true);
  });

  it("a loaded program runs as exec() runs it: a root $when does not apply, a list in the root input is a chain (DOC-3)", async () => {
    const store = new MemoryProgramStore();
    const program = {
      $proc: ["client", "identity"],
      input: { value: [add({ $ref: "input.x" }, 1), add(2, 2)] },
      $when: "$never",
    };
    const first = startProcess(store);
    await define(first.client, ["math", "both"], program);
    await first.client.exec(["procedure", "store"], { path: "math.both" });

    const second = startProcess(store);
    await second.client.exec(["procedure", "load"], { all: true });
    const viaStore = await second.client.exec(["math", "both"], { x: 1 });
    const viaExec = await second.client.exec({ ...program, input: { value: [add(1, 1), add(2, 2)] } });
    expect(viaStore).toEqual(viaExec);
    expect(viaStore).toMatchObject({ final: 4 });
  });

  it("fails with NOT_CONFIGURED without a store, and remote status says so", async () => {
    const { client, registry } = startProcess();
    expect(getProgramStore(registry)).toBeUndefined();
    await expect(client.exec(["procedure", "store"], { path: "client.add" })).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    await expect(client.exec(["procedure", "load"], { all: true })).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    await expect(client.exec(["procedure", "sync"], {})).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(await client.exec(["procedure", "remote"], { action: "status" })).toMatchObject({ configured: false });
  });

  it("stores only programs: a code procedure is NOT_A_PROGRAM", async () => {
    const { client } = startProcess(new MemoryProgramStore());
    await expect(client.exec(["procedure", "store"], { path: ["client", "add"] })).rejects.toMatchObject({ code: "NOT_A_PROGRAM" });
    await expect(client.exec(["procedure", "store"], { path: "no.such" })).rejects.toThrow("Procedure not found");
  });

  it("reports a stored program that would replace a code procedure as a conflict, and keeps the code", async () => {
    const store = new MemoryProgramStore();
    await store.put({
      key: "client.add",
      path: ["client", "add"],
      program: add(1, 1),
      storedAt: Date.now(),
    });
    const { client } = startProcess(store);
    const result = await client.exec<{ loaded: number; conflicts: Array<{ reason: string }> }>(["procedure", "load"], { path: "client.add" });
    expect(result.loaded).toBe(0);
    expect(result.conflicts[0]?.reason).toContain("code procedure");
    expect(await client.exec(["client", "add"], { a: 2, b: 3 })).toBe(5);
  });

  it("needs exactly one of path, prefix or all for a load", async () => {
    const { client } = startProcess(new MemoryProgramStore());
    await expect(client.exec(["procedure", "load"], {})).rejects.toThrow("exactly one");
    await expect(client.exec(["procedure", "load"], { all: true, prefix: "a" })).rejects.toThrow("exactly one");
  });

  it("syncs: push writes every program, pull defines the stored ones, both keeps the two different programs of one path", async () => {
    const store = new MemoryProgramStore();
    const first = startProcess(store);
    await define(first.client, ["s", "one"], add(1, { $ref: "input.b" }));
    await define(first.client, ["s", "two"], add(2, { $ref: "input.b" }));
    expect(await first.client.exec(["procedure", "sync"], { direction: "push" })).toMatchObject({ pushed: 2, pulled: 0 });
    expect((await store.list()).map((p) => p.key)).toEqual(["s.one", "s.two"]);

    // The second registry made its own s.one, and it did not load the stored one: the store keeps its program
    const second = startProcess(store);
    await define(second.client, ["s", "one"], add(100, { $ref: "input.b" }));
    const both = await second.client.exec<SyncResult>(["procedure", "sync"], {});
    expect(both).toMatchObject({ pushed: 0, pulled: 1, conflicts: [{ path: ["s", "one"], reason: expect.stringContaining("did not load it") as string }] });
    expect(await second.client.exec(["s", "one"], { b: 1 })).toBe(101);
    expect(await second.client.exec(["s", "two"], { b: 1 })).toBe(3);
    expect((await store.get("s.one"))?.program).toEqual(add(1, { $ref: "input.b" }));

    // procedure.store writes the program of the registry, and the next sync has no conflict
    await second.client.exec(["procedure", "store"], { path: "s.one" });
    expect((await store.get("s.one"))?.program).toEqual(add(100, { $ref: "input.b" }));
    expect(await second.client.exec(["procedure", "sync"], {})).toMatchObject({ pushed: 0, pulled: 0, conflicts: [] });
  });

  it("a load and a sync keep the name and the description of a program, also after a change", async () => {
    const store = new MemoryProgramStore();
    const { client } = startProcess(store);
    await store.put({ key: "r.week", path: ["r", "week"], program: add(1, 1), name: "Weekly", description: "The report of a week", storedAt: 1 });
    await client.exec(["procedure", "load"], { all: true });
    // No change: the sync writes nothing
    const before = await store.get("r.week");
    expect(await client.exec(["procedure", "sync"], {})).toMatchObject({ pushed: 0, conflicts: [] });
    expect(await store.get("r.week")).toEqual(before);

    await client.exec({ $proc: ["procedure", "define"], input: { path: ["r", "week"], aggregation: add(2, 2), replace: true } });
    expect(await client.exec(["procedure", "sync"], {})).toMatchObject({ pushed: 1, conflicts: [] });
    expect(await store.get("r.week")).toMatchObject({ program: add(2, 2), name: "Weekly", description: "The report of a week" });

    await client.exec({ $proc: ["procedure", "define"], input: { path: ["r", "week"], aggregation: add(3, 3), replace: true } });
    await client.exec(["procedure", "store"], { path: "r.week" });
    expect(await store.get("r.week")).toMatchObject({ program: add(3, 3), name: "Weekly", description: "The report of a week" });
  });

  it("a sync keeps a newer program of another host, and gives a conflict", async () => {
    const store = new MemoryProgramStore();
    const record = { key: "s.one", path: ["s", "one"], storedAt: 1 };
    await store.put({ ...record, program: add(10, 0) });
    const hostA = startProcess(store);
    await hostA.client.exec(["procedure", "load"], { all: true });
    await store.put({ ...record, program: add(20, 0) });

    for (const change of [false, true]) {
      if (change) await hostA.client.exec({ $proc: ["procedure", "define"], input: { path: ["s", "one"], aggregation: add(11, 0), replace: true } });
      const result = await hostA.client.exec<SyncResult>(["procedure", "sync"], {});
      expect(result).toMatchObject({ pushed: 0, pulled: 0, conflicts: [{ path: ["s", "one"], reason: expect.stringContaining("newer program") as string }] });
      expect((await store.get("s.one"))?.program).toEqual(add(20, 0));
    }

    // The load takes the newer program. A change after it goes to the store with no conflict
    await hostA.client.exec(["procedure", "load"], { path: "s.one" });
    await hostA.client.exec({ $proc: ["procedure", "define"], input: { path: ["s", "one"], aggregation: add(21, 0), replace: true } });
    expect(await hostA.client.exec(["procedure", "sync"], {})).toMatchObject({ pushed: 1, conflicts: [] });
    expect((await store.get("s.one"))?.program).toEqual(add(21, 0));

    // A program that another host deleted does not come back
    await store.delete("s.one");
    const deleted = await hostA.client.exec<SyncResult>(["procedure", "sync"], {});
    expect(deleted).toMatchObject({ pushed: 0, conflicts: [{ reason: expect.stringContaining("not in the store any more") as string }] });
    expect(await store.list()).toEqual([]);
  });

  it("a write of another host between the read and the write of a sync is a conflict", async () => {
    const store = new MemoryProgramStore();
    const { client } = startProcess(store);
    await define(client, ["s", "one"], add(1, 1));
    const put = store.put.bind(store);
    vi.spyOn(store, "put").mockImplementationOnce(async (record, options) => {
      await put({ ...record, program: add(9, 9) });
      return put(record, options);
    });
    expect(await client.exec(["procedure", "sync"], {})).toMatchObject({
      pushed: 0,
      conflicts: [{ path: ["s", "one"], reason: expect.stringContaining("at the same time") as string }],
    });
    expect((await store.get("s.one"))?.program).toEqual(add(9, 9));
  });

  it("syncs with a collection storage that has no versions", async () => {
    const store = new CollectionProgramStore(new InMemoryStorage<StoredProgram>());
    const { client } = startProcess(store);
    await define(client, ["s", "one"], add(1, 1));
    expect(await client.exec(["procedure", "sync"], {})).toMatchObject({ pushed: 1, conflicts: [] });
    await client.exec({ $proc: ["procedure", "define"], input: { path: ["s", "one"], aggregation: add(2, 2), replace: true } });
    expect(await client.exec(["procedure", "sync"], {})).toMatchObject({ pushed: 1, conflicts: [] });
    expect((await store.get("s.one"))?.program).toEqual(add(2, 2));
  });

  it("a load and a sync name a bad record as a conflict, and procedure.store replaces it", async () => {
    const storage = new InMemoryStorage<StoredProgram>({ versionOf: storedProgramVersion });
    const store = new CollectionProgramStore(storage);
    await store.put({ key: "s.good", path: ["s", "good"], program: add(1, 1), storedAt: 1 });
    await storage.set("s.bad", { key: "s.bad" } as unknown as StoredProgram);
    const { client } = startProcess(store);
    const bad = { path: ["s", "bad"], reason: expect.stringContaining("cannot read") as string };
    for (const input of [{ all: true }, { prefix: "s" }]) {
      expect(await client.exec(["procedure", "load"], input)).toMatchObject({ loaded: 1, conflicts: [bad] });
    }
    await define(client, ["s", "bad"], add(5, 5));
    for (const direction of ["push", "both"]) {
      const result = await client.exec<SyncResult>(["procedure", "sync"], { direction });
      expect(result).toMatchObject({ pushed: 0, conflicts: [bad] });
      expect(result.conflicts).toHaveLength(1);
    }
    await client.exec(["procedure", "store"], { path: "s.bad" });
    expect((await store.get("s.bad"))?.program).toEqual(add(5, 5));
    expect(await client.exec(["procedure", "sync"], {})).toMatchObject({ pushed: 0, conflicts: [] });
  });

  it("a bad record of a path with a dot in a segment keeps that path in the conflict", async () => {
    const storage = new InMemoryStorage<StoredProgram>({ versionOf: storedProgramVersion });
    await storage.set("s.v1%2E0", { key: "s.v1%2E0" } as unknown as StoredProgram);
    const { client } = startProcess(new CollectionProgramStore(storage));
    const result = await client.exec<{ conflicts: unknown[] }>(["procedure", "load"], { all: true });
    expect(result.conflicts).toEqual([{ path: ["s", "v1.0"], reason: expect.stringContaining("cannot read") as string }]);
  });

  it("a second loaded copy of the package sees the attached store", async () => {
    const registry = new ProcedureRegistry();
    const store = new MemoryProgramStore();
    attachProgramStore(registry, store);
    vi.resetModules();
    const copy = await import("./attach.js");
    expect(copy.getProgramStore).not.toBe(getProgramStore);
    expect(copy.getProgramStore(registry)).toBe(store);
    copy.detachProgramStore(registry);
    expect(getProgramStore(registry)).toBeUndefined();
  });

  it("remote: status names the kind; connect and disconnect are not implemented", async () => {
    const { client } = startProcess(new MemoryProgramStore());
    expect(await client.exec(["procedure", "remote"], { action: "status" })).toMatchObject({ configured: true, kind: "memory" });
    await expect(client.exec(["procedure", "remote"], { action: "connect" })).rejects.toMatchObject({ code: "NOT_IMPLEMENTED" });
    await expect(client.exec(["procedure", "remote"], { action: "disconnect" })).rejects.toMatchObject({ code: "NOT_IMPLEMENTED" });
  });
});
