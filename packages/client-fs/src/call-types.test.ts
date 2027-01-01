/**
 * The public types of the calls, and the strict inputs. The type check of the tests examines this file too:
 * each `@ts-expect-error` line must have an error.
 */

import { describe, expect, expectTypeOf, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as z from "zod";
import { createProcedure, createRegistry, invokeProcedure, pathToKey, type ProcedureContext } from "@procedures/client";
import * as types from "./call-types.js";
import type { FsCalls, FsClient, FsInputAt, FsMissingFileOutput, FsOutputAt, FsReadInput, FsReadOutput } from "./call-types.js";
import { fsModule } from "./module.js";

/** A valid input of each procedure. The type holds each key of `FsCalls`, so a new procedure needs a line here. */
const INPUTS: { readonly [Key in keyof FsCalls]: FsCalls[Key]["input"] } = {
  "fs.read": { path: "a" },
  "fs.write": { path: "a", content: "" },
  "fs.exists": { path: "a" },
  "fs.mkdir": { path: "a" },
  "fs.rm": { path: "a" },
  "fs.readdir": { path: "a" },
  "fs.stat": { path: "a" },
  "fs.copy": { src: "a", dest: "b" },
  "fs.move": { src: "a", dest: "b" },
  "fs.glob": { pattern: "*" },
  "fs.read.json": { path: "a" },
  "fs.write.json": { path: "a", value: 1 },
  "fs.hash": { path: "a" },
  "fs.temp": {},
  "fs.watch": { path: "a" },
};

describe("the strict inputs", () => {
  it.each(Object.entries(INPUTS))("%s refuses an unknown field, and names it", async (key, input) => {
    const procedure = fsModule.procedures.find((one) => pathToKey(one.path) === key)!;
    const schema = procedure.input as unknown as { safeParse(value: unknown): { success: boolean } };
    expect(schema.safeParse(input).success).toBe(true);
    // The handler of the package does not run here, so the call touches no file
    const call = async (): Promise<unknown> => invokeProcedure({ ...procedure, handler: () => "the handler ran" } as never, { ...input, overwite: true });
    await expect(call()).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringContaining('"overwite"') });
  });
});

describe("the entry of types", () => {
  it("has each procedure of the module, and the schemas of its input and its output", () => {
    const schemas = new Set<unknown>(Object.values(types));
    expect(fsModule.procedures.map((procedure) => pathToKey(procedure.path)).sort()).toEqual(Object.keys(INPUTS).sort());
    for (const { path, input, output } of fsModule.procedures) {
      expect(schemas.has(input), `the input of ${pathToKey(path)}`).toBe(true);
      expect(schemas.has(output), `the output of ${pathToKey(path)}`).toBe(true);
    }
    for (const name of Object.keys(types)) expect(name).toMatch(/^Fs/);
  });

  it("gives the types of the input and the output at a path", () => {
    expectTypeOf<FsInputAt<["fs", "read"]>>().toEqualTypeOf<FsReadInput>();
    expectTypeOf<FsOutputAt<["fs", "read"]>>().toEqualTypeOf<FsReadOutput | FsMissingFileOutput>();
    expectTypeOf<FsOutputAt<["fs", "read", "json"]>["data"]>().toEqualTypeOf<unknown>();
  });

  it("types the client of a context with no cast", async () => {
    const folder = mkdtempSync(join(tmpdir(), "client-fs-types-"));
    try {
      const path = join(folder, "a.txt");
      writeFileSync(path, "abc");
      // The client that a handler of another package gets
      let client: ProcedureContext["client"] | undefined;
      const caller = createProcedure()
        .path(["test", "caller"])
        .input(z.object({}))
        .output(z.null())
        .handler(async (_input, ctx) => {
          client = ctx.client;
          return null;
        })
        .build();
      await invokeProcedure(caller, {}, { registry: createRegistry(fsModule) });
      const files: FsClient = client!;

      const present = await files.call(["fs", "read"], { path });
      expectTypeOf(present.content).toEqualTypeOf<string>();
      expect(present.content).toBe("abc");
      const missing = await files.call(["fs", "read"], { path: join(folder, "none"), allowMissing: true });
      expectTypeOf(missing.content).toEqualTypeOf<string | null>();
      expect(missing.content).toBeNull();
      const { matches } = await files.call(["fs", "glob"], { pattern: "*", cwd: folder });
      expectTypeOf(matches).toEqualTypeOf<string[]>();
      expect(matches).toEqual(["a.txt"]);

      // @ts-expect-error: an unknown field does not compile, and the call refuses it
      await expect(files.call(["fs", "stat"], { path, overwite: true })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
      // @ts-expect-error: a path that is no file procedure does not compile
      await expect(files.call(["fs", "reed"], { path })).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
