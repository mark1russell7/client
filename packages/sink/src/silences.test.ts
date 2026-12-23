/**
 * The tests of the silence writes: the request builder, the answer extractor, the error records, the procedures over a
 * fake sink on the loopback, and a property with a seed from `rigor-generators`.
 */

import { ROOT_CONTEXT, trace, TraceFlags } from "@opentelemetry/api";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { isHostNotAllowed } from "@procedures/http";
import { isSinkTooOld, SINK_TOO_OLD, SINK_UPGRADE_STEPS, type SinkInputError } from "./api.js";
import { defaultSinkWriteFetch, type SinkWriteFetch } from "./call.js";
import { createSinkModule, createSinkProcedures, sinkModule, type SinkProceduresOptions } from "./module.js";
import { sinkErrorAttributes, sinkErrorRecord } from "./record.js";
import { isSinkSilenceError, readSilenceAnswer, silenceRequest, SinkSilenceError, SinkSilenceTooOldError, SINK_SILENCE_WRITES, type SinkSilenceCommand, type SinkSilenceWrite } from "./silences.js";
import { MAX_SILENCE_MS, type AlertLabelMatcherView } from "./types.js";
import { SINK_NOW, startFakeSink, type FakeSink } from "../test/chart-events.js";

const RUNS = 80;
const ID = "7f1c1c39-6a3e-4c56-9d0b-6f3a7a1f9b10";
const HOUR = 3_600_000;
const SHOP: AlertLabelMatcherView = { label: "alertname", op: "=", value: "shop-errors" };
const STORED = { id: ID, matchers: [SHOP], startsMs: 10, endsMs: 20, createdBy: "ops", createdMs: 9 };
const TRACE = "0af7651916cd43dd8448eb211c80319c";
const FROM = trace.setSpanContext(ROOT_CONTEXT, { traceId: TRACE, spanId: "b7ad6b7169203331", traceFlags: TraceFlags.SAMPLED });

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

