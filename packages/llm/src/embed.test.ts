/**
 * The options of llm.embed for a server of the host: the prefix rules, base64 vectors, the order of the batches and the pace. The
 * tests use a fake fetch and a scripted HTTP server. No test reaches a server outside the host.
 */
import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { startScriptedServer, type ScriptedReply, type ScriptedServer } from "@mark1russell7/rigor-testkit/http";
import { realClock } from "polite-crawler/politeness";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { openScope } from "./anthropic.js";
import { createEmbedPace, embedPace } from "./embed-pace.js";
import { DEFAULT_EMBED_PREFIXES } from "./embed-prefixes.js";
import { decodeFloat32Base64, embeddingSettings, readEmbeddings, type EmbeddingOptions, type LlmEmbedOutput } from "./embeddings.js";
import { createLlmModule, type LlmModuleOptions } from "./module.js";

const PATH = ["llm", "embed"];
const KEY = "sk-embed-test/key+1=";
const MODEL = "nomic-embed-text-v1.5";
const SERVER = "http://127.0.0.1:8080";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 40): fc.Parameters<T> => ({ seed: seedOf(`llm embed: ${name}`), numRuns });

/** A pace with short rests, so that a test of a busy server is fast. */
const testPace = () => createEmbedPace(realClock, { backoffBaseMs: 1, backoffCapMs: 2, failureStopMs: 50, blockedStopMs: 50 });

interface Sent {
  readonly headers: Record<string, string>;
  readonly body: { readonly input: string[]; readonly encoding_format: string };
}

/** The vector of a text in the fake server: its length, its first char code and the index. */
const vectorOf = (text: string): number[] => [text.length, text.charCodeAt(0), 2];

/** The float32 values of a vector in base64, little-endian. */
function base64Of(values: readonly number[]): string {
  const view = new DataView(new ArrayBuffer(values.length * 4));
  values.forEach((value, index) => view.setFloat32(index * 4, value, true));
  return Buffer.from(view.buffer).toString("base64");
}

/** A fake fetch that gives one vector for each text, in the encoding of the request, with the items in the reverse order. */
function fakeServer() {
  const sent: Sent[] = [];
  const fetch = async (_url: string, init: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init.body)) as Sent["body"];
    sent.push({ headers: Object.fromEntries(new Headers(init.headers)), body });
    const data = body.input.map((text, index) => ({ index, embedding: body.encoding_format === "base64" ? base64Of(vectorOf(text)) : vectorOf(text) })).reverse();
    return Response.json({ data, model: MODEL, usage: { prompt_tokens: body.input.length } });
  };
  return { fetch, sent };
}

/** A call of llm.embed with the module of the options. */
function setup(fetch: LlmModuleOptions["fetch"], embeddings: EmbeddingOptions = {}) {
  const registry = createRegistry(
    createLlmModule({ env: { EMBED_KEY: KEY }, fetch, backoff: { base: 1, cap: 2 }, embeddings: { baseUrl: SERVER, model: MODEL, ...embeddings } }),
  );
  return async (input: object, signal?: AbortSignal): Promise<LlmEmbedOutput> =>
    outputValue(await invokePath<LlmEmbedOutput>(PATH, { role: "document", ...input }, { registry, ...(signal === undefined ? {} : { signal }) }), PATH);
}

describe("the prefix rules of llm.embed", () => {
  it("puts the prefix of the model and the role before each text, and names it in the output", async () => {
    const server = fakeServer();
    const embed = setup(server.fetch, { prefixes: DEFAULT_EMBED_PREFIXES });
    expect((await embed({ texts: ["a", "b"] })).prefix).toBe("search_document: ");
    expect((await embed({ texts: ["q"], role: "query" })).prefix).toBe("search_query: ");
    expect(server.sent.map((request) => request.body.input)).toEqual([["search_document: a", "search_document: b"], ["search_query: q"]]);
  });

  it("uses the prefix of the input, also an empty one, before a rule", async () => {
    const server = fakeServer();
    const embed = setup(server.fetch, { prefixes: DEFAULT_EMBED_PREFIXES });
    expect(await embed({ texts: ["q"], prefix: "Q: " })).not.toHaveProperty("prefix");
    await embed({ texts: ["q"], prefix: "" });
    await embed({ texts: ["q"], model: "all-MiniLM-L6-v2" });
    expect(server.sent.map((request) => request.body.input[0])).toEqual(["Q: q", "q", "q"]);
  });

  it("sends the texts unchanged when the module names no rules", async () => {
    const server = fakeServer();
    expect(await setup(server.fetch)({ texts: ["a"] })).not.toHaveProperty("prefix");
    expect(server.sent[0]?.body.input).toEqual(["a"]);
  });
});

