/**
 * The tests of the generated procedures of `@procedures/text`: the functions of the root entry of
 * `@mark1russell7/text`. Each procedure gives the value of the function of the home. The property
 * tests compare the two on generated inputs. Their seeds come from `rigor-generators`, so each run
 * checks the same cases. The telemetry test holds the span of a call.
 */

import * as text from "@mark1russell7/text";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { textManifest, textModule } from "./module.js";

const registry = createRegistry(textModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["text", name], input, { registry }), ["text", name])) as T;

/** The number of runs of each property. */
const RUNS = 100;
/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`text: ${name}`), numRuns: RUNS });

/** The escapes of the home, by the name of the procedure. */
const ESCAPES = ["escapeHtml", "escapeAttribute", "escapeRegExp", "escapeMarkdown", "escapeWorkflowData", "escapeWorkflowProperty"] as const;

/** Texts with the characters that each escape changes, and full Unicode. */
const texts = fc.oneof(fc.string({ unit: fc.constantFrom(..."<>&\"'`*_[]()#|\\%:,\r\n.^$?+{} a"), maxLength: 40 }), fc.string({ unit: "grapheme", maxLength: 40 }));

describe("the generated procedures of @mark1russell7/text", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("escapeHtml", { text: `<a href="x">&</a>` })).toBe(text.escapeHtml(`<a href="x">&</a>`));
    expect(await call("escapeRegExp", { text: "a.b*c" })).toBe("a\\.b\\*c");
    expect(await call("countOf", { count: 3, noun: "file" })).toBe(text.countOf(3, "file"));
    expect(await call("countOf", { count: 1, noun: "child", plural: "children" })).toBe(text.countOf(1, "child", "children"));
    expect(await call("countOf", { count: 2, noun: "child", plural: "children" })).toBe("2 children");
    expect(await call("searchKey", { text: "Café  Crème" })).toBe(text.searchKey("Café  Crème"));
    expect(await call("errorMessage", { error: "a plain text" })).toBe(text.errorMessage("a plain text"));
  });

  it("gives the same escape as the home for each generated text", async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...ESCAPES), texts, async (name, value) => {
        expect(await call(name, { text: value })).toBe(text[name](value));
      }),
      params("escapes"),
    );
  });

  it("gives the same word search as the home: the function of the query, called on the text", async () => {
    const words = fc.array(fc.constantFrom("water", "Boil", "café", "minute", "a", "  ", "x-y"), { maxLength: 5 }).map((parts) => parts.join(" "));
    await fc.assert(
      fc.asyncProperty(words, words, async (query, value) => {
        expect(await call("wordSearch", { query, text: value })).toBe(text.wordSearch(query)(value));
      }),
      params("word search"),
    );
  });

  it("gives the same count text as the home", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -5, max: 1_000_000 }), fc.constantFrom("file", "box", "index"), async (count, noun) => {
        expect(await call("countOf", { count, noun })).toBe(text.countOf(count, noun));
      }),
      params("count"),
    );
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("escapeHtml", { text: 3 })).rejects.toThrow();
    await expect(call("countOf", { count: "3", noun: "file" })).rejects.toThrow();
  });

  it("has a procedure with no effect for each function of the root entry", () => {
    const names = textManifest.procedures.map((procedure) => procedure.name).sort();
    expect(names).toEqual(["countOf", "errorMessage", ...ESCAPES, "searchKey", "wordSearch"].sort());
    for (const procedure of textManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
    expect(textManifest.exempt).toEqual([]);
  });

  it("keeps the hand-written procedures next to the generated ones", () => {
    const paths = textModule.procedures.map((procedure) => procedure.path.join("."));
    expect(paths).toContain("text.search");
    expect(paths).toContain("text.load");
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives one client span for each call, with the RPC attributes and no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const out = await client.call<unknown, unknown>(pathToMethod(["text", "escapeHtml"]), { text: `<${SECRET}>` });
    expect(out).toBe(text.escapeHtml(`<${SECRET}>`));

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const escapes = spans.filter((span) => span.name === "text.escapeHtml" && span.kind === SpanKind.CLIENT);
    expect(escapes).toHaveLength(1);
    expect(escapes[0]?.attributes["rpc.method"]).toBe("text.escapeHtml");
    expect(escapes[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
