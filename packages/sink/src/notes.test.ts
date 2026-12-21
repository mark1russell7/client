/**
 * The tests of the events of the charts and of the note writes: the request builders, the answer extractor, the error
 * records, the procedures over a fake sink on the loopback, and two properties with seeds from `rigor-generators`.
 */

import { ROOT_CONTEXT, trace, TraceFlags } from "@opentelemetry/api";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { createHostFetch, isHostNotAllowed } from "@procedures/http";
import { chartEventProblems, isSinkTooOld, readSinkAnswer, SinkInputError, SinkTooOldError, sinkRequest, SINK_TOO_OLD, SINK_UPGRADE_STEPS } from "./api.js";
import { defaultSinkWriteFetch, type SinkWriteFetch } from "./call.js";
import { createSinkModule, sinkModule, type SinkProceduresOptions } from "./module.js";
import { isSinkNoteError, noteRequest, readNoteAnswer, SinkNoteError, SinkNoteTooOldError, SINK_NOTE_WRITES, type SinkNoteCommand } from "./notes.js";
import { sinkErrorAttributes, sinkErrorRecord } from "./record.js";
import { CHART_ANSWER, startFakeSink, type FakeSink } from "../test/chart-events.js";

const RUNS = 80;
const TRACE = "0af7651916cd43dd8448eb211c80319c";
const SPAN = "b7ad6b7169203331";
const FROM = trace.setSpanContext(ROOT_CONTEXT, { traceId: TRACE, spanId: SPAN, traceFlags: TraceFlags.SAMPLED });

/** The error of a call, or `undefined` when the call does not throw */
const caught = (call: () => unknown): unknown => {
  try {
    call();
  } catch (error) {
    return error;
  }
  return undefined;
};

/** A caller of a module with the options of the host */
const caller = (options: SinkProceduresOptions) => {
  const registry = createRegistry(createSinkModule(options));
  return async <T>(path: ProcedurePath, input: unknown): Promise<T> => (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/**
 * The list parameter of the sink (`listOf` of `@mark1russell7/otel-sink`): each value of the key, split at each comma,
 * with no empty text
 */
const sinkList = (params: URLSearchParams, key: string): string[] => params.getAll(key).flatMap((list) => list.split(",")).filter((text) => text !== "");

describe("the request of the events of the charts", () => {
  it("sends the patterns and the tags as lists, and the flags only when the input gives them", () => {
    expect(sinkRequest({ route: "chartEvents" }).url).toBe("http://127.0.0.1:4328/api/chart-events");
    expect(sinkRequest({ route: "chartEvents", names: [], tags: [] }).url).toBe("http://127.0.0.1:4328/api/chart-events");
    expect(sinkRequest({ route: "chartEvents", window: { since: 1, until: 2, limit: 9 }, names: ["deploy.*", "*"], tags: ["a b"], matchAny: false, notes: true }).url).toBe(
      "http://127.0.0.1:4328/api/chart-events?since=1&until=2&limit=9&name=deploy.*%2C*&notes=true&tags=a+b&matchAny=false",
    );
  });

  it("refuses a name or a tag that the sink splits, and too many names or tags", () => {
    expect(() => sinkRequest({ route: "chartEvents", names: ["a,b"] })).toThrow(/each name must be an event name/);
    expect(() => sinkRequest({ route: "chartEvents", names: ["a*b"] })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "chartEvents", names: Array.from({ length: 33 }, (_, i) => `n${i}`) })).toThrow(/at most 32 patterns/);
    expect(() => sinkRequest({ route: "chartEvents", tags: ["a,b"] })).toThrow(/no comma/);
    expect(() => sinkRequest({ route: "chartEvents", tags: [" "] })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "chartEvents", tags: ["x".repeat(101)] })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "chartEvents", tags: Array.from({ length: 17 }, (_, i) => `t${i}`) })).toThrow(/at most 16 tags/);
    expect(chartEventProblems(["deploy.*"], ["prod"])).toEqual([]);
  });

  it("reads an answer of the sink, and refuses an event with no kind", () => {
    expect(readSinkAnswer("chartEvents", 200, JSON.stringify(CHART_ANSWER))).toEqual(CHART_ANSWER);
    const bad = { ...CHART_ANSWER, annotations: [{ ...CHART_ANSWER.annotations[0], kind: undefined }] };
    expect(() => readSinkAnswer("chartEvents", 200, JSON.stringify(bad))).toThrow(/unknown shape/);
  });

  it("gives SINK_TOO_OLD with the version of the events of the charts for an old sink", () => {
    const error = caught(() => readSinkAnswer("chartEvents", 404, "Not Found"));
    expect(error).toBeInstanceOf(SinkTooOldError);
    expect(error).toMatchObject({ code: SINK_TOO_OLD, needs: "0.4.21", path: "/api/chart-events", route: "chartEvents" });
  });

  // The sink splits each list at a comma. Thus each name and each tag that the builder takes comes back as it was.
  it("gives the sink the same names and tags as the input (property)", () => {
    const name = fc.oneof(fc.constant("*"), fc.stringMatching(/^[a-z][a-z0-9._ -]{0,15}\*?$/));
    const tag = fc.stringMatching(/^[a-z0-9][a-z0-9 :/_-]{0,20}$/);
    fc.assert(
      fc.property(fc.array(name, { maxLength: 32 }), fc.array(tag, { maxLength: 16 }), fc.boolean(), (names, tags, matchAny) => {
        const params = new URL(sinkRequest({ route: "chartEvents", names, tags, matchAny }).url).searchParams;
        expect(sinkList(params, "name")).toEqual(names);
        expect(sinkList(params, "tags")).toEqual(tags);
        expect(params.get("matchAny") === "true").toBe(matchAny);
      }),
      { seed: seedOf("sink: chart event lists"), numRuns: RUNS },
    );
  });
});

