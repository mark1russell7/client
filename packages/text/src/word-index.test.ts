/**
 * The tests of the word index as a handle: the documents after each change against a model, the limit of the words, the
 * scope of a handle, a chain in one call, and the spans, the points and the log records of each procedure.
 */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { context, SeverityNumber, trace } from "@opentelemetry/api";
import { seedOf } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { textWords, wordAgrees } from "@mark1russell7/text/word-index";
import { createRegistry, handleModule, HandleScope, invokePath, outputValue, ProcedureServer } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";
import fc from "fast-check";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  WORD_INDEX_ATTRIBUTES,
  WORD_INDEX_DURATION_METRIC,
  WORD_INDEX_FAILURE_EVENT,
  WORD_INDEX_MAX_WORDS,
  TEXT_SCOPE,
  textModule,
  type WordIndexDeleteOutput,
  type WordIndexDocument,
  type WordIndexRef,
  type WordIndexSearchOutput,
  type WordIndexSetOutput,
} from "./index.js";

const registry = createRegistry(textModule, handleModule);

/** The four procedures with one handle in one scope. */
interface Opened {
  readonly index: WordIndexRef;
  readonly set: (documents: readonly WordIndexDocument[]) => Promise<WordIndexSetOutput>;
  readonly remove: (ids: readonly string[]) => Promise<WordIndexDeleteOutput>;
  readonly search: (query: string, more?: object) => Promise<WordIndexSearchOutput>;
}

const call = async <T>(handles: HandleScope, name: string, input: object): Promise<T> => outputValue(await invokePath<T>(["text", "wordIndex", name], input, { registry, handles }));

async function openIndex(handles: HandleScope = new HandleScope()): Promise<Opened> {
  const index = await call<WordIndexRef>(handles, "open", {});
  return {
    index,
    set: (documents) => call(handles, "set", { index, documents }),
    remove: (ids) => call(handles, "delete", { index, ids }),
    search: (query, more = {}) => call(handles, "search", { index, query, ...more }),
  };
}

const doc = (id: string, text: string, more: Partial<WordIndexDocument> = {}): WordIndexDocument => ({ id, texts: [{ text }], ...more });
const idsOf = ({ hits }: WordIndexSearchOutput): string[] => hits.map((hit) => hit.id);