describe("the request of a silence write", () => {
  it("gives the method, the URL, the template, the headers and the body of each write", () => {
    expect(silenceRequest({ write: "addSilence", input: { matchers: [SHOP], startsMs: 10, endsMs: 20, comment: "deploy" } })).toEqual({
      method: "POST",
      url: "http://127.0.0.1:4328/api/alerts/silences",
      template: "/api/alerts/silences",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ matchers: [SHOP], startsMs: 10, endsMs: 20, comment: "deploy" }),
    });
    expect(silenceRequest({ write: "endSilence", input: { id: ID } }, "http://localhost:4400/", { authorization: "Bearer t", accept: "text/html" })).toEqual({
      method: "DELETE",
      url: `http://localhost:4400/api/alerts/silences/${ID}`,
      template: "/api/alerts/silences/{id}",
      headers: { authorization: "Bearer t", accept: "application/json" },
    });
    expect(Object.keys(SINK_SILENCE_WRITES)).toEqual(["addSilence", "endSilence"]);
  });

  it("refuses a bad field before any request", () => {
    const refused = (command: SinkSilenceCommand, baseUrl?: string): readonly string[] => (caught(() => silenceRequest(command, baseUrl)) as SinkInputError).problems;
    const add = (input: Partial<Extract<SinkSilenceCommand, { write: "addSilence" }>["input"]>) => refused({ write: "addSilence", input: { matchers: [SHOP], endsMs: 20, ...input } });
    expect(add({ matchers: [] })).toEqual(["matchers must have from 1 to 32 matchers"]);
    expect(add({ matchers: Array.from({ length: 33 }, () => SHOP) })).toHaveLength(1);
    expect(add({ matchers: [SHOP, { ...SHOP, label: "" }] })).toEqual(["matchers[1].label must have from 1 to 1000 characters"]);
    expect(add({ matchers: [{ ...SHOP, value: "x".repeat(1001) }] })).toEqual(["matchers[0].value must have at most 1000 characters"]);
    expect(add({ startsMs: -1 })).toEqual(["startsMs must be a time in milliseconds from 0"]);
    expect(add({ endsMs: 1.5 })).toEqual(["endsMs must be a time in milliseconds from 0"]);
    expect(add({ startsMs: 20 })).toEqual(["endsMs must be after startsMs"]);
    expect(add({ startsMs: 0, endsMs: MAX_SILENCE_MS + 1 })).toEqual(["endsMs must be at most 366 days after startsMs"]);
    expect(add({ comment: "x".repeat(1001) })).toEqual(["comment must have at most 1000 characters"]);
    // An id with a slash or with dots reaches another path of the sink.
    for (const id of ["", ".", "..", "a/b", "../../annotations/1", "%2e%2e", "a?b", "x".repeat(201)]) expect(refused({ write: "endSilence", input: { id } }), id).toHaveLength(1);
    expect(refused({ write: "endSilence", input: { id: ID } }, "ftp://127.0.0.1")).toEqual(["baseUrl must be an http: or https: URL"]);
  });

  // The sink refuses a body with an unknown field, and it reads the four fields of `readSilence`.
  it("gives the sink the matchers, the times and the comment of each good silence (property)", () => {
    const matcher = fc.record({ label: fc.string({ minLength: 1, maxLength: 40 }), op: fc.constantFrom("=", "!=", "=~", "!~"), value: fc.string({ maxLength: 40 }) }) as fc.Arbitrary<AlertLabelMatcherView>;
    const silence = fc.record({
      matchers: fc.array(matcher, { minLength: 1, maxLength: 32 }),
      startsMs: fc.option(fc.integer({ min: 0, max: 4_000_000_000_000 }), { nil: undefined }),
      length: fc.integer({ min: 1, max: MAX_SILENCE_MS }),
      comment: fc.option(fc.string({ maxLength: 200 }), { nil: undefined }),
    });
    fc.assert(
      fc.property(silence, ({ matchers, startsMs, length, comment }) => {
        const endsMs = (startsMs ?? 0) + length;
        const extra = { ...matchers[0]!, note: "a field that the sink does not know" };
        const request = silenceRequest({ write: "addSilence", input: { matchers: [extra, ...matchers.slice(1)], startsMs, endsMs, comment } });
        expect(JSON.parse(request.body!)).toEqual({ matchers, ...(startsMs === undefined ? {} : { startsMs }), endsMs, ...(comment === undefined ? {} : { comment }) });
      }),
      { seed: seedOf("sink: silence bodies"), numRuns: RUNS },
    );
  });
});

