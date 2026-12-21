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
    ["a vector with no number", data({ index: 0, embedding: [] }), "not a list of numbers"],
    ["a vector with a text", data({ index: 0, embedding: ["1"] }), "not a list of numbers"],
  ])("refuses %s", (_name, text, reason) => {
    expect(() => readEmbeddings(text, 1)).toThrow(reason);
  });

  it("gives no model and 0 tokens when the server gives neither", () => {
    expect(readEmbeddings(data({ index: 0, embedding: [1] }), 1)).toEqual({ model: undefined, vectors: [[1]], inputTokens: 0 });
  });

  it("refuses vectors of different lengths", async () => {
    const fetch = async (): Promise<Response> => Response.json({ data: [{ index: 0, embedding: [1] }, { index: 1, embedding: [1, 2] }] });
    await expect(call({ texts: ["a", "b"], role: "query" }, { fetch, env: { OPENAI_API_KEY: KEY } })).rejects.toThrow("different lengths");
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
