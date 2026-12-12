/**
 * The procedure llm.embed with a fake fetch and with a scripted HTTP server. The tests examine the batches, the order
 * of the vectors, the prefix of the model and the role, and the key. They also examine the model of the vectors, the
 * errors and the new tries. A seeded property holds that the vectors come in the order of the texts for each count of texts and each batch size. No test
 * reaches a server outside the host.
 */

import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { startScriptedServer, type ScriptedReply, type ScriptedServer } from "@mark1russell7/rigor-testkit/http";
import { realClock } from "polite-crawler/politeness";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { createLlmModule, type LlmEmbedModuleOptions, type LlmModuleOptions } from "./module.js";
import { openLimits } from "./anthropic.js";
import { createEmbedPace } from "./procedures/llm/embed.js";
import type { LlmEmbedOutput } from "./types.js";

const KEY = "sk-embed-test/key+1=";
const MODEL = "nomic-embed-text-v1.5";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 40): fc.Parameters<T> => ({ seed: seedOf(`llm embed: ${name}`), numRuns });

/** A pace with short rests, so that a test of a busy server is fast. */
const testPace = () => createEmbedPace(realClock, { backoffBaseMs: 1, backoffCapMs: 2, failureStopMs: 50, blockedStopMs: 50 });

/** The record of one request of the fake fetch. */
interface Sent {
  url: string;
  headers: Record<string, string>;
  body: { input: string[]; model?: string; dimensions?: number; encoding_format: string };
}

/** The vector of a text in the fake server: its length, its first char code and the count of numbers. */
function vectorOf(text: string, dims: number): number[] {
  return Array.from({ length: dims }, (_, index) => (index === 0 ? text.length : index === 1 ? text.charCodeAt(0) : index));
}

/**
 * A fake fetch of an embeddings server. It gives one vector for each text, with the items in the reverse order, as a
 * server can do. A function of the batch number can change the answer.
 */
function fakeServer(options: { dims?: number | ((batch: number) => number); model?: string | null; answer?: (batch: number) => Response | undefined } = {}) {
  const sent: Sent[] = [];
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const body = JSON.parse(String(init.body)) as Sent["body"];
    sent.push({ url, headers, body });
    const batch = sent.length - 1;
    const given = options.answer?.(batch);
    if (given !== undefined) return given;
    const dims = typeof options.dims === "function" ? options.dims(batch) : (options.dims ?? 4);
    const data = body.input.map((text, index) => ({ object: "embedding", index, embedding: vectorOf(text, dims) })).reverse();
    const model = options.model === null ? undefined : (options.model ?? body.model ?? MODEL);
    const tokens = body.input.reduce((sum, text) => sum + text.length, 0);
    return Response.json({ object: "list", data, model, usage: { prompt_tokens: tokens, total_tokens: tokens } });
  };
  return { fetch, sent };
}

/** A registry with the module of the options, and a call of llm.embed. */
function setup(fetch: LlmModuleOptions["fetch"], embed: LlmEmbedModuleOptions = {}, options: LlmModuleOptions = {}) {
  const registry = createRegistry(
    createLlmModule({ env: { EMBED_KEY: KEY }, fetch, backoff: { base: 1, cap: 2 }, ...options, embed: { model: MODEL, pace: testPace(), ...embed } })
  );
  return async (input: unknown, signal?: AbortSignal): Promise<LlmEmbedOutput> =>
    outputValue(await invokePath<LlmEmbedOutput>(["llm", "embed"], input, { registry, ...(signal === undefined ? {} : { signal }) }), ["llm", "embed"]);
}

