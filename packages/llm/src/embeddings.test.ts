/**
 * The pure functions of embeddings: the exchange of a batch, the prefix of a model and a role, and the
 * read of a reply. A seeded property holds that the read puts the vectors in the order of their index, for each order of
 * the items. A second property holds that a vector in base64 gives the same numbers as the vector in JSON.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import type { Reply } from "polite-crawler/api";
import {
  decodeFloat32Base64,
  DEFAULT_EMBED_PREFIXES,
  embeddingsExchange,
  embeddingsUrl,
  embedPrefix,
  prefixRuleProblem,
  readEmbeddings,
} from "./embeddings.js";
import { LlmError } from "./errors.js";
import type { LlmEmbedPrefixRule } from "./types.js";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 200): fc.Parameters<T> => ({ seed: seedOf(`llm embeddings: ${name}`), numRuns });

/** A reply with a JSON body. */
function reply(body: unknown, status = 200, headers: Record<string, string> = {}): Reply {
  return { status, statusText: "", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) };
}

/** The answer of the OpenAI shape for vectors, with the items in the order of `order`. */
function answer(vectors: readonly (readonly number[] | string)[], order: readonly number[] = vectors.map((_, index) => index), extra: Record<string, unknown> = {}) {
  return {
    object: "list",
    data: order.map((index) => ({ object: "embedding", index, embedding: vectors[index] })),
    model: "nomic-embed-text-v1.5",
    usage: { prompt_tokens: 7, total_tokens: 7 },
    ...extra,
  };
}

/** The float32 values of a vector in base64, little-endian. */
function base64Of(values: readonly number[]): string {
  const view = new DataView(new ArrayBuffer(values.length * 4));
  values.forEach((value, index) => view.setFloat32(index * 4, value, true));
  return Buffer.from(view.buffer).toString("base64");
}

/** The error of a call, or a failure of the test when the call gives no error. */
function errorOf(call: () => unknown): LlmError {
  try {
    call();
  } catch (error) {
    expect(error).toBeInstanceOf(LlmError);
    return error as LlmError;
  }
  throw new Error("the call gave no error");
}

// JSON gives 0 for -0, so the values have no -0
const finite = fc.float({ noNaN: true, noDefaultInfinity: true }).map((value) => (value === 0 ? 0 : value));

describe("the exchange of a batch", () => {
  it("is a POST to /v1/embeddings with the texts, the model, the dimensions and the encoding", () => {
    const exchange = embeddingsExchange("http://127.0.0.1:8080//", { input: ["a", "b"], model: "m-1", dimensions: 64, encoding: "base64" }, { Authorization: "Bearer k", traceparent: "00-1-2-01" });
    expect(exchange.method).toBe("POST");
    expect(exchange.url).toBe("http://127.0.0.1:8080/v1/embeddings");
    expect(exchange.headers).toEqual({ "content-type": "application/json", accept: "application/json", authorization: "Bearer k", traceparent: "00-1-2-01" });
    expect(JSON.parse(exchange.body!)).toEqual({ input: ["a", "b"], model: "m-1", dimensions: 64, encoding_format: "base64" });
  });

  it("has no model field and no dimensions field when the request has none", () => {
    const exchange = embeddingsExchange("https://api.example", { input: ["a"], encoding: "float" });
    expect(JSON.parse(exchange.body!)).toEqual({ input: ["a"], encoding_format: "float" });
  });

  it("removes the slashes at the end of a long base URL in linear time", () => {
    const started = performance.now();
    expect(embeddingsUrl(`http://proxy.test${"/".repeat(50_000)}x`)).toBe(`http://proxy.test${"/".repeat(50_000)}x/v1/embeddings`);
    expect(embeddingsUrl(`http://proxy.test${"/".repeat(50_000)}`)).toBe("http://proxy.test/v1/embeddings");
    expect(performance.now() - started).toBeLessThan(100);
  });
});

describe("the prefix of a model and a role", () => {
  const rules = DEFAULT_EMBED_PREFIXES;

  it("gives the prefixes of the model cards", () => {
    expect(embedPrefix("nomic-embed-text-v1.5.Q8_0.gguf", "query", rules)).toBe("search_query: ");
    expect(embedPrefix("nomic-embed-text-v1.5", "document", rules)).toBe("search_document: ");
    expect(embedPrefix("intfloat/e5-base-v2", "query", rules)).toBe("query: ");
    expect(embedPrefix("multilingual-e5-large", "document", rules)).toBe("passage: ");
    expect(embedPrefix("BAAI/bge-small-en-v1.5", "query", rules)).toBe("Represent this sentence for searching relevant passages: ");
    expect(embedPrefix("bge-small-en-v1.5", "document", rules)).toBe("");
    expect(embedPrefix("mxbai-embed-large-v1", "query", rules)).toBe("Represent this sentence for searching relevant passages: ");
  });

  it("gives no prefix for a model with an instruction of the task, an unknown model and no model", () => {
    expect(embedPrefix("multilingual-e5-large-instruct", "query", rules)).toBe("");
    expect(embedPrefix("e5-mistral-7b-instruct", "query", rules)).toBe("");
    expect(embedPrefix("all-MiniLM-L6-v2", "query", rules)).toBe("");
    expect(embedPrefix(undefined, "query", rules)).toBe("");
  });

  it("uses the first rule that matches", () => {
    const own = [{ model: "nomic", query: "Q: ", document: "D: " }, ...rules];
    expect(embedPrefix("nomic-embed-text-v1.5", "query", own)).toBe("Q: ");
    expect(embedPrefix("nomic-embed-text-v1.5", "document", own)).toBe("D: ");
  });

  it("finds a rule with a pattern that is not a regular expression", () => {
    expect(prefixRuleProblem({ model: "(", query: "", document: "" })).toMatch(/not a regular expression/);
    expect(prefixRuleProblem({ model: "", query: "", document: "" })).toMatch(/not a text/);
    // A rule from JSON can have a prefix that is not a text
    const numeric = JSON.parse('{"model":"e5","query":1,"document":""}') as LlmEmbedPrefixRule;
    expect(prefixRuleProblem(numeric)).toBe("the prefixes of e5 are not texts");
    for (const rule of DEFAULT_EMBED_PREFIXES) expect(prefixRuleProblem(rule)).toBeUndefined();
  });
});

