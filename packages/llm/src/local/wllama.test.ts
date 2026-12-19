/**
 * The tests of the runs with wllama: a fake engine has the behavior of wllama 3.13, and the capture of the SDK checks the telemetry.
 */
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { SpanStatusCode } from "@opentelemetry/api";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { LlmError } from "../errors.js";
import { LocalModelError } from "./errors.js";
import { ANSWER_MODEL, SEARCH_MODEL, type LocalModel } from "./models.js";
import { errorTypeOf, LOAD_DURATION_METRIC, LOAD_SPAN, observed, OPERATION_DURATION_METRIC } from "./telemetry.js";
import { ANSWER_TOKENS, loadChat, loadEmbedder, workerWasm, type ChatMessage, type WllamaClass, type WllamaEngine, type WllamaHost, type WllamaLoadParams } from "./wllama.js";

/** The text of a question. No span and no point can hold it. */
const SECRET = "s3cr3t-question";

/** The behavior of a fake engine. */
interface Script {
  readonly nLayer?: number;
  readonly loadError?: Error;
  readonly exitError?: Error;
  readonly embedding?: (texts: string[]) => readonly { readonly embedding: readonly number[] | string }[];
  readonly reply?: { readonly choices: readonly { readonly message: { readonly content?: string | null } }[]; readonly usage?: { prompt_tokens: number; completion_tokens: number } };
}

/** A record of the calls of the fake engines. */
interface Calls {
  paths?: { default: string };
  config?: { suppressNativeLog?: boolean };
  params?: WllamaLoadParams | undefined;
  blobs?: Blob[];
  embeds: string[][];
  chats: { messages: ChatMessage[]; max_tokens?: number; temperature?: number }[];
  exits: number;
}

/** This function gives a fake class `Wllama` and the record of its calls. */
function fakeWllama(script: Script = {}): { readonly Wllama: WllamaClass; readonly calls: Calls } {
  const calls: Calls = { embeds: [], chats: [], exits: 0 };
  class FakeWllama implements WllamaEngine {
    constructor(paths: { default: string }, config?: { suppressNativeLog?: boolean }) {
      calls.paths = paths;
      if (config !== undefined) calls.config = config;
    }
    async loadModel(blobs: Blob[], params?: WllamaLoadParams): Promise<void> {
      calls.blobs = blobs;
      calls.params = params;
      if (script.loadError !== undefined) throw script.loadError;
    }
    getModelMetadata(): { hparams: { nLayer: number } } {
      return { hparams: { nLayer: script.nLayer ?? 6 } };
    }
    async createEmbedding(options: { input: string[]; embd_normalize?: number }): Promise<{ data: readonly { readonly embedding: readonly number[] | string }[] }> {
      calls.embeds.push(options.input);
      return { data: script.embedding?.(options.input) ?? options.input.map(() => ({ embedding: Array.from({ length: 384 }, (_, at) => (at === 0 ? 1 : 0)) })) };
    }
    async createChatCompletion(options: { messages: ChatMessage[]; max_tokens?: number; temperature?: number }): Promise<NonNullable<Script["reply"]>> {
      calls.chats.push(options);
      return script.reply ?? { choices: [{ message: { content: "The answer [1]." } }], usage: { prompt_tokens: 40, completion_tokens: 5 } };
    }
    async exit(): Promise<void> {
      calls.exits += 1;
      if (script.exitError !== undefined) throw script.exitError;
    }
  }
  return { Wllama: FakeWllama, calls };
}

const FILE = new Blob([new Uint8Array(8)]);
const host = (Wllama: WllamaClass): WllamaHost => ({ Wllama, wasm: "https://site.example/wllama.wasm" });

describe("workerWasm", () => {
  it("gives the full URL of a file of the site", () => {
    expect(workerWasm("/assets/wllama.wasm", "https://site.example/a/inbox/")).toBe("https://site.example/assets/wllama.wasm");
    expect(workerWasm("wllama.wasm", "http://127.0.0.1:8080/pages/chat/")).toBe("http://127.0.0.1:8080/pages/chat/wllama.wasm");
  });

  it("refuses a blob URL, a data URL and a file of another origin", () => {
    for (const url of ["blob:https://site.example/1234", "data:application/wasm;base64,AA==", "https://cdn.example/wllama.wasm"]) {
      expect(() => workerWasm(url, "https://site.example/")).toThrow(LocalModelError);
    }
  });
});