describe("a word index as a handle", () => {
  it("ranks the documents, changes one of them, and removes one", async () => {
    const { set, remove, search } = await openIndex();
    expect(await set([doc("a", "Boil the water"), doc("b", "Boil the water. Then store the water in a clean tank."), doc("c", "Keep the rice dry")])).toEqual({ documents: 3 });
    expect(await search("boil water")).toMatchObject({ found: 2, searched: 3 });
    // The start of a word is enough, and with `near` a word with a typo is enough too.
    expect(idsOf(await search("ric"))).toEqual(["c"]);
    expect(idsOf(await search("wster"))).toEqual([]);
    expect(idsOf(await search("wster", { near: true })).sort()).toEqual(["a", "b"]);

    expect(await set([doc("a", "Store the fuel")])).toEqual({ documents: 3 });
    expect(idsOf(await search("water"))).toEqual(["b"]);
    expect(idsOf(await search("fuel"))).toEqual(["a"]);
    expect(await remove(["a", "a", "not there"])).toEqual({ deleted: 1, documents: 2 });
    expect(await search("fuel")).toEqual({ hits: [], found: 0, searched: 2 });
  });

  it("puts a word with a larger weight first, and reads only the groups of the search", async () => {
    const { set, search } = await openIndex();
    const texts = (title: string, body: string): WordIndexDocument["texts"] => [{ text: title, weight: 8 }, { text: body }];
    await set([{ id: "body", group: "x", texts: texts("rice", "water") }, { id: "title", group: "y", texts: texts("water", "rice") }]);
    expect(idsOf(await search("water"))).toEqual(["title", "body"]);
    expect(await search("water", { groups: ["x"] })).toMatchObject({ hits: [{ id: "body", group: "x" }], found: 1, searched: 1 });
    expect(await search("water", { groups: [] })).toEqual({ hits: [], found: 0, searched: 0 });
  });

  it("gives the hits of an equal score in the order of their ids, and cuts them at the limit", async () => {
    const { set, search } = await openIndex();
    await set(["c", "a", "d", "b"].map((id) => doc(id, "water")));
    expect(idsOf(await search("water"))).toEqual(["a", "b", "c", "d"]);
    expect(await search("water", { limit: 2 })).toMatchObject({ hits: [{ id: "a" }, { id: "b" }], found: 4, searched: 4 });
  });

  it("gives the same documents as a model, and the same hits as a new index, after each order of changes", async () => {
    const word = fc.constantFrom("water", "wat", "rice", "ricer", "fuel", "tank", "");
    const change = fc.oneof(
      { weight: 3, arbitrary: fc.array(fc.record({ id: fc.constantFrom("a", "b", "c", "d"), group: fc.constantFrom("x", "y"), words: fc.array(word, { maxLength: 4 }) }), { minLength: 1, maxLength: 3 }).map((documents) => ({ documents })) },
      { weight: 1, arbitrary: fc.uniqueArray(fc.constantFrom("a", "b", "c", "d", "e"), { minLength: 1 }).map((ids) => ({ ids })) },
    );
    await fc.assert(
      fc.asyncProperty(fc.array(change, { maxLength: 8 }), fc.array(word, { minLength: 1, maxLength: 2 }), fc.option(fc.constantFrom("x", "y"), { nil: undefined }), async (changes, terms, group) => {
        const opened = await openIndex();
        const model = new Map<string, WordIndexDocument>();
        for (const one of changes) {
          if ("ids" in one) {
            const known = one.ids.filter((id) => model.delete(id)).length;
            expect(await opened.remove(one.ids)).toEqual({ deleted: known, documents: model.size });
          } else {
            const documents = one.documents.map(({ id, group: own, words }) => doc(id, words.join(" "), { group: own }));
            for (const each of documents) model.set(each.id, each);
            expect(await opened.set(documents)).toEqual({ documents: model.size });
          }
        }
        const query = ` ${terms.join(" ")}`;
        const wanted = textWords(query);
        const more = { limit: 100, ...(group !== undefined && { groups: [group] }) };
        const agrees = [...model.values()].filter((one) => (group === undefined || one.group === group) && wanted.length > 0 && wanted.every((term) => textWords(one.texts[0]!.text).some((own) => wordAgrees(own, term))));
        const found = await opened.search(query, more);
        expect(idsOf(found).sort()).toEqual(agrees.map((one) => one.id).sort());
        // The changes leave nothing behind: the scores are the ones of an index that got only the last documents.
        const fresh = await openIndex();
        if (model.size > 0) await fresh.set([...model.values()]);
        expect(found).toEqual(await fresh.search(query, more));
      }),
      { seed: seedOf("text: word index"), numRuns: 150 },
    );
  });

  it("refuses documents over the limit of the words, takes none of them, and takes them after a delete", async () => {
    const { set, remove, search } = await openIndex();
    const letters = "abcdefghijklmnopqrstuvwxyz";
    /** A text with `count` different words of its own. */
    const many = (count: number): string => Array.from({ length: count }, (_, at) => `${letters[at % 26]!}${letters[Math.floor(at / 26) % 26]!}${letters[Math.floor(at / 676) % 26]!}${String(at)}`).join(" ");
    const text = many(100_000);
    for (let at = 0; at < WORD_INDEX_MAX_WORDS / 100_000; at++) await set([doc(`big${String(at)}`, text)]);
    expect(await rejects(() => set([doc("small", "water"), doc("other", "rice")]), "one more word")).toMatchObject({ code: "RATE_LIMITED", message: expect.stringContaining("It took none of the documents") });
    expect(await search("water")).toMatchObject({ found: 0, searched: WORD_INDEX_MAX_WORDS / 100_000 });
    // The change of a document frees its old words, and so does a delete.
    expect(await set([doc("big0", "water")])).toEqual({ documents: 20 });
    expect(await remove(["big1"])).toEqual({ deleted: 1, documents: 19 });
    expect(await set([doc("small", text)])).toEqual({ documents: 20 });
    expect(idsOf(await search("water"))).toEqual(["big0"]);
  }, 30_000);

  it("keeps an index in the scope of its caller, and removes it with handle.close", async () => {
    const [own, other] = [new HandleScope(), new HandleScope()];
    const { index, set } = await openIndex(own);
    await set([doc("a", "water")]);
    expect(await rejects(() => call(other, "search", { index, query: "water" }), "the index of a different caller")).toMatchObject({ code: "VALIDATION_ERROR" });
    expect(await outputValue(await invokePath(["handle", "close"], index, { registry, handles: own }))).toEqual({ closed: true });
    expect(await rejects(() => call(own, "search", { index, query: "water" }), "a closed index")).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("lives for one chain over HTTP", async () => {
    const server = new ProcedureServer({ registry: createRegistry(textModule) });
    server.registerFromRegistry();
    const handler = procedureHandler(server);
    const http = createServer((request, response) => void handler(request, response));
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
    try {
      const chain = async (steps: readonly object[]): Promise<{ final?: unknown }> => {
        const response = await fetch(`http://127.0.0.1:${String((http.address() as AddressInfo).port)}/api/client/chain`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ steps }) });
        return (await response.json()) as { final?: unknown };
      };
      const index = { $ref: "index" };
      const { final } = await chain([
        { $proc: ["text", "wordIndex", "open"], input: {}, $name: "index" },
        { $proc: ["text", "wordIndex", "set"], input: { index, documents: [doc("a", "Boil the water"), doc("b", "Dry rice")] } },
        { $proc: ["text", "wordIndex", "search"], input: { index, query: "water" } },
      ]);
      expect(final).toEqual({ hits: [{ id: "a", group: "", score: expect.any(Number) }], found: 1, searched: 2 });
    } finally {
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });

  it("checks each input", async () => {
    const { set, search, remove } = await openIndex();
    for (const bad of [() => set([]), () => set([doc("", "water")]), () => set([{ id: "a", texts: [{ text: "water", weight: 0 }] }]), () => search(""), () => search("water", { limit: 0 }), () => remove([])]) await expect(bad()).rejects.toBeDefined();
    expect(await search("water")).toEqual({ hits: [], found: 0, searched: 0 });
  });
});