describe("the answer of a silence write", () => {
  const failed = (write: SinkSilenceWrite, status: number, body: unknown): unknown => caught(() => readSilenceAnswer(write, status, typeof body === "string" ? body : JSON.stringify(body)));

  it("gives the silence of an add and the id of an end", () => {
    expect(readSilenceAnswer("addSilence", 200, JSON.stringify(STORED))).toEqual(STORED);
    expect(readSilenceAnswer("endSilence", 200, JSON.stringify({ id: ID }))).toEqual({ id: ID });
  });

  it("gives a code for each refusal of the sink", () => {
    const problems = ["endsMs must be after the time of the write", "matchers[0]: the pattern has no end"];
    expect(failed("addSilence", 400, { problems })).toMatchObject({ code: "SINK_SILENCE_INVALID", status: 400, problems, retryable: false });
    expect(failed("addSilence", 403, { error: "it has no request hook for silences" })).toMatchObject({ code: "SINK_SILENCE_REFUSED", message: expect.stringContaining("no request hook") });
    expect(failed("endSilence", 404, { error: "no silence" })).toMatchObject({ code: "SINK_SILENCE_NOT_FOUND", write: "endSilence", retryable: false });
    expect(failed("addSilence", 409, { error: "the sink has no alert rule" })).toMatchObject({ code: "SINK_SILENCE_CONFLICT", message: expect.stringContaining("no alert rule") });
    expect(failed("addSilence", 413, { error: "too large" })).toMatchObject({ code: "SINK_SILENCE_FAILED", retryable: false });
    expect(failed("addSilence", 200, { id: ID })).toMatchObject({ code: "SINK_SILENCE_FAILED", message: expect.stringContaining("unknown shape") });
    expect(failed("endSilence", 200, "ok")).toMatchObject({ code: "SINK_SILENCE_FAILED" });
  });

  it("lets a caller send an end again after a failure of the server, but not an add", () => {
    expect(failed("endSilence", 503, "down")).toMatchObject({ code: "SINK_SILENCE_FAILED", retryable: true });
    expect(failed("addSilence", 503, "down")).toMatchObject({ code: "SINK_SILENCE_FAILED", retryable: false });
  });

  it("gives SINK_TOO_OLD for a sink with no silence route: each 404 of an add, and a 404 with no JSON message", () => {
    for (const [write, body] of [
      ["addSilence", "Not Found"],
      ["addSilence", JSON.stringify({ error: "x" })],
      ["endSilence", "Not Found"],
      ["endSilence", ""],
    ] as const) {
      const error = failed(write, 404, body);
      expect(error, `${write} ${body}`).toBeInstanceOf(SinkSilenceTooOldError);
      expect(error).toMatchObject({ code: SINK_TOO_OLD, needs: "0.6.0", steps: SINK_UPGRADE_STEPS, retryable: false, write, ...SINK_SILENCE_WRITES[write] });
      expect(isSinkTooOld(error)).toBe(true);
      expect(isSinkSilenceError(error)).toBe(true);
    }
    expect(isSinkSilenceError({ code: "SINK_SILENCE_REFUSED" })).toBe(true);
    expect(isSinkSilenceError({ code: "SINK_NOTE_REFUSED" })).toBe(false);
  });

  it("gives the error record of a silence error with its trace, its procedure and its facts", () => {
    expect(sinkErrorRecord(failed("endSilence", 404, "Not Found"), { from: FROM, at: new Date(0), id: "r1" })).toMatchObject({
      code: SINK_TOO_OLD,
      traceId: TRACE,
      procedure: { name: "sink.endSilence" },
      attributes: { "sink.write": "endSilence", "http.request.method": "DELETE", "url.template": "/api/alerts/silences/{id}", "sink.version.needed": "0.6.0" },
    });
    expect(sinkErrorAttributes(new SinkSilenceError("addSilence", "SINK_SILENCE_REFUSED", 403, "no"))).toEqual({
      "sink.write": "addSilence",
      "http.request.method": "POST",
      "url.template": "/api/alerts/silences",
      "http.response.status_code": 403,
      "sink.error.code": "SINK_SILENCE_REFUSED",
    });
  });
});

