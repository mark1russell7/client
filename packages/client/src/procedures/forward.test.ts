/**
 * The stubs of a manifest: `forwardedModule` makes a stub for each entry
 * of the manifest of a peer, and each stub sends its call through the call function.
 */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { createRegistry } from "./module.js";
import { describeProcedure, describeRegistry, type ProcedureManifest } from "./manifest.js";
import { jsonSchemaOf } from "./schema.js";
import { HOST_NAMESPACES, forwardedModule, type ForwardCall } from "./forward.js";
import type { AnyProcedure, ProcedurePath } from "./types.js";

const reads = { reads: ["jobs"], writes: [] };

/** The registry of a peer: two namespaces, a stream without an end and a procedure without a handler. */
function peerRegistry() {
  const procedures: AnyProcedure[] = [
    {
      path: ["jobs", "add"],
      input: z.object({ name: z.string() }),
      output: z.object({ count: z.number() }),
      metadata: { description: "This procedure adds a job.", tags: ["jobs"], effects: { reads: ["jobs"], writes: ["jobs"] }, args: ["name"], deprecated: true },
      handler: async () => ({ count: 1 }),
    },
    { path: ["jobs", "watch"], input: z.object({}), output: z.number(), metadata: { effects: reads, stream: { unbounded: true } }, handler: async () => 0 },
    { path: ["jobs", "stub"], input: z.object({}), output: z.number(), metadata: { effects: reads } },
    { path: ["notes", "get"], input: z.object({ id: z.string() }), output: z.string(), metadata: { effects: reads }, handler: async () => "" },
  ] as AnyProcedure[];
  return createRegistry({ name: "peer", procedures });
}

const manifest = describeRegistry(peerRegistry(), { withoutHandler: true });
const keys = (procedures: readonly AnyProcedure[]): string[] => procedures.map((procedure) => procedure.path.join("."));

