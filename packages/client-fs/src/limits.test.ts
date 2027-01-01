/**
 * The limits of a host: the smaller of the limit of the host and the limit of the caller applies.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, invokeProcedure, outputValue, type ProcedureRegistry } from "@procedures/client";
import { confineFsProcedures, confineToRoot, createFsModule, fsModule, type FsLimits } from "./module.js";

let root: string;

beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-host-limits-")));
  writeFileSync(join(root, "ten.txt"), "0123456789");
  writeFileSync(join(root, "ten.json"), "[1,2,3,45]");
  mkdirSync(join(root, "sub"));
  for (const name of ["a", "b", "c"]) writeFileSync(join(root, "sub", name), "");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** The ways in which a host sets its limits. */
const HOSTS: [string, (limits: FsLimits) => ProcedureRegistry][] = [
  ["createFsModule() with no root", (limits) => createRegistry(createFsModule({ limits }))],
  ["createFsModule() with a root", (limits) => createRegistry(createFsModule({ root, limits }))],
  ["confineToRoot()", (limits) => confined(confineToRoot, limits)],
  ["confineFsProcedures()", (limits) => confined(confineFsProcedures, limits)],
];

/** A registry whose procedures get the root and the limits after its start. */
function confined(confine: typeof confineToRoot | typeof confineFsProcedures, limits: FsLimits): ProcedureRegistry {
  const registry = createRegistry(fsModule);
  confine(registry, root, { limits });
  return registry;
}

/** This function calls a procedure of a registry: with the defaults of its input schema, as each caller does. */
async function call(registry: ProcedureRegistry, path: string, input: object): Promise<unknown> {
  return outputValue(await invokeProcedure(registry.get(path.split("."))!, input));
}

describe.each(HOSTS)("the limits of a host, by %s", (_name, registryOf) => {
  const caller = (limits: FsLimits) => {
    const registry = registryOf(limits);
    return (path: string, input: object): Promise<unknown> => call(registry, path, input);
  };
  const at = (name: string): string => join(root, name);

  it.each([
    ["fs.read", "readBytes", "ten.txt", "maxBytes", "ERR_FS_FILE_TOO_LARGE"],
    ["fs.read.json", "readBytes", "ten.json", "maxBytes", "ERR_FS_FILE_TOO_LARGE"],
    ["fs.hash", "hashBytes", "ten.txt", "maxBytes", "ERR_FS_FILE_TOO_LARGE"],
    ["fs.readdir", "entries", "sub", "maxEntries", "ERR_FS_TOO_MANY_ENTRIES"],
  ] as const)("%s takes the smaller of the limit of the host and the limit of the caller", async (path, limit, name, field, code) => {
    const size = limit === "entries" ? 3 : 10;
    const input = { path: at(name) };
    // The limit of the host holds against a large limit of the caller, and with none
    for (const more of [{}, { [field]: 2 ** 50 }]) await expect(caller({ [limit]: size - 1 })(path, { ...input, ...more })).rejects.toMatchObject({ code });
    // The smaller limit of the caller holds too
    await expect(caller({ [limit]: size })(path, { ...input, [field]: size - 1 })).rejects.toMatchObject({ code });
    await expect(caller({})(path, { ...input, [field]: size - 1 })).rejects.toMatchObject({ code });
    // Each limit is the last count that passes
    await expect(caller({ [limit]: size })(path, { ...input, [field]: 2 ** 50 })).resolves.toBeDefined();
    await expect(caller({ [limit]: 2 ** 50 })(path, { ...input, [field]: size })).resolves.toBeDefined();
  });

  it("fs.glob takes the smaller limit for its matches", async () => {
    const input = { pattern: "*", cwd: at("sub") };
    await expect(caller({ entries: 2 })("fs.glob", { ...input, maxEntries: 9 })).rejects.toThrow("more than 2 entries");
    await expect(caller({ entries: 9 })("fs.glob", { ...input, maxEntries: 2 })).rejects.toThrow("more than 2 entries");
    expect(await caller({ entries: 3 })("fs.glob", input)).toMatchObject({ matches: ["a", "b", "c"] });
    // Only the matches count
    expect(await caller({ entries: 1 })("fs.glob", { ...input, pattern: "{a,x}" })).toMatchObject({ matches: ["a"] });
  });

  it("keeps the default of a read when the host permits more", async () => {
    writeFileSync(at("large.txt"), Buffer.alloc(16 * 1024 * 1024 + 1));
    await expect(caller({ readBytes: 2 ** 30 })("fs.read", { path: at("large.txt") })).rejects.toThrow("more than 16777216 bytes");
  });

  it("refuses a write over the limit, and the file does not change", async () => {
    const write = caller({ writeBytes: 4 });
    for (const mode of ["write", "append", "create"]) await expect(write("fs.write", { path: at("new.txt"), content: "12345", mode })).rejects.toMatchObject({ code: "ERR_FS_CONTENT_TOO_LARGE" });
    expect(existsSync(at("new.txt"))).toBe(false);
    // The count is the bytes of the file, and not the letters of the input
    await expect(write("fs.write", { path: at("ten.txt"), content: "\u00e9\u00e9\u00e9" })).rejects.toThrow("6 bytes");
    expect(readFileSync(at("ten.txt"), "utf8")).toBe("0123456789");
    expect(await write("fs.write", { path: at("new.txt"), content: "AAECAw==", encoding: "base64" })).toMatchObject({ bytesWritten: 4 });
    // With the line break, [10] has five bytes
    await expect(write("fs.write.json", { path: at("new.json"), value: 1234 })).rejects.toThrow("5 bytes");
    expect(await write("fs.write.json", { path: at("new.json"), value: 123 })).toMatchObject({ bytesWritten: 4 });
  });

  it("gives the same error with and without a limit for a value with no JSON form", async () => {
    for (const value of [() => 1, Symbol("x"), { toJSON: () => undefined }]) {
      const errorOf = (limits: FsLimits): Promise<unknown> => caller(limits)("fs.write.json", { path: at("none.json"), value }).then(() => "no error", (error: Error) => error.message);
      expect(await errorOf({ writeBytes: 4 })).toBe(await errorOf({}));
      expect(await errorOf({ writeBytes: 4 })).not.toContain("argument must be of type string");
    }
    expect(existsSync(at("none.json"))).toBe(false);
  });
});

describe("the limits that a host gives", () => {
  it.each([{ readBytes: -1 }, { hashBytes: Number.NaN }, { writeBytes: 1.5 }, { entries: Number.POSITIVE_INFINITY }, { readbytes: 1 }])("refuses a limit that is not a count: %j", (limits) => {
    expect(() => createFsModule({ limits: limits as FsLimits })).toThrow(TypeError);
    expect(() => confineToRoot(createRegistry(fsModule), root, { limits: limits as FsLimits })).toThrow(TypeError);
  });

  it("gives the module itself with no options, and a later change of the limits has no effect", async () => {
    expect(createFsModule()).toBe(fsModule);
    const limits = { readBytes: 1 };
    const registry = createRegistry(createFsModule({ limits }));
    limits.readBytes = 100;
    await expect(call(registry, "fs.read", { path: join(root, "ten.txt") })).rejects.toThrow("more than 1 bytes");
  });
});