describe("the request of a note write", () => {
  it("gives the method, the URL, the template, the headers and the body of each write", () => {
    expect(noteRequest({ write: "addNote", input: { timeMs: 10, timeEndMs: 20, text: "deploy", tags: ["prod"] } })).toEqual({
      method: "POST",
      url: "http://127.0.0.1:4328/api/annotations",
      template: "/api/annotations",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ time: 10, timeEnd: 20, text: "deploy", tags: ["prod"] }),
    });
    expect(noteRequest({ write: "changeNote", input: { id: 7, timeEndMs: null } }, "http://localhost:4400/", { authorization: "Bearer t" })).toEqual({
      method: "PATCH",
      url: "http://localhost:4400/api/annotations/7",
      template: "/api/annotations/{id}",
      headers: { authorization: "Bearer t", accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ timeEnd: null }),
    });
    expect(noteRequest({ write: "deleteNote", input: { id: 7 } })).toEqual({
      method: "DELETE",
      url: "http://127.0.0.1:4328/api/annotations/7",
      template: "/api/annotations/{id}",
      headers: { accept: "application/json" },
    });
    expect(Object.keys(SINK_NOTE_WRITES)).toEqual(["addNote", "changeNote", "deleteNote"]);
  });

  it("keeps its own accept and content type over the headers of the host", () => {
    const request = noteRequest({ write: "addNote", input: { timeMs: 1, text: "x" } }, undefined, { accept: "text/html", "content-type": "text/plain" });
    expect(request.headers).toEqual({ accept: "application/json", "content-type": "application/json" });
  });

  it("refuses a bad field before any request", () => {
    const refused = (command: SinkNoteCommand, baseUrl?: string): readonly string[] => (caught(() => noteRequest(command, baseUrl)) as SinkInputError).problems;
    expect(refused({ write: "addNote", input: { timeMs: -1, text: "x" } })).toEqual(["timeMs must be a time in milliseconds from 0"]);
    expect(refused({ write: "addNote", input: { timeMs: 10, timeEndMs: 5, text: "x" } })).toEqual(["timeEndMs must not be before timeMs"]);
    expect(refused({ write: "addNote", input: { timeMs: 1, text: "  " } })).toEqual(["text must have from 1 to 4000 characters, not only spaces"]);
    expect(refused({ write: "addNote", input: { timeMs: 1, text: "x".repeat(4001) } })).toHaveLength(1);
    expect(refused({ write: "addNote", input: { timeMs: 1, text: "x", tags: ["a,b"] } })[0]).toMatch(/no comma/);
    expect(refused({ write: "changeNote", input: { id: 0, text: "x" } })).toEqual(["id must be the id of a note: a whole number from 1"]);
    expect(refused({ write: "changeNote", input: { id: 3 } })).toEqual(["a change must give timeMs, timeEndMs, text or tags"]);
    expect(refused({ write: "deleteNote", input: { id: 1.5 } })).toEqual(["id must be the id of a note: a whole number from 1"]);
    expect(refused({ write: "deleteNote", input: { id: 1 } }, "ftp://127.0.0.1")).toEqual(["baseUrl must be an http: or https: URL"]);
  });

  // The body of each good note is the body that the sink reads (`readNote` of the sink): time, timeEnd, text and tags
  it("gives the sink the time, the end, the text and the tags of each good note (property)", () => {
    const note = fc
      .record({
        timeMs: fc.integer({ min: 0, max: 4_000_000_000_000 }),
        length: fc.option(fc.integer({ min: 0, max: 86_400_000 }), { nil: undefined }),
        text: fc.string({ minLength: 1, maxLength: 200 }).filter((text) => text.trim() !== ""),
        tags: fc.option(fc.uniqueArray(fc.stringMatching(/^[a-z0-9][a-z0-9 _-]{0,20}$/), { maxLength: 16 }), { nil: undefined }),
      })
      .map(({ timeMs, length, text, tags }) => ({ timeMs, timeEndMs: length === undefined ? undefined : timeMs + length, text, tags }));
    fc.assert(
      fc.property(note, (input) => {
        const request = noteRequest({ write: "addNote", input });
        expect(JSON.parse(request.body!)).toEqual({ time: input.timeMs, timeEnd: input.timeEndMs, text: input.text, tags: input.tags });
        const change = noteRequest({ write: "changeNote", input: { id: 1, ...input } });
        expect(change.body).toBe(request.body);
      }),
      { seed: seedOf("sink: note bodies"), numRuns: RUNS },
    );
  });
});

