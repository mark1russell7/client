/**
 * The edges of `llm.embed`: a bad option, each bad form of an answer, and a failed connection.
 */
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { embeddingSettings, readEmbeddings } from "./embeddings.js";
import { createLlmModule, type LlmModuleOptions } from "./module.js";

const PATH = ["llm", "embed"];
const KEY = "sk-made-up-key";

function call(input: unknown, options: LlmModuleOptions): Promise<unknown> {
  const registry = createRegistry(createLlmModule(options));
  return invokePath(PATH, input, { registry }).then((result) => outputValue(result, PATH));
}

const data = (...items: unknown[]): string => JSON.stringify({ data: items });

describe("the options of llm.embed", () => {
  it("refuses a base URL that is not http or https", () => {
    expect(() => embeddingSettings({ baseUrl: "file:///tmp/model" })).toThrow("must be an http or https URL");
  });

  it("refuses a variable name that is not a name", () => {
    expect(() => embeddingSettings({ apiKeyEnv: "not a name" })).toThrow("must be the name of a variable");
  });

  it.each(["", "-bad", "two words", "m".repeat(201)])("refuses the model %j, which is not a model ID", (model) => {
    expect(() => embeddingSettings({ model })).toThrow("embeddings.model must be a model ID");
  });

  it("keeps the variable and the model that a host names for another server", () => {
    expect(embeddingSettings({ baseUrl: "http://127.0.0.1:8080", apiKeyEnv: "LOCAL_KEY", model: "local" })).toEqual({
      baseUrl: "http://127.0.0.1:8080",
      apiKeyEnv: "LOCAL_KEY",
      model: "local",
    });
  });
});

describe("the answer of an embeddings route", () => {
  it.each([
    ["not JSON", "{", "is not JSON"],
    ["no list", "{}", "has no list data"],
    ["a list that is too short", data(), "has 0 vectors for 1 texts"],
    ["an item that is not a record", data(1), "has a bad index"],
    ["an index past the end", data({ index: 1, embedding: [1] }), "has a bad index"],
    ["an item with no index", data({ embedding: [1] }), "has a bad index"],
    ["an index below 0", data({ index: -1, embedding: [1] }), "has a bad index"],
    ["an index that is not an integer", data({ index: 0.5, embedding: [1] }), "has a bad index"],
    ["a vector with no number", data({ index: 0, embedding: [] }), "not a list of numbers"],
    ["a vector with a text", data({ index: 0, embedding: ["1"] }), "not a list of numbers"],
  ])("refuses %s", (_name, text, reason) => {
    expect(() => readEmbeddings(text, 1)).toThrow(reason);
  });

  it("refuses an index that two items have", () => {
    expect(() => readEmbeddings(data({ index: 0, embedding: [1] }, { index: 0, embedding: [2] }), 2)).toThrow("has a bad index");
  });

  it("gives no model and 0 tokens when the server gives neither", () => {
    expect(readEmbeddings(data({ index: 0, embedding: [1] }), 1)).toEqual({ model: undefined, vectors: [[1]], inputTokens: 0 });
  });

  it("refuses vectors of different lengths", async () => {
    const fetch = async (): Promise<Response> => Response.json({ data: [{ index: 0, embedding: [1] }, { index: 1, embedding: [1, 2] }] });
    await expect(call({ texts: ["a", "b"], role: "query" }, { fetch, env: { OPENAI_API_KEY: KEY } })).rejects.toThrow("different lengths");
  });

  it("refuses vectors of different lengths in two batches", async () => {
    let sent = 0;
    const fetch = async (): Promise<Response> => Response.json({ data: [{ index: 0, embedding: new Array<number>(++sent).fill(1) }] });
    await expect(call({ texts: ["a", "b"], role: "query", batchSize: 1 }, { fetch, env: { OPENAI_API_KEY: KEY } })).rejects.toThrow("different lengths");
    expect(sent).toBe(2);
  });

  it("refuses vectors that do not have the dimensions of the input, after the first batch", async () => {
    let sent = 0;
    // A local server can ignore the field dimensions, and give the full vector of its model
    const fetch = async (): Promise<Response> => {
      sent += 1;
      return Response.json({ data: [{ index: 0, embedding: [1, 2, 3] }] });
    };
    const options = { fetch, env: { OPENAI_API_KEY: KEY } };
    const asked = call({ texts: ["a", "b"], role: "document", batchSize: 1, dimensions: 2 }, options);
    await expect(asked).rejects.toMatchObject({ code: "BAD_RESPONSE", message: expect.stringContaining("vectors of 3 numbers, not of the 2 of the input") as string });
    expect(sent).toBe(1);
    await expect(call({ texts: ["a"], role: "document", dimensions: 3 }, options)).resolves.toMatchObject({ dimensions: 3 });
  });
});

describe("an input of llm.embed that is not valid", () => {
  it.each([
    ["no texts", { texts: [] }],
    ["an empty text", { texts: [""] }],
    ["a batch of 0 texts", { texts: ["a"], batchSize: 0 }],
    ["a batch of more texts than the API takes", { texts: ["a"], batchSize: 2049 }],
    ["a model that is not a model ID", { texts: ["a"], model: "-bad" }],
    ["an unknown role", { texts: ["a"], role: "other" }],
  ])("refuses %s before it sends", async (_name, input) => {
    let sent = 0;
    const fetch = async (): Promise<Response> => {
      sent += 1;
      return Response.json({ data: [{ index: 0, embedding: [1] }] });
    };
    await expect(call({ role: "document", ...input }, { fetch, env: { OPENAI_API_KEY: KEY } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(sent).toBe(0);
  });
});

describe("a failed connection of llm.embed", () => {
  it("gives the code CONNECTION, and keeps the key out of the message", async () => {
    const fetch = async (): Promise<Response> => {
      throw new TypeError(`no route for ${KEY}`);
    };
    const error = (await call({ texts: ["a"], role: "query", retries: 0 }, { fetch, env: { OPENAI_API_KEY: KEY } }).catch((caught: unknown) => caught)) as Error;
    expect(error).toMatchObject({ code: "CONNECTION" });
    expect(error.message).not.toContain(KEY);
  });
});