describe("forwardedModule", () => {
  it("forwards each namespace of the peer except the namespaces of each host", () => {
    expect(manifest.procedures.some((entry) => HOST_NAMESPACES.includes(entry.path[0]!))).toBe(true);
    const module = forwardedModule(manifest, async () => null, { name: "peer" });
    expect(module.name).toBe("peer");
    expect(keys(module.procedures)).toEqual(["jobs.add", "notes.get"]);
  });

  it("leaves out a stream without an end and an entry without a handler", () => {
    expect(manifest.procedures.map((entry) => entry.key)).toEqual(expect.arrayContaining(["jobs.watch", "jobs.stub"]));
    const module = forwardedModule(manifest, async () => null, { name: "peer", namespaces: ["jobs"] });
    expect(keys(module.procedures)).toEqual(["jobs.add"]);
  });

  it("forwards only the namespaces that the options name, also a namespace of each host", () => {
    expect(keys(forwardedModule(manifest, async () => null, { name: "peer", namespaces: ["notes"] }).procedures)).toEqual(["notes.get"]);
    const meta = forwardedModule(manifest, async () => null, { name: "peer", namespaces: ["procedure"] });
    expect(keys(meta.procedures)).toContain("procedure.manifest");
  });

  it("gives each stub the description, the schemas, the effects and the command-line metadata of its entry", () => {
    const [add] = forwardedModule(manifest, async () => null, { name: "peer", namespaces: ["jobs"] }).procedures;
    const entry = manifest.procedures.find((item) => item.key === "jobs.add")!;
    expect(add!.metadata).toMatchObject({
      description: "This procedure adds a job.",
      tags: ["jobs"],
      effects: { reads: ["jobs"], writes: ["jobs"] },
      args: ["name"],
      deprecated: true,
      forwarded: "jobs.add",
    });
    expect(jsonSchemaOf(add!.input)).toEqual(entry.input);
    expect(jsonSchemaOf(add!.output, { io: "output" })).toEqual(entry.output);
  });

  it("gives each stub the title, the task support, the untrusted fields and the hints of its entry", () => {
    const tool = { title: "Read a page", taskSupport: "optional", untrusted: ["body"], toolHints: { openWorldHint: true } };
    const read = { path: ["pages", "read"], input: z.object({}), output: z.object({ body: z.string() }), metadata: { effects: reads, ...tool }, handler: async () => ({ body: "" }) };
    const pages = describeRegistry(createRegistry({ name: "pages", procedures: [read] as unknown as AnyProcedure[] }), { expose: (path) => path[0] === "pages" });
    // The manifest goes over the wire as JSON
    const sent = JSON.parse(JSON.stringify(pages)) as typeof pages;
    expect(sent.procedures[0]!.tool).toEqual(tool);
    expect(forwardedModule(sent, async () => null, { name: "peer" }).procedures[0]!.metadata).toMatchObject(tool);
    // An entry of a peer that declares none of them, or a task support that is not a value of MCP, has no group
    expect(manifest.procedures.some((entry) => entry.tool !== undefined)).toBe(false);
    const wrong = { ...read, metadata: { effects: reads, taskSupport: "always" } };
    expect(describeProcedure(wrong as unknown as AnyProcedure).tool).toBeUndefined();
  });

  it("keeps only the correct tool metadata of an entry, so an entry of a newer peer does not stop the host", () => {
    const entry = { path: ["pages", "read"], hasHandler: true, streaming: false };
    const tool = { title: 1, taskSupport: "later", untrusted: ["body"], toolHints: { openWorldHint: true, destructiveHint: false, newHint: true } };
    const manifest = { format: "procedures.manifest/1", procedures: [{ ...entry, tool }, { ...entry, path: ["pages", "list"], tool: "none" }] } as unknown as ProcedureManifest;
    const module = forwardedModule(manifest, async () => null, { name: "newer" });
    expect(module.procedures[0]!.metadata).toEqual({ untrusted: ["body"], toolHints: { openWorldHint: true }, forwarded: "pages.read" });
    expect(module.procedures[1]!.metadata).toEqual({ forwarded: "pages.list" });
    expect(() => createRegistry(module)).not.toThrow();
  });

  it.each([{ untrusted: "body" }, { untrusted: ["body", 2] }, { untrusted: [{ field: "body" }] }, { untrusted: null }, "body", [["body"]], null])("refuses each call of an entry with untrusted fields that it cannot read, and keeps the other entries: %j", async (tool) => {
    // Without the error, the text from outside reaches a model with no envelope
    const entry = { hasHandler: true, streaming: false };
    const manifest = { format: "procedures.manifest/1", procedures: [{ ...entry, path: ["pages", "read"], tool }, { ...entry, path: ["pages", "list"] }] } as unknown as ProcedureManifest;
    const sent: ProcedurePath[] = [];
    const [read, list] = forwardedModule(manifest, async (path) => sent.push(path), { name: "newer" }).procedures;
    await expect(read!.handler!({}, { metadata: {} } as never)).rejects.toThrow(/pages\.read has untrusted fields that this version cannot read/);
    expect(sent).toEqual([]);
    await expect(list!.handler!({}, { metadata: {} } as never)).resolves.toBe(1);
    expect(sent).toEqual([["pages", "list"]]);
  });

  it("puts the prefix in front of each local path, and sends the call to the path of the entry", async () => {
    const calls: { path: ProcedurePath; input: unknown; signal: AbortSignal | undefined }[] = [];
    const call: ForwardCall = async (path, input, signal) => {
      calls.push({ path, input, signal });
      return { count: 7 };
    };
    const [add] = forwardedModule(manifest, call, { name: "peer", namespaces: ["jobs"], prefix: ["peer"] }).procedures;
    expect(add!.path).toEqual(["peer", "jobs", "add"]);
    const signal = new AbortController().signal;
    // The schema of the stub accepts each input: the peer examines it
    expect((add!.input as { "~standard": { validate: (value: unknown) => unknown } })["~standard"].validate({ name: 7 })).toEqual({ value: { name: 7 } });
    await expect(add!.handler!({ name: 7 }, { metadata: {}, signal } as never)).resolves.toEqual({ count: 7 });
    expect(calls).toEqual([{ path: ["jobs", "add"], input: { name: 7 }, signal }]);
  });
});