describe("the answer of a note write", () => {
  it("gives the id of the note", () => {
    expect(readNoteAnswer("addNote", 200, JSON.stringify({ message: "Annotation added", id: 12 }))).toEqual({ id: 12 });
    expect(readNoteAnswer("changeNote", 200, JSON.stringify({ message: "Annotation patched" }), 12)).toEqual({ id: 12 });
    expect(readNoteAnswer("deleteNote", 200, JSON.stringify({ message: "Annotation deleted" }), 12)).toEqual({ id: 12 });
  });

  it("gives a code for each refusal of the sink", () => {
    const code = (write: "addNote" | "changeNote" | "deleteNote", status: number, body: string): unknown => caught(() => readNoteAnswer(write, status, body, 3));
    expect(code("addNote", 400, JSON.stringify({ message: "time must be a time in milliseconds from 0; text must have from 1 to 4000 characters" }))).toMatchObject({
      code: "SINK_NOTE_INVALID",
      status: 400,
      problems: ["time must be a time in milliseconds from 0", "text must have from 1 to 4000 characters"],
    });
    expect(code("deleteNote", 403, JSON.stringify({ message: "This sink takes no write of a note: it has no request hook for notes" }))).toMatchObject({
      code: "SINK_NOTE_REFUSED",
      message: expect.stringContaining("no request hook"),
      retryable: false,
    });
    expect(code("changeNote", 404, JSON.stringify({ message: "Annotation not found" }))).toMatchObject({ code: "SINK_NOTE_NOT_FOUND", write: "changeNote", status: 404 });
    expect(code("addNote", 409, JSON.stringify({ message: "the sink has 100000 notes" }))).toMatchObject({ code: "SINK_NOTES_FULL" });
    expect(code("addNote", 503, "down")).toMatchObject({ code: "SINK_NOTE_FAILED", status: 503, retryable: true });
    expect(code("addNote", 415, JSON.stringify({ message: "a note must be a JSON body" }))).toMatchObject({ code: "SINK_NOTE_FAILED", retryable: false });
    expect(code("addNote", 200, JSON.stringify({ message: "Annotation added" }))).toMatchObject({ code: "SINK_NOTE_FAILED", message: expect.stringContaining("no id") });
  });

  it("gives SINK_TOO_OLD for a sink with no note route: each 404 of an add, and a 404 with no JSON message", () => {
    for (const [write, body] of [
      ["addNote", "Not Found"],
      ["addNote", JSON.stringify({ message: "x" })],
      ["changeNote", "Not Found"],
      ["deleteNote", ""],
    ] as const) {
      const error = caught(() => readNoteAnswer(write, 404, body, 3));
      expect(error, `${write} ${body}`).toBeInstanceOf(SinkNoteTooOldError);
      expect(error).toMatchObject({ code: SINK_TOO_OLD, needs: "0.4.21", steps: SINK_UPGRADE_STEPS, retryable: false, write, method: SINK_NOTE_WRITES[write].method });
      expect((error as Error).message).toContain(`the first version with the route ${SINK_NOTE_WRITES[write].method} ${SINK_NOTE_WRITES[write].template}`);
      expect(isSinkTooOld(error)).toBe(true);
      expect(isSinkNoteError(error)).toBe(true);
    }
    expect(isSinkNoteError({ code: "SINK_NOTE_REFUSED" })).toBe(true);
    expect(isSinkNoteError(new Error("x"))).toBe(false);
  });

  it("gives the error record of a note error with its trace, its procedure and its facts", () => {
    const error = caught(() => readNoteAnswer("deleteNote", 404, "Not Found", 3));
    const record = sinkErrorRecord(error, { from: FROM, at: new Date(0), id: "r1" });
    expect(record).toMatchObject({
      code: SINK_TOO_OLD,
      traceId: TRACE,
      spanId: SPAN,
      procedure: { name: "sink.deleteNote" },
      attributes: {
        "sink.write": "deleteNote",
        "http.request.method": "DELETE",
        "url.template": "/api/annotations/{id}",
        "http.response.status_code": 404,
        "sink.error.code": SINK_TOO_OLD,
        "sink.version.needed": "0.4.21",
      },
    });
    expect(sinkErrorAttributes(new SinkNoteError("addNote", "SINK_NOTE_REFUSED", 403, "no"))).toEqual({
      "sink.write": "addNote",
      "http.request.method": "POST",
      "url.template": "/api/annotations",
      "http.response.status_code": 403,
      "sink.error.code": "SINK_NOTE_REFUSED",
    });
  });
});

