/** The telemetry of the file procedures: no path and no content goes into it, also when a call fails. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, hasPrivateMessage, LocalTransport, pathToMethod } from "@procedures/client";
import { describeCallTelemetry, type CallTelemetryCase } from "@procedures/client/testing";
import { createFsModule, fsModule } from "./module.js";

/** A text of the caller that no telemetry can hold. It is in each path and in the content of each file. */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), `${SECRET}-`));
const at = (...names: string[]): string => join(folder, ...names);
mkdirSync(at("root", "sub"), { recursive: true });
writeFileSync(at("bad.json"), `${SECRET} is not JSON`);
writeFileSync(at("text.txt"), SECRET);
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const runner = { describe, it, beforeAll, afterAll, expect };
const fails = (path: string, input: Record<string, unknown>, error: string): CallTelemetryCase => ({ path: path.split("."), input, error, secret: SECRET });

describeCallTelemetry(runner, {
  name: "@procedures/fs",
  registry: createRegistry(fsModule),
  capture: captureTelemetry(),
  cases: [
    { path: ["fs", "write"], input: { path: at("new.txt"), content: SECRET }, secret: SECRET },
    { path: ["fs", "exists"], input: { path: at("new.txt") }, secret: SECRET, output: (output) => expect(output).toMatchObject({ exists: true }) },
    { path: ["fs", "read"], input: { path: 7 }, error: "VALIDATION_ERROR" },
    fails("fs.read", { path: at("missing") }, "ENOENT"),
    fails("fs.read", { path: at("text.txt"), maxBytes: 1 }, "ERR_FS_FILE_TOO_LARGE"),
    fails("fs.read.json", { path: at("missing") }, "ENOENT"),
    fails("fs.read.json", { path: at("bad.json") }, "ERR_FS_INVALID_JSON"),
    fails("fs.write", { path: at("text.txt"), content: SECRET, mode: "create" }, "EEXIST"),
    fails("fs.write.json", { path: at("text.txt"), value: SECRET, mode: "create" }, "EEXIST"),
    fails("fs.stat", { path: at("missing") }, "ENOENT"),
    fails("fs.exists", { path: at("text.txt", "below", "\0") }, "ERR_INVALID_ARG_VALUE"),
    fails("fs.mkdir", { path: at("text.txt", "below"), recursive: true }, "ENOTDIR"),
    fails("fs.rm", { path: at("missing") }, "ENOENT"),
    fails("fs.temp", { prefix: `${SECRET}/` }, "VALIDATION_ERROR"),
    fails("fs.readdir", { path: at("missing") }, "ENOENT"),
    fails("fs.hash", { path: at("missing") }, "ENOENT"),
    fails("fs.copy", { src: at("missing"), dest: at("copy") }, "ENOENT"),
    fails("fs.move", { src: at("missing"), dest: at("moved") }, "ENOENT"),
    fails("fs.glob", { pattern: `+(${SECRET})`, cwd: folder }, "ERR_FS_BAD_PATTERN"),
    // The error of a stream
    fails("fs.watch", { path: at("missing") }, "ENOENT"),
  ],
});

describeCallTelemetry(runner, {
  name: "@procedures/fs with a root",
  registry: () => createRegistry(createFsModule({ root: at("root"), limits: { writeBytes: 4 } })),
  capture: captureTelemetry(),
  cases: [
    fails("fs.read", { path: at("text.txt") }, "FORBIDDEN"),
    fails("fs.read", { path: join("sub", SECRET) }, "ENOENT"),
    fails("fs.write", { path: "file.txt", content: SECRET }, "ERR_FS_CONTENT_TOO_LARGE"),
    fails("fs.glob", { pattern: `../${SECRET}*` }, "FORBIDDEN"),
    fails("fs.watch", { path: at("text.txt") }, "FORBIDDEN"),
  ],
});

describe("the error of a failed call", () => {
  it("still has the path for the caller, and the mark of a private message", async () => {
    const client = new Client({ transport: new LocalTransport({ registry: createRegistry(fsModule) }) });
    const error = await client.call(pathToMethod(["fs", "read"]), { path: at("missing") }).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({ code: "ENOENT", message: expect.stringContaining(at("missing")) });
    expect(hasPrivateMessage(error)).toBe(true);
  });
});
