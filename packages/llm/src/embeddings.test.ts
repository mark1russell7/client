/**
 * The procedure llm.embed, with a fake server of an OpenAI-shape embeddings route.
 */
import { SpanKind } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import type { LlmEmbedOutput } from "./embeddings.js";
import { createLlmModule, type LlmModuleOptions } from "./module.js";

const PATH = ["llm", "embed"];
const KEY = "sk-made-up-key";

interface Sent {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: { readonly model: string; readonly input: string[]; readonly dimensions?: number };
}

/**
 * A server that gives the vector [length of the text, 1] for each text. It gives the items in the reverse
 * sequence, so only the `index` of an item gives its place. `statuses` gives the statuses of the first requests.
 */
function server(statuses: number[] = []) {
  const sent: Sent[] = [];
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init.body)) as Sent["body"];
    sent.push({ url, headers: init.headers as Record<string, string>, body });
    const status = statuses.shift();
    if (status !== undefined) return new Response(JSON.stringify({ error: { message: `no, ${KEY}` } }), { status, headers: { "retry-after": "0" } });
    const data = body.input.map((text, index) => ({ object: "embedding", index, embedding: [text.length, 1] })).reverse();
    return Response.json({ object: "list", data, model: `${body.model}-v1`, usage: { prompt_tokens: body.input.length * 3 } });
  };
  return { fetch, sent };
}

function call(input: unknown, options: LlmModuleOptions): Promise<LlmEmbedOutput> {
  const registry = createRegistry(createLlmModule(options));
  return invokePath(PATH, input, { registry }).then((result) => outputValue(result, PATH)) as Promise<LlmEmbedOutput>;
}

describe("llm.embed", () => {
  it("sends the texts in batches and gives one vector for each text, in the sequence of the texts", async () => {
    const { fetch, sent } = server();
    const output = await call({ texts: ["a", "bb", "ccc"], role: "document", batchSize: 2 }, { fetch, env: { OPENAI_API_KEY: KEY } });
    expect(output).toEqual({ model: "text-embedding-3-small-v1", role: "document", dimensions: 2, vectors: [[1, 1], [2, 1], [3, 1]], inputTokens: 9, requests: 2 });
    expect(sent.map((request) => request.body.input)).toEqual([["a", "bb"], ["ccc"]]);
    expect(sent[0]?.url).toBe("https://api.openai.com/v1/embeddings");
    expect(sent[0]?.headers["authorization"]).toBe(`Bearer ${KEY}`);
  });

  it("puts the prefix of the role before each text", async () => {
    const { fetch, sent } = server();
    await call({ texts: ["a"], role: "query", prefix: "query: ", dimensions: 2 }, { fetch, env: { OPENAI_API_KEY: KEY } });
    expect(sent[0]?.body).toMatchObject({ input: ["query: a"], dimensions: 2 });
  });

  it("sends no key of the OpenAI API to a different server", async () => {
    const { fetch, sent } = server();
    const options = { fetch, env: { OPENAI_API_KEY: KEY }, embeddings: { baseUrl: "http://127.0.0.1:8080/" } };
    await call({ texts: ["a"], role: "query", model: "local" }, options);
    expect(sent[0]?.url).toBe("http://127.0.0.1:8080/v1/embeddings");
    expect(sent[0]?.headers).not.toHaveProperty("authorization");
    await expect(call({ texts: ["a"], role: "query" }, options)).rejects.toMatchObject({ code: "NO_MODEL" });
  });

  it("refuses a call with no key, and sends nothing", async () => {
    const { fetch, sent } = server();
    await expect(call({ texts: ["a"], role: "query" }, { fetch, env: {} })).rejects.toMatchObject({ code: "NO_API_KEY" });
    expect(sent).toHaveLength(0);
  });

  it("tries a request again after a rate limit, and keeps the key out of an error", async () => {
    const limited = server([429]);
    await expect(call({ texts: ["a"], role: "query" }, { fetch: limited.fetch, env: { OPENAI_API_KEY: KEY } })).resolves.toMatchObject({ requests: 1 });
    expect(limited.sent).toHaveLength(2);
    const refused = server([400]);
    const error = (await call({ texts: ["a"], role: "query" }, { fetch: refused.fetch, env: { OPENAI_API_KEY: KEY } }).catch((caught: unknown) => caught)) as Error;
    expect(error.message).toContain("400");
    expect(error.message).not.toContain(KEY);
  });

  it("refuses an answer that is not one vector for each text", async () => {
    const fetch = async (): Promise<Response> => Response.json({ data: [{ index: 0, embedding: [1] }] });
    await expect(call({ texts: ["a", "b"], role: "query" }, { fetch, env: { OPENAI_API_KEY: KEY } })).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });

  it("records a CLIENT span of the request with the model and the count of numbers, and no text", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await call({ texts: ["a secret text"], role: "query" }, { fetch: server().fetch, env: { OPENAI_API_KEY: KEY } });
      const span = (await capture.spans()).find((each) => each.name === "embeddings text-embedding-3-small");
      expect(span?.kind).toBe(SpanKind.CLIENT);
      expect(span?.attributes).toMatchObject({ "gen_ai.operation.name": "embeddings", "gen_ai.embeddings.dimension.count": 2, "server.address": "api.openai.com" });
      expect(JSON.stringify(span?.attributes)).not.toContain("secret");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