describe("the note procedures on a fake sink", () => {
  let sink: FakeSink | undefined;

  afterEach(async () => {
    await sink?.close();
    sink = undefined;
    vi.unstubAllGlobals();
  });

  it("adds, changes and deletes a note through the write fetch of the host, with the headers of the host", async () => {
    sink = await startFakeSink({ token: "t1" });
    const writes: string[] = [];
    const call = caller({
      writeFetch: defaultSinkWriteFetch([`127.0.0.1:${sink.port}`]),
      noteHeaders: (write) => {
        writes.push(write);
        return { authorization: "Bearer t1" };
      },
    });
    const baseUrl = sink.baseUrl;
    expect(await call(["sink", "addNote"], { baseUrl, timeMs: 100, timeEndMs: 200, text: "deploy", tags: ["prod"] })).toEqual({ id: 1 });
    expect(sink.notes.get(1)).toEqual({ timeMs: 100, timeEndMs: 200, text: "deploy", tags: ["prod"] });
    expect(await call(["sink", "changeNote"], { baseUrl, id: 1, text: "deploy 2", timeEndMs: null })).toEqual({ id: 1 });
    expect(sink.notes.get(1)).toEqual({ timeMs: 100, timeEndMs: null, text: "deploy 2", tags: ["prod"] });
    expect(await call(["sink", "deleteNote"], { baseUrl, id: 1 })).toEqual({ id: 1 });
    expect(sink.notes.size).toBe(0);
    await expect(call(["sink", "deleteNote"], { baseUrl, id: 1 })).rejects.toMatchObject({ code: "SINK_NOTE_NOT_FOUND" });
    expect(writes).toEqual(["addNote", "changeNote", "deleteNote", "deleteNote"]);
    expect(sink.seen.map((request) => `${request.method} ${request.url} ${String(request.headers["content-type"])}`)).toEqual([
      "POST /api/annotations application/json",
      "PATCH /api/annotations/1 application/json",
      "DELETE /api/annotations/1 undefined",
      "DELETE /api/annotations/1 undefined",
    ]);
  });

  it("gives SINK_NOTE_REFUSED when the host gives no headers for the request hook of the sink", async () => {
    sink = await startFakeSink({ token: "t1" });
    const call = caller({ writeFetch: defaultSinkWriteFetch([`127.0.0.1:${sink.port}`]) });
    await expect(call(["sink", "addNote"], { baseUrl: sink.baseUrl, timeMs: 1, text: "x" })).rejects.toMatchObject({ code: "SINK_NOTE_REFUSED" });
    expect(sink.notes.size).toBe(0);
  });

  it("gives SINK_TOO_OLD from each new procedure on an old sink", async () => {
    sink = await startFakeSink({ old: true, token: "t1" });
    const call = caller({
      fetch: createHostFetch({ allow: [`127.0.0.1:${sink.port}`], publicHosts: false }),
      writeFetch: defaultSinkWriteFetch([`127.0.0.1:${sink.port}`]),
      noteHeaders: () => ({ authorization: "Bearer t1" }),
    });
    const baseUrl = sink.baseUrl;
    await expect(call(["sink", "chartEvents"], { baseUrl })).rejects.toMatchObject({ code: SINK_TOO_OLD, needs: "0.4.21" });
    await expect(call(["sink", "addNote"], { baseUrl, timeMs: 1, text: "x" })).rejects.toMatchObject({ code: SINK_TOO_OLD, needs: "0.4.21", write: "addNote" });
    await expect(call(["sink", "changeNote"], { baseUrl, id: 1, text: "x" })).rejects.toMatchObject({ code: SINK_TOO_OLD, write: "changeNote" });
    await expect(call(["sink", "deleteNote"], { baseUrl, id: 1 })).rejects.toMatchObject({ code: SINK_TOO_OLD, write: "deleteNote" });
  });

  it("reads the events of the charts through the read fetch of the host", async () => {
    sink = await startFakeSink();
    const call = caller({ fetch: createHostFetch({ allow: [`127.0.0.1:${sink.port}`], publicHosts: false }) });
    expect(await call(["sink", "chartEvents"], { baseUrl: sink.baseUrl, names: ["deploy.*"], tags: ["prod"], matchAny: true })).toEqual(CHART_ANSWER);
    expect(sink.seen.map((request) => request.url)).toEqual(["/api/chart-events?name=deploy.*&tags=prod&matchAny=true"]);
  });

  it("refuses a bad input before any request, and the default module refuses another port", async () => {
    const writeFetch = vi.fn<SinkWriteFetch>();
    const call = caller({ writeFetch });
    await expect(call(["sink", "addNote"], { timeMs: 1, text: "" })).rejects.toThrow();
    await expect(call(["sink", "addNote"], { timeMs: 1, text: "x", tags: ["a,b"] })).rejects.toThrow();
    await expect(call(["sink", "changeNote"], { id: 0, text: "x" })).rejects.toThrow();
    await expect(call(["sink", "changeNote"], { id: 2 })).rejects.toThrow(/a change must give/);
    await expect(call(["sink", "deleteNote"], { id: -1 })).rejects.toThrow();
    expect(writeFetch).not.toHaveBeenCalled();

    const global = vi.fn(async () => Response.json({ id: 1 }));
    vi.stubGlobal("fetch", global);
    const registry = createRegistry(sinkModule);
    for (const baseUrl of ["http://127.0.0.1:9999", "http://93.184.216.34"]) {
      const error = await invokePath(["sink", "addNote"], { baseUrl, timeMs: 1, text: "x" }, { registry })
        .then((result) => outputValue(result, ["sink", "addNote"]))
        .then(
          () => undefined,
          (failure: unknown) => failure,
        );
      expect(isHostNotAllowed(error), baseUrl).toBe(true);
    }
    expect(global).not.toHaveBeenCalled();
  });
});