describe("the vectors of llm.embed", () => {
  it("come in the order of the texts for each count of texts, each batch size and each encoding", async () => {
    const texts = fc.array(fc.string({ minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 40 });
    await fc.assert(
      fc.asyncProperty(texts, fc.integer({ min: 1, max: 9 }), fc.constantFrom("float", "base64"), async (list, batchSize, encoding) => {
        const server = fakeServer();
        const out = await setup(server.fetch)({ texts: list, batchSize, encoding });
        expect(out.vectors).toEqual(list.map(vectorOf));
        expect(out.requests).toBe(Math.ceil(list.length / batchSize));
        expect(server.sent.flatMap((request) => request.body.input)).toEqual(list);
      }),
      params("order"),
    );
  });

  it("come in the order of their index, for each order of the items in the answer", () => {
    const vectors = fc.array(fc.tuple(fc.integer(), fc.integer()), { minLength: 1, maxLength: 24 });
    fc.assert(
      fc.property(vectors.chain((list) => fc.tuple(fc.constant(list), fc.shuffledSubarray([...list.keys()], { minLength: list.length }))), ([list, order]) => {
        const data = order.map((index) => ({ index, embedding: list[index] }));
        expect(readEmbeddings(JSON.stringify({ data }), list.length).vectors).toEqual(list);
      }),
      params("index order", 200),
    );
  });

  it("asks for JSON numbers by default, and for base64 with the encoding of the input", async () => {
    const server = fakeServer();
    const embed = setup(server.fetch);
    await embed({ texts: ["a"] });
    await embed({ texts: ["a"], encoding: "base64" });
    expect(server.sent.map((request) => request.body.encoding_format)).toEqual(["float", "base64"]);
  });

  it("have the same numbers in base64 as in JSON", () => {
    // JSON gives 0 for -0, so the values have no -0
    const finite = fc.float({ noNaN: true, noDefaultInfinity: true }).map((value) => (value === 0 ? 0 : value));
    fc.assert(
      fc.property(fc.array(finite, { minLength: 1, maxLength: 16 }), (vector) => {
        expect(decodeFloat32Base64(base64Of(vector))).toEqual(vector.map((value) => Math.fround(value)));
      }),
      params("base64", 200),
    );
  });

  it.each([
    ["a text that is not base64", "!!!", "is not base64"],
    ["a length that is not a multiple of 4 bytes", Buffer.from([1, 2, 3]).toString("base64"), "3 bytes, not a multiple of 4"],
    ["a value that is not finite", base64Of([Number.NaN]), "not a list of numbers"],
    ["no value", "", "not a list of numbers"],
  ])("refuse %s", (_name, embedding, reason) => {
    expect(() => readEmbeddings(JSON.stringify({ data: [{ index: 0, embedding }] }), 1)).toThrow(reason);
  });
});

describe("the options of the module", () => {
  it("refuses a bad prefix rule and a bad interval", () => {
    expect(() => embeddingSettings({ prefixes: [{ model: "(", query: "", document: "" }] })).toThrow(/embeddings.prefixes/);
    for (const minIntervalMs of [-1, Number.NaN]) expect(() => embeddingSettings({ minIntervalMs })).toThrow(/embeddings.minIntervalMs/);
  });

  it("gives no pace by default, the pace of the process for an interval, and the pace of the host", () => {
    expect(embeddingSettings()).not.toHaveProperty("pace");
    expect(embeddingSettings({ minIntervalMs: 5 }).pace).toEqual({ pace: embedPace(), minIntervalMs: 5 });
    const pace = testPace();
    expect(embeddingSettings({ pace }).pace?.pace).toBe(pace);
  });
});

describe("a call before its first request", () => {
  const settings = { apiKeyEnv: "EMBED_KEY", env: () => ({ EMBED_KEY: KEY }) } as unknown as Parameters<typeof openScope>[0];

  it("refuses a deadline that passed with TIMEOUT, and an aborted call with ABORTED", () => {
    const codeOf = (ctx: NonNullable<Parameters<typeof openScope>[1]["ctx"]>): unknown => {
      try {
        openScope(settings, { path: PATH, ctx, timeoutMs: 1_000 }, "").close();
        return undefined;
      } catch (error) {
        return (error as { code?: unknown }).code;
      }
    };
    expect(codeOf({ capability: { deadline: Date.now() - 1 } })).toBe("TIMEOUT");
    expect(codeOf({ signal: AbortSignal.abort(), capability: {} })).toBe("ABORTED");
  });
});

describe.each([
  ["with no pace", () => ({})],
  ["with a pace", () => ({ pace: testPace() })],
] as const)("llm.embed with a scripted server, %s", (_name, options) => {
  let server: ScriptedServer | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  const json = (status: number, body: unknown, fields: Record<string, string> = {}): ScriptedReply => ({ status, fields: { "content-type": "application/json", ...fields }, body: JSON.stringify(body) });
  const ok = json(200, { data: [{ index: 0, embedding: [1, 2] }], model: MODEL, usage: { prompt_tokens: 3 } });

  /** A scripted server with the replies, and a call of llm.embed to it with the fetch of Node. */
  async function serve(replies: ScriptedReply[], embeddings: EmbeddingOptions = {}) {
    server = await startScriptedServer({ routes: [{ method: "POST", path: "/v1/embeddings", replies }] });
    return setup(undefined, { baseUrl: server.url, ...options(), ...embeddings });
  }

  it("tries again after 503 and 429, and gives the vectors of the answer that follows", async () => {
    const embed = await serve([json(503, { error: { message: "Loading model" } }), json(429, { error: "busy" }, { "retry-after": "0" }), ok]);
    expect((await embed({ texts: ["a"] })).vectors).toEqual([[1, 2]]);
    expect(server!.requests).toHaveLength(3);
    expect(JSON.parse(server!.requests[2]!.body)).toEqual({ input: ["a"], model: MODEL, encoding_format: "float" });
  });

  it("does not try again after 400, and gives the message of the server", async () => {
    const embed = await serve([json(400, { error: { message: "input is too large to process", type: "invalid_request_error" } }), ok]);
    await expect(embed({ texts: ["a"] })).rejects.toMatchObject({ code: "API_ERROR", status: 400, retryable: false, message: expect.stringContaining("too large") });
    expect(server!.requests).toHaveLength(1);
  });

  it("stops after the new tries of the input, and removes each form of the key from the message of the error", async () => {
    const message = `no capacity for ${KEY} and ${encodeURIComponent(KEY)}`;
    const embed = await serve([json(503, { error: { message } })], { apiKeyEnv: "EMBED_KEY" });
    const error = (await embed({ texts: ["a"], retries: 1 }).catch((caught: unknown) => caught)) as Error;
    expect(error).toMatchObject({ code: "API_ERROR", status: 503 });
    expect(error.message).toContain("no capacity for [key] and [key]");
    expect(server!.requests).toHaveLength(2);
    expect(server!.requests[0]!.fields["authorization"]).toBe(`Bearer ${KEY}`);
  });

  it("gives CONNECTION when no server listens", async () => {
    const embed = await serve([ok]);
    await server!.close();
    server = undefined;
    await expect(embed({ texts: ["a"], retries: 0 })).rejects.toMatchObject({ code: "CONNECTION", retryable: true });
  });

  it("stops a slow answer at timeoutMs with TIMEOUT, and a call at its signal with ABORTED", async () => {
    const slow = await serve([{ ...ok, delayMs: 5_000 }]);
    await expect(slow({ texts: ["a"], timeoutMs: 100, retries: 0 })).rejects.toMatchObject({ code: "TIMEOUT" });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 50);
    await expect(slow({ texts: ["a"], retries: 0 }, controller.signal)).rejects.toMatchObject({ code: "ABORTED" });
  });
});