describe("the telemetry of a word index", () => {
  /** A text of the input. No signal can hold it. */
  const SECRET = "s3cr3tfixture";
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  beforeEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  const NAMES = ["open", "set", "delete", "search"].map((name) => `text.wordIndex.${name}`);

  it("gives a span with the counts and one point for each call, below the span of the caller, with no text of the caller", async () => {
    const caller = await trace.getTracer("caller").startActiveSpan("caller", async (span) => {
      const { set, search, remove } = await openIndex();
      await set([doc(SECRET, SECRET, { group: SECRET }), doc("b", "water")]);
      await search(SECRET);
      await remove([SECRET]);
      span.end();
      return span.spanContext().traceId;
    });
    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === TEXT_SCOPE);
    const { documents, changed, searched, found } = WORD_INDEX_ATTRIBUTES;
    expect(Object.fromEntries(spans.map(({ name, attributes }) => [name, [attributes["rpc.method"], attributes[documents], attributes[changed], attributes[searched], attributes[found]]]))).toEqual({
      "text.wordIndex.open": ["text.wordIndex.open", undefined, undefined, undefined, undefined],
      "text.wordIndex.set": ["text.wordIndex.set", 2, 2, undefined, undefined],
      "text.wordIndex.search": ["text.wordIndex.search", 2, undefined, 2, 1],
      "text.wordIndex.delete": ["text.wordIndex.delete", 1, 1, undefined, undefined],
    });
    expect(new Set(spans.map((span) => span.spanContext().traceId))).toEqual(new Set([caller]));
    expect(spans.every((span) => span.parentSpanContext !== undefined)).toBe(true);
    const points = (await capture.metricPoints()).filter((point) => point.name === WORD_INDEX_DURATION_METRIC);
    expect(points.map((point) => point.attributes["rpc.method"]).sort()).toEqual([...NAMES].sort());
    expect(await capture.logRecords()).toEqual([]);
    const all = [(await capture.spans()).map(({ name, attributes, events, status }) => [name, attributes, events, status]), await capture.metricPoints()];
    expect(JSON.stringify(all)).not.toContain(SECRET);
  });

  it("gives a log record with the trace link for each call that fails", async () => {
    const handles = new HandleScope({ maxHandles: 1 });
    const { index } = await openIndex(handles);
    await handles.close(index);
    await call(handles, "open", {});
    await capture.reset();
    await rejects(() => call(handles, "open", {}), "a full scope");
    await rejects(() => call(handles, "set", { index, documents: [doc("a", SECRET)] }), "a closed index");
    await rejects(() => call(handles, "delete", { index, ids: [SECRET] }), "a closed index");
    await rejects(() => call(handles, "search", { index, query: SECRET }), "a closed index");
    const spans = new Map((await capture.spans()).filter((span) => span.instrumentationScope.name === TEXT_SCOPE).map((span) => [span.name, span]));
    const logs = (await capture.logRecords()).filter((log) => log.instrumentationScope.name === TEXT_SCOPE);
    expect(logs.map(({ eventName, severityNumber, body }) => [eventName, severityNumber, body])).toEqual(
      NAMES.map((name) => [WORD_INDEX_FAILURE_EVENT, SeverityNumber.ERROR, `${name} failed: ${name.endsWith("open") ? "RATE_LIMITED" : "VALIDATION_ERROR"}`]),
    );
    expect(logs.map((log) => log.spanContext?.spanId)).toEqual(NAMES.map((name) => spans.get(name)?.spanContext().spanId));
    const points = (await capture.metricPoints()).filter((point) => point.name === WORD_INDEX_DURATION_METRIC && point.attributes["error.type"] !== undefined);
    expect(points).toHaveLength(4);
    expect(JSON.stringify([logs.map(({ body, attributes }) => [body, attributes]), points])).not.toContain(SECRET);
  });
});