describe("the runs of wllama", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    unregister = capture.register();
  });

  afterEach(async () => {
    await capture.reset();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  it("loads the search model on the CPU with mean pooling, and gives one vector of 384 numbers for each text", async () => {
    const { Wllama, calls } = fakeWllama();
    const embedder = await loadEmbedder(FILE, host(Wllama));
    expect(calls.paths).toEqual({ default: "https://site.example/wllama.wasm" });
    expect(calls.config).toEqual({ suppressNativeLog: true });
    expect(calls.params).toEqual({ n_ctx: 512, embeddings: true, pooling_type: "mean", n_gpu_layers: 0 });
    expect(calls.blobs).toEqual([FILE]);
    expect(embedder.model).toBe(SEARCH_MODEL);

    const vectors = await embedder.embed([SECRET, "a second text"]);
    expect(vectors).toHaveLength(2);
    expect(vectors[0]).toHaveLength(384);
    expect(await embedder.embed([])).toEqual([]);
    expect(calls.embeds).toEqual([[SECRET, "a second text"]]);
    await embedder.exit();
    expect(calls.exits).toBe(1);

    const spans = await capture.spans();
    const load = spans.find((span) => span.name === LOAD_SPAN);
    expect(load?.attributes).toMatchObject({ "gen_ai.provider.name": "llama.cpp", "gen_ai.request.model": SEARCH_MODEL.id });
    const run = spans.find((span) => span.name === `embeddings ${SEARCH_MODEL.id}`);
    expect(run?.attributes).toMatchObject({
      "gen_ai.operation.name": "embeddings",
      "gen_ai.request.model": SEARCH_MODEL.id,
      "gen_ai.embeddings.dimension.count": 384,
      "llm.embeddings.input.count": 2,
    });
    const names = (await capture.metricPoints()).map((point) => point.name);
    expect(names).toContain(LOAD_DURATION_METRIC);
    expect(names).toContain(OPERATION_DURATION_METRIC);
    for (const span of spans) expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
  });

  it("refuses a model that llama.cpp refuses, and stops its engine", async () => {
    const empty = fakeWllama({ nLayer: 0 });
    await expect(loadEmbedder(FILE, host(empty.Wllama))).rejects.toMatchObject({ code: "LOAD" });
    expect(empty.calls.exits).toBe(1);

    const cause = new Error("bad magic");
    const broken = fakeWllama({ loadError: cause, exitError: new Error("no worker") });
    await expect(loadChat(FILE, host(broken.Wllama))).rejects.toMatchObject({ code: "LOAD", cause });
    expect(broken.calls.exits).toBe(1);

    const load = (await capture.spans()).filter((span) => span.name === LOAD_SPAN);
    expect(load.map((span) => [span.status.code, span.attributes["error.type"]])).toEqual([
      [SpanStatusCode.ERROR, "LOAD"],
      [SpanStatusCode.ERROR, "LOAD"],
    ]);
    const points = (await capture.metricPoints()).filter((point) => point.name === LOAD_DURATION_METRIC);
    expect(points.some((point) => point.attributes["error.type"] === "LOAD")).toBe(true);
  });

  it("refuses a vector as text, a count of vectors that is not the count of texts, and a vector of the wrong length", async () => {
    const asText = await loadEmbedder(FILE, host(fakeWllama({ embedding: () => [{ embedding: "AAAA" }] }).Wllama));
    await expect(asText.embed(["one"])).rejects.toMatchObject({ code: "BAD_OUTPUT" });

    const fewer = await loadEmbedder(FILE, host(fakeWllama({ embedding: () => [] }).Wllama));
    await expect(fewer.embed(["one"])).rejects.toMatchObject({ code: "BAD_OUTPUT" });

    const short = await loadEmbedder(FILE, host(fakeWllama({ embedding: (texts) => texts.map(() => ({ embedding: [1, 0] })) }).Wllama));
    await expect(short.embed(["one"])).rejects.toMatchObject({ code: "BAD_OUTPUT" });

    const run = (await capture.spans()).filter((span) => span.name === `embeddings ${SEARCH_MODEL.id}`);
    expect(run.every((span) => span.attributes["error.type"] === "BAD_OUTPUT")).toBe(true);
    expect(run).toHaveLength(3);
  });

  it("accepts a vector of any length from a model with no count of numbers", async () => {
    const model: LocalModel = { ...SEARCH_MODEL, id: "other-embeddings", dims: undefined };
    const embedder = await loadEmbedder(FILE, host(fakeWllama({ embedding: (texts) => texts.map(() => ({ embedding: [0.6, 0.8] })) }).Wllama), model);
    expect(await embedder.embed(["one"])).toEqual([[0.6, 0.8]]);
  });

  it("loads the answer model with its context, and answers at temperature 0 with the default count of tokens", async () => {
    const { Wllama, calls } = fakeWllama();
    const chat = await loadChat(FILE, host(Wllama));
    expect(calls.params).toEqual({ n_ctx: 4096, n_gpu_layers: 0 });
    expect(chat.model).toBe(ANSWER_MODEL);

    const messages: ChatMessage[] = [
      { role: "system", content: "Answer from the requests. Cite each one." },
      { role: "user", content: SECRET },
    ];
    expect(await chat.chat(messages)).toBe("The answer [1].");
    expect(await chat.chat(messages, { maxTokens: 64 })).toBe("The answer [1].");
    expect(calls.chats.map((call) => [call.max_tokens, call.temperature])).toEqual([
      [ANSWER_TOKENS, 0],
      [64, 0],
    ]);
    await chat.exit();

    const spans = (await capture.spans()).filter((span) => span.name === `chat ${ANSWER_MODEL.id}`);
    expect(spans[0]?.attributes).toMatchObject({
      "gen_ai.operation.name": "chat",
      "gen_ai.request.max_tokens": ANSWER_TOKENS,
      "gen_ai.request.temperature": 0,
      "gen_ai.usage.input_tokens": 40,
      "gen_ai.usage.output_tokens": 5,
    });
    for (const span of await capture.spans()) expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    // The counts of tokens go only to the spans: a point of the histogram has no count.
    for (const point of (await capture.metricPoints()).filter((each) => each.name === OPERATION_DURATION_METRIC)) {
      expect(Object.keys(point.attributes).some((key) => key.startsWith("gen_ai.usage"))).toBe(false);
    }
  });

  it("gives an empty answer when the model gives no text, and no usage", async () => {
    const none = await loadChat(FILE, host(fakeWllama({ reply: { choices: [] } }).Wllama));
    expect(await none.chat([{ role: "user", content: "x" }])).toBe("");
    const empty = await loadChat(FILE, host(fakeWllama({ reply: { choices: [{ message: { content: null } }] } }).Wllama));
    expect(await empty.chat([{ role: "user", content: "x" }])).toBe("");
    const spans = (await capture.spans()).filter((span) => span.name === `chat ${ANSWER_MODEL.id}`);
    expect(spans.every((span) => span.attributes["gen_ai.usage.input_tokens"] === undefined)).toBe(true);
  });
});

describe("the telemetry of a step", () => {
  it("gives the code of an error, the name of an Error, or _OTHER", () => {
    expect(errorTypeOf(new LocalModelError("CHECK", "x"))).toBe("CHECK");
    expect(errorTypeOf(new LlmError("CONNECTION", "x"))).toBe("CONNECTION");
    expect(errorTypeOf(new TypeError("x"))).toBe("TypeError");
    expect(errorTypeOf("text")).toBe("_OTHER");
  });

  it("gives a thrown value that is not an Error to the caller", async () => {
    await expect(
      observed({ span: "step", metric: OPERATION_DURATION_METRIC, attributes: {} }, async () => {
        throw "a text";
      }),
    ).rejects.toBe("a text");
  });
});