describe("the read of a reply", () => {
  it("gives the vectors in the order of their index, for each order of the items", () => {
    const vectors = fc.integer({ min: 1, max: 16 }).chain((dims) => fc.array(fc.array(finite, { minLength: dims, maxLength: dims }), { minLength: 1, maxLength: 12 }));
    const withOrder = vectors.chain((list) => fc.tuple(fc.constant(list), fc.array(fc.double({ noNaN: true }), { minLength: list.length, maxLength: list.length })));
    fc.assert(
      fc.property(withOrder, ([list, keys]) => {
        const order = list.map((_, index) => index).sort((a, b) => keys[a]! - keys[b]! || a - b);
        const read = readEmbeddings(reply(answer(list, order)), list.length);
        expect(read.vectors).toEqual(list);
      }),
      params("index order")
    );
  });

  it("gives the same numbers for a vector in base64 as for the vector in JSON", () => {
    fc.assert(
      fc.property(fc.array(fc.array(finite, { minLength: 4, maxLength: 4 }), { minLength: 1, maxLength: 6 }), (list) => {
        const read = readEmbeddings(reply(answer(list.map(base64Of))), list.length);
        expect(read.vectors).toEqual(list.map((vector) => vector.map((value) => Math.fround(value))));
        expect(decodeFloat32Base64(base64Of(list[0]!))).toEqual(list[0]!.map((value) => Math.fround(value)));
      }),
      params("base64")
    );
  });

  it("gives the model and the usage of the answer", () => {
    const read = readEmbeddings(reply(answer([[1, 2]], [0], { usage: { prompt_tokens: 3, total_tokens: 4 } })), 1);
    expect(read).toEqual({ vectors: [[1, 2]], model: "nomic-embed-text-v1.5", usage: { promptTokens: 3, totalTokens: 4 } });
    expect(readEmbeddings(reply(answer([[1]], [0], { model: "", usage: undefined })), 1)).toEqual({ vectors: [[1]], model: undefined, usage: { promptTokens: 0, totalTokens: 0 } });
  });

  it("refuses an answer whose count, index or vectors do not agree with the texts", () => {
    const cases: [unknown, number, RegExp][] = [
      [answer([[1], [2]]), 3, /2 vectors for 3 texts/],
      [answer([[1], [2]], [0, 0]), 2, /two items .* index 0/],
      [{ data: [{ index: 2, embedding: [1] }, { index: 0, embedding: [1] }] }, 2, /index 2, not 0 to 1/],
      [{ data: [{ index: 0.5, embedding: [1] }] }, 1, /index 0.5/],
      [{ data: [{ embedding: [1] }] }, 1, /index undefined/],
      [answer([[1, 2], [3]]), 2, /vectors of 2 and of 1 numbers/],
      [answer([[1, "2"] as unknown as number[]]), 1, /not a finite number/],
      [answer([[]]), 1, /is empty/],
      [answer([{ x: 1 } as unknown as number[]]), 1, /not a list of numbers or base64/],
      [answer(["!!!"]), 1, /not base64/],
      [answer([Buffer.from([1, 2, 3]).toString("base64")]), 1, /3 bytes, not a multiple of 4/],
      [answer([base64Of([Number.NaN])]), 1, /not finite/],
      ["not json", 1, /not JSON/],
      [{ object: "list" }, 1, /no data list/],
      [[1, 2], 1, /no data list/],
    ];
    for (const [body, expected, message] of cases) {
      const error = errorOf(() => readEmbeddings(reply(body), expected));
      expect(error.code).toBe("BAD_RESPONSE");
      expect(error.message).toMatch(message);
    }
  });

  it("gives an API_ERROR for an error status: retryable for 429 and 5xx, with the wait of the server", () => {
    const busy = errorOf(() => readEmbeddings(reply({ error: { code: 503, message: "Loading model", type: "unavailable_error" } }, 503, { "retry-after": "2" }), 1));
    expect(busy).toMatchObject({ code: "API_ERROR", status: 503, retryable: true, retryAfterMs: 2000 });
    expect(busy.message).toBe("llm: the embeddings server answered 503: unavailable_error: Loading model");
    const limited = errorOf(() => readEmbeddings(reply({ error: "slow down" }, 429), 1));
    expect(limited).toMatchObject({ code: "API_ERROR", status: 429, retryable: true });
    expect(limited.message).toMatch(/429: slow down/);
    const refused = errorOf(() => readEmbeddings(reply("input is too large", 400), 1));
    expect(refused).toMatchObject({ code: "API_ERROR", status: 400, retryable: false });
    expect(refused.message).toMatch(/400: input is too large/);
  });

  it("removes each form of a key from the message of an error", () => {
    const key = "sk-test/key+1=";
    const body = { error: { message: `bad key ${key} and ${encodeURIComponent(key)}` } };
    const error = errorOf(() => readEmbeddings(reply(body, 401), 1, [key]));
    expect(error.message).not.toContain(key);
    expect(error.message).not.toContain(encodeURIComponent(key));
    expect(error.message).toContain("[key]");
  });
});