describe("llm.embed with a fake server", () => {
  it("sends the texts in batches with the prefix of the model and gives the vectors in the order of the texts", async () => {
    const server = fakeServer();
    const embed = setup(server.fetch);
    const texts = ["alpha", "bravo", "charlie", "delta", "echo"];
    const out = await embed({ texts, batchSize: 2 });

    expect(server.sent.map((request) => request.body.input)).toEqual([
      ["search_document: alpha", "search_document: bravo"],
      ["search_document: charlie", "search_document: delta"],
      ["search_document: echo"],
    ]);
    expect(server.sent[0]?.url).toBe("http://127.0.0.1:8080/v1/embeddings");
    expect(server.sent[0]?.body).toMatchObject({ model: MODEL, encoding_format: "float" });
    expect(out).toMatchObject({ model: MODEL, role: "document", dims: 4, prefix: "search_document: ", batches: 3 });
    expect(out.vectors).toEqual(texts.map((text) => vectorOf(`search_document: ${text}`, 4)));
    const tokens = texts.reduce((sum, text) => sum + "search_document: ".length + text.length, 0);
    expect(out.usage).toEqual({ promptTokens: tokens, totalTokens: tokens });
  });

  it("gives the vectors in the order of the texts for each count of texts and each batch size", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.string({ minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 40 }), fc.integer({ min: 1, max: 9 }), async (texts, batchSize) => {
        const server = fakeServer({ dims: 3 });
        const out = await setup(server.fetch)({ texts, batchSize, prefix: "" });
        expect(out.vectors).toEqual(texts.map((text) => vectorOf(text, 3)));
        expect(out.batches).toBe(Math.ceil(texts.length / batchSize));
        expect(server.sent.flatMap((request) => request.body.input)).toEqual(texts);
      }),
      params("order")
    );
  });

  it("uses the prefix of the role, the prefix of the input, and no prefix for an unknown model", async () => {
    const server = fakeServer();
    const embed = setup(server.fetch);
    expect((await embed({ texts: ["q"], role: "query" })).prefix).toBe("search_query: ");
    expect((await embed({ texts: ["q"], role: "query", prefix: "Q: " })).prefix).toBe("Q: ");
    expect((await embed({ texts: ["q"], role: "query", model: "all-MiniLM-L6-v2" })).prefix).toBe("");
    expect(server.sent.map((request) => request.body.input[0])).toEqual(["search_query: q", "Q: q", "q"]);
    // A rule of the module comes before the rules of the package
    const own = fakeServer();
    await setup(own.fetch, { prefixes: [{ model: "nomic", query: "find: ", document: "doc: " }] })({ texts: ["q"], role: "query" });
    expect(own.sent[0]?.body.input).toEqual(["find: q"]);
  });

  it("sends the key only when the module names its variable, and refuses an empty variable before it sends", async () => {
    const open = fakeServer();
    await setup(open.fetch)({ texts: ["a"] });
    expect(open.sent[0]?.headers["authorization"]).toBeUndefined();
    expect(open.sent[0]?.headers["user-agent"]).toBe("@procedures/llm");

    const keyed = fakeServer();
    await setup(keyed.fetch, { apiKeyEnv: "EMBED_KEY", baseUrl: "https://api.example/" })({ texts: ["a"] });
    expect(keyed.sent[0]?.headers["authorization"]).toBe(`Bearer ${KEY}`);
    expect(keyed.sent[0]?.url).toBe("https://api.example/v1/embeddings");

    const none = fakeServer();
    const error = await setup(none.fetch, { apiKeyEnv: "OTHER_KEY" })({ texts: ["a"] }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "NO_API_KEY", message: expect.stringContaining("OTHER_KEY") });
    expect(none.sent).toEqual([]);
  });

  it("takes the model of the answer when no model is named, and refuses vectors that name no model", async () => {
    const answered = fakeServer({ model: "served-model" });
    expect((await setup(answered.fetch, { model: undefined })({ texts: ["a"] })).model).toBe("served-model");
    expect(answered.sent[0]?.body.model).toBeUndefined();

    const anonymous = fakeServer({ model: null });
    await expect(setup(anonymous.fetch, { model: undefined })({ texts: ["a"] })).rejects.toMatchObject({ code: "BAD_RESPONSE", message: expect.stringContaining("no model") });
  });

  it("sends the dimensions and the encoding, and reads vectors in base64", async () => {
    const values = [0.5, -1.25, 3];
    const bytes = new DataView(new ArrayBuffer(12));
    values.forEach((value, index) => bytes.setFloat32(index * 4, value, true));
    const encoded = Buffer.from(bytes.buffer).toString("base64");
    const server = fakeServer({ answer: () => Response.json({ data: [{ index: 0, embedding: encoded }], model: MODEL }) });
    const out = await setup(server.fetch)({ texts: ["a"], dimensions: 3, encoding: "base64" });
    expect(server.sent[0]?.body).toMatchObject({ dimensions: 3, encoding_format: "base64" });
    expect(out.vectors).toEqual([values]);
  });

  it("refuses vectors of different sizes across batches, and vectors that are not of the size of the input", async () => {
    const changing = fakeServer({ dims: (batch) => (batch === 0 ? 4 : 5) });
    await expect(setup(changing.fetch)({ texts: ["a", "b"], batchSize: 1 })).rejects.toMatchObject({ code: "BAD_RESPONSE", message: expect.stringContaining("4 and of 5") });
    const wrong = fakeServer({ dims: 4 });
    await expect(setup(wrong.fetch)({ texts: ["a"], dimensions: 8 })).rejects.toMatchObject({ code: "BAD_RESPONSE", message: expect.stringContaining("not of the 8") });
  });

  it("refuses an input that is not valid before it sends", async () => {
    const server = fakeServer();
    const embed = setup(server.fetch);
    for (const input of [{ texts: [] }, { texts: [""] }, { texts: ["a"], batchSize: 0 }, { texts: ["a"], batchSize: 2049 }, { texts: ["a"], model: "-bad" }, { texts: ["a"], role: "other" }]) {
      await expect(embed(input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    expect(server.sent).toEqual([]);
  });

  it("refuses bad embeddings options of the module", () => {
    expect(() => createLlmModule({ embed: { baseUrl: "ftp://host" } })).toThrow(/embed.baseUrl/);
    expect(() => createLlmModule({ embed: { apiKeyEnv: "BAD-NAME" } })).toThrow(/embed.apiKeyEnv/);
    expect(() => createLlmModule({ embed: { model: "-bad" } })).toThrow(/embed.model/);
    expect(() => createLlmModule({ embed: { prefixes: [{ model: "(", query: "", document: "" }] } })).toThrow(/embed.prefixes/);
    expect(() => createLlmModule({ embed: { minIntervalMs: -1 } })).toThrow(/embed.minIntervalMs/);
  });
});

describe("llm.embed with a scripted server", () => {
  let server: ScriptedServer | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  const ok: ScriptedReply = {
    status: 200,
    fields: { "content-type": "application/json" },
    body: JSON.stringify({ data: [{ index: 0, embedding: [1, 2] }], model: MODEL, usage: { prompt_tokens: 3, total_tokens: 3 } }),
  };
  const json = (status: number, body: unknown, fields: Record<string, string> = {}): ScriptedReply => ({ status, fields: { "content-type": "application/json", ...fields }, body: JSON.stringify(body) });

  /** A scripted server with the replies, and a call of llm.embed to it with the fetch of Node. */
  async function serve(replies: ScriptedReply[], embed: LlmEmbedModuleOptions = {}) {
    server = await startScriptedServer({ routes: [{ method: "POST", path: "/v1/embeddings", replies }] });
    return setup(undefined, { baseUrl: server.url, ...embed });
  }

  it("tries again after 503 and 429, and gives the vectors of the answer that follows", async () => {
    const embed = await serve([json(503, { error: { message: "Loading model", type: "unavailable_error" } }), json(429, { error: "busy" }, { "retry-after": "0" }), ok]);
    const out = await embed({ texts: ["a"] });
    expect(out.vectors).toEqual([[1, 2]]);
    expect(server!.requests).toHaveLength(3);
    expect(JSON.parse(server!.requests[2]!.body)).toEqual({ input: ["search_document: a"], model: MODEL, encoding_format: "float" });
  });

  it("does not try again after 400, and gives the message of the server", async () => {
    const embed = await serve([json(400, { error: { message: "input is too large to process", type: "invalid_request_error" } }), ok]);
    await expect(embed({ texts: ["a"] })).rejects.toMatchObject({ code: "API_ERROR", status: 400, retryable: false, message: expect.stringContaining("too large") });
    expect(server!.requests).toHaveLength(1);
  });

  it("stops after the new tries of the input, and removes the key from the message of the error", async () => {
    const embed = await serve([json(503, { error: { message: `no capacity for ${KEY}` } })], { apiKeyEnv: "EMBED_KEY" });
    const error = (await embed({ texts: ["a"], retries: 1 }).catch((caught: unknown) => caught)) as Error;
    expect(error).toMatchObject({ code: "API_ERROR", status: 503 });
    expect(error.message).not.toContain(KEY);
    expect(error.message).toContain("[key]");
    expect(server!.requests).toHaveLength(2);
    expect(server!.requests[0]!.fields["authorization"]).toBe(`Bearer ${KEY}`);
  });

  it("gives CONNECTION when no server listens", async () => {
    server = await startScriptedServer({ routes: [] });
    const url = server.url;
    await server.close();
    server = undefined;
    await expect(setup(undefined, { baseUrl: url })({ texts: ["a"], retries: 0 })).rejects.toMatchObject({ code: "CONNECTION", retryable: true });
  });

  it("stops a slow answer at timeoutMs with TIMEOUT, and a call at its signal with ABORTED", async () => {
    const slow = await serve([{ ...ok, delayMs: 5_000 }]);
    await expect(slow({ texts: ["a"], timeoutMs: 100, retries: 0 })).rejects.toMatchObject({ code: "TIMEOUT" });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 50);
    await expect(slow({ texts: ["a"], retries: 0 }, controller.signal)).rejects.toMatchObject({ code: "ABORTED" });
  });
});

describe("the limits of a call before its first request", () => {
  const path = ["llm", "embed"];
  const thrown = (open: () => unknown): unknown => {
    try {
      open();
    } catch (caught) {
      return caught;
    }
    return undefined;
  };

  it("refuses a call whose deadline passed with TIMEOUT, and an aborted call with ABORTED", () => {
    const late = thrown(() => openLimits({ path, ctx: { capability: { deadline: Date.now() - 1 } }, timeoutMs: 1_000 }));
    expect(late).toMatchObject({ code: "TIMEOUT" });
    const stopped = thrown(() => openLimits({ path, ctx: { signal: AbortSignal.abort(), capability: {} }, timeoutMs: 1_000 }));
    expect(stopped).toMatchObject({ code: "ABORTED" });
  });
});