describe("the silence procedures on a fake sink", () => {
  let sink: FakeSink | undefined;

  afterEach(async () => {
    await sink?.close();
    sink = undefined;
  });

  it("adds and ends a silence through the write fetch of the host, with the headers of the host", async () => {
    sink = await startFakeSink({ token: "t1" });
    const writes: string[] = [];
    const call = caller({
      writeFetch: defaultSinkWriteFetch([`127.0.0.1:${sink.port}`]),
      silenceHeaders: async (write) => {
        writes.push(write);
        return { authorization: "Bearer t1" };
      },
    });
    const baseUrl = sink.baseUrl;
    const added = await call<{ id: string }>(["sink", "addSilence"], { baseUrl, matchers: [SHOP], endsMs: SINK_NOW + HOUR, comment: "deploy" });
    expect(added).toEqual({ id: expect.any(String), matchers: [SHOP], startsMs: SINK_NOW, endsMs: SINK_NOW + HOUR, comment: "deploy", createdBy: "ops", createdMs: SINK_NOW });
    // A second end changes nothing, so a caller can send it again.
    for (let end = 0; end < 2; end += 1) expect(await call(["sink", "endSilence"], { baseUrl, id: added.id })).toEqual({ id: added.id });
    expect(sink.silences.get(added.id)?.endsMs).toBe(SINK_NOW);
    await expect(call(["sink", "addSilence"], { baseUrl, matchers: [SHOP], endsMs: 5 })).rejects.toMatchObject({ code: "SINK_SILENCE_INVALID", problems: ["endsMs must be after the time of the write"] });
    await expect(call(["sink", "endSilence"], { baseUrl, id: ID })).rejects.toMatchObject({ code: "SINK_SILENCE_NOT_FOUND" });
    expect(writes).toEqual(["addSilence", "endSilence", "endSilence", "addSilence", "endSilence"]);
    expect(sink.seen[0]).toMatchObject({ method: "POST", url: "/api/alerts/silences" });
    expect(sink.seen[1]).toMatchObject({ method: "DELETE", url: `/api/alerts/silences/${added.id}`, body: "" });
  });

  it("does not use the headers of the note writes, and gives SINK_SILENCE_REFUSED with no headers", async () => {
    sink = await startFakeSink({ token: "t1" });
    const call = caller({ writeFetch: defaultSinkWriteFetch([`127.0.0.1:${sink.port}`]), noteHeaders: () => ({ authorization: "Bearer t1" }) });
    await expect(call(["sink", "addSilence"], { baseUrl: sink.baseUrl, matchers: [SHOP], endsMs: SINK_NOW + HOUR })).rejects.toMatchObject({ code: "SINK_SILENCE_REFUSED" });
    expect(sink.silences.size).toBe(0);
  });

  it("gives SINK_TOO_OLD on an old sink", async () => {
    sink = await startFakeSink({ old: true, token: "t1" });
    const call = caller({ writeFetch: defaultSinkWriteFetch([`127.0.0.1:${sink.port}`]) });
    const { baseUrl } = sink;
    await expect(call(["sink", "addSilence"], { baseUrl, matchers: [SHOP], endsMs: SINK_NOW + HOUR })).rejects.toMatchObject({ code: SINK_TOO_OLD, needs: "0.6.0" });
    await expect(call(["sink", "endSilence"], { baseUrl, id: ID })).rejects.toMatchObject({ code: SINK_TOO_OLD, write: "endSilence" });
  });

  it("refuses a bad input before any request, and the default module refuses another port", async () => {
    const writeFetch = vi.fn<SinkWriteFetch>();
    const call = caller({ writeFetch });
    await expect(call(["sink", "addSilence"], { matchers: [], endsMs: 10 })).rejects.toThrow();
    await expect(call(["sink", "addSilence"], { matchers: [{ ...SHOP, op: "==" }], endsMs: 10 })).rejects.toThrow();
    await expect(call(["sink", "addSilence"], { matchers: [SHOP], startsMs: 10, endsMs: 10 })).rejects.toThrow(/after startsMs/);
    await expect(call(["sink", "endSilence"], { id: "../../annotations/1" })).rejects.toThrow(/id of a silence/);
    expect(writeFetch).not.toHaveBeenCalled();

    const registry = createRegistry(sinkModule);
    const path = ["sink", "endSilence"];
    const error = await invokePath(path, { baseUrl: "http://127.0.0.1:9999", id: ID }, { registry })
      .then((result) => outputValue(result, path))
      .then(
        () => undefined,
        (failure: unknown) => failure,
      );
    expect(isHostNotAllowed(error)).toBe(true);
  });

  it("states the effects: a second add makes a second silence, and a second end changes nothing", () => {
    const effects = (name: string) => createSinkProcedures().find((procedure) => procedure.path.join(".") === `sink.${name}`)?.metadata.effects;
    expect(effects("addSilence")).toEqual({ reads: ["network"], writes: ["network"], idempotent: false, destructive: false });
    expect(effects("endSilence")).toEqual({ reads: ["network"], writes: ["network"], idempotent: true, destructive: true });
  });
});