describe("the pace of llm.embed", () => {
  /** A fake fetch that records the largest count of requests in progress. */
  function busyServer() {
    const server = fakeServer();
    const state = { running: 0, most: 0 };
    const fetch: LlmModuleOptions["fetch"] = async (url, init) => {
      state.running += 1;
      state.most = Math.max(state.most, state.running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      state.running -= 1;
      return server.fetch(url, init);
    };
    return { fetch, state, sent: server.sent };
  }

  it("sends one request at a time to a host, and parallel requests with no pace", async () => {
    const paced = busyServer();
    const one = setup(paced.fetch, { pace: testPace() });
    await Promise.all([one({ texts: ["a"] }), one({ texts: ["b"] }), one({ texts: ["c"] })]);
    expect(paced.state.most).toBe(1);
    expect(paced.sent[0]?.headers["user-agent"]).toBe("@procedures/llm");

    const free = busyServer();
    const all = setup(free.fetch);
    await Promise.all([all({ texts: ["a"] }), all({ texts: ["b"] }), all({ texts: ["c"] })]);
    expect(free.state.most).toBe(3);
  });

  it("reads an answer with a status that has no body", async () => {
    const fetch = async (): Promise<Response> => new Response(null, { status: 204 });
    await expect(setup(fetch, { pace: testPace() })({ texts: ["a"] })).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });
});
