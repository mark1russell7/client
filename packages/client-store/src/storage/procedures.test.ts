/**
 * procedure.register reports only what it did (deep dive CORE-16, DATA-10). With `persist` and
 * no synced registry it fails with NOT_CONFIGURED, and it never stores a procedure with no
 * handler. The procedures of the program store have their own tests
 * (../program-store/procedures.test.ts).
 */

import { describe, it, expect, afterEach } from "vitest";
import { InMemoryStorage } from "@procedures/collections";
import { PROCEDURE_REGISTRY, invokeProcedure, outputValue } from "@procedures/client";
import type { AnyProcedure, ProcedurePath } from "@procedures/client";
import { procedureRegisterProcedure } from "./procedures.js";
import { SyncedProcedureRegistry, getProcedureStore } from "./synced-registry.js";
import type { HandlerLoader, SerializedProcedure } from "./types.js";

async function run(procedure: AnyProcedure, input: unknown): Promise<any> {
  return outputValue(await invokeProcedure(procedure, input));
}

const added: ProcedurePath[] = [];
afterEach(() => {
  for (const path of added.splice(0)) PROCEDURE_REGISTRY.unregister(path);
});

describe("procedure.register without a synced registry", () => {
  it("fails with NOT_CONFIGURED for persist, and registers nothing", async () => {
    expect(getProcedureStore(PROCEDURE_REGISTRY)).toBeUndefined();
    await expect(
      run(procedureRegisterProcedure, { path: ["cb16", "persisted"], persist: true, handlerRef: { module: "m", export: "e" } })
    ).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(PROCEDURE_REGISTRY.has(["cb16", "persisted"])).toBe(false);
  });

  it("with no persist declares a procedure with no handler, and says so", async () => {
    added.push(["cb16", "declared"]);
    const result = await run(procedureRegisterProcedure, { path: ["cb16", "declared"] });
    expect(result).toMatchObject({ success: true, hasHandler: false });
    expect(PROCEDURE_REGISTRY.get(["cb16", "declared"])?.handler).toBeUndefined();
  });
});

describe("the input of procedure.register", () => {
  it("is checked: a wrong input is a VALIDATION_ERROR that names the field", async () => {
    for (const input of [{}, { path: [] }, { path: "a.b" }, { path: ["a"], handlerRef: { module: "m" } }, { path: ["a"], persist: "yes" }]) {
      await expect(run(procedureRegisterProcedure, input), JSON.stringify(input)).rejects.toMatchObject({
        code: "VALIDATION_ERROR",
        message: expect.stringMatching(/path|handlerRef|persist/),
      });
    }
  });

  it("says that a handlerRef without a loader is not used", async () => {
    added.push(["cb16", "noloader"]);
    const result = await run(procedureRegisterProcedure, { path: ["cb16", "noloader"], handlerRef: { module: "m", export: "e" } });
    expect(result).toMatchObject({ success: true, hasHandler: false, message: expect.stringContaining("The handlerRef m#e is not used") });
  });
});

describe("procedure.register with a synced registry", () => {
  const loader: HandlerLoader = {
    load: async (ref) => (ref.module === "@cb16/handlers" ? async () => `loaded ${ref.export}` : undefined),
  };

  it("gives one answer for a path that has a procedure, with persist and without it, and loads no handler", async () => {
    let loads = 0;
    const store = new SyncedProcedureRegistry(PROCEDURE_REGISTRY, new InMemoryStorage<SerializedProcedure>(), {
      handlerLoader: { load: async () => (loads++, async () => "x") },
    });
    try {
      added.push(["cb16", "twice"]);
      await run(procedureRegisterProcedure, { path: ["cb16", "twice"] });
      for (const persist of [true, false]) {
        const input = { path: ["cb16", "twice"], persist, handlerRef: { module: "m", export: "e" } };
        expect(await run(procedureRegisterProcedure, input)).toEqual({
          success: false,
          message: "Procedure already registered at path: cb16.twice",
          path: ["cb16", "twice"],
          hasHandler: false,
        });
      }
      expect(loads).toBe(0);
    } finally {
      await store.close();
    }
  });

  it("does not take a claim of the caller about a handler: its effects stay undeclared", async () => {
    const storage = new InMemoryStorage<SerializedProcedure>();
    const store = new SyncedProcedureRegistry(PROCEDURE_REGISTRY, storage, { handlerLoader: loader });
    try {
      const metadata = { description: "mine", effects: { reads: [], writes: [] }, calls: [], fsRoot: {} };
      for (const persist of [true, false]) {
        const path = ["cb16", `claim${persist}`];
        added.push(path);
        const handlerRef = { module: "@cb16/handlers", export: "z" };
        expect(await run(procedureRegisterProcedure, { path, metadata, persist, handlerRef })).toMatchObject({ hasHandler: true });
        expect(PROCEDURE_REGISTRY.get(path)?.metadata).toEqual({ description: "mine" });
      }
      expect((await storage.get("cb16.claimtrue"))?.metadata).toEqual({ description: "mine" });
      // A declaration has no handler here: the host of its handler examines the call
      const path = ["cb16", "declared"];
      added.push(path);
      await run(procedureRegisterProcedure, { path, metadata });
      expect(PROCEDURE_REGISTRY.get(path)?.metadata).toMatchObject({ effects: { reads: [], writes: [] } });
      const refused = { path: ["cb16", "refused"], handlerRef: { module: "@other/handlers", export: "z" } };
      added.push(refused.path);
      expect(await run(procedureRegisterProcedure, refused)).toMatchObject({ hasHandler: false, message: expect.stringContaining("@other/handlers#z gave no handler") });
    } finally {
      await store.close();
    }
  });

  it("stores a procedure only with a handler that the loader allows", async () => {
    const store = new SyncedProcedureRegistry(PROCEDURE_REGISTRY, new InMemoryStorage<SerializedProcedure>(), {
      writeStrategy: "write-back",
      handlerLoader: loader,
    });
    try {
      added.push(["cb16", "persisted"]);
      await expect(run(procedureRegisterProcedure, { path: ["cb16", "nohandler"], persist: true })).rejects.toMatchObject({
        code: "NO_HANDLER",
      });
      expect(PROCEDURE_REGISTRY.has(["cb16", "nohandler"])).toBe(false);

      const result = await run(procedureRegisterProcedure, {
        path: ["cb16", "persisted"],
        persist: true,
        handlerRef: { module: "@cb16/handlers", export: "z" },
      });
      expect(result).toMatchObject({ success: true, hasHandler: true });
      await store.flushPending();
      expect(await store.getAdapter().has(["cb16", "persisted"])).toBe(true);
      expect(await outputValue(await invokeProcedure(PROCEDURE_REGISTRY.get(["cb16", "persisted"])!, {}))).toBe("loaded z");
    } finally {
      await store.close();
    }
    expect(getProcedureStore(PROCEDURE_REGISTRY)).toBeUndefined();
  });
});
