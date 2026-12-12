/**
 * The tests of the kept files: the check of the size and the SHA-256 as the bytes come, the store, and the telemetry of each keep.
 */
import { createSha256 } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { SpanStatusCode } from "@opentelemetry/api";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { LocalModelError } from "./errors.js";
import { fileOf, keepStream, keptFile, memoryStore, modelStep, modelsFolder, modelUrl, type FileStore, type Sink } from "./keep.js";
import { ANSWER_MODEL, SEARCH_MODEL, type KeptFile, type LocalModel } from "./models.js";
import { KEEP_DURATION_METRIC, KEEP_SPAN } from "./telemetry.js";

const BYTES = new TextEncoder().encode("the bytes of a small model file");
const SHA = createSha256().update(BYTES).digest();
const KEPT: KeptFile = { file: "small.gguf", bytes: BYTES.length, sha256: SHA };

/** This function gives a stream of the bytes in chunks of `size` bytes. */
function streamOf(bytes: Uint8Array, size = 5): ReadableStream<Uint8Array> {
  let at = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= bytes.length) {
        controller.close();
        return;
      }
      controller.enqueue(bytes.slice(at, at + size));
      at += size;
    },
  });
}

/** A sink that records the calls. */
function recordingSink(): Sink & { readonly calls: string[]; readonly chunks: Uint8Array[] } {
  const calls: string[] = [];
  const chunks: Uint8Array[] = [];
  return {
    calls,
    chunks,
    write: async (chunk) => {
      calls.push("write");
      chunks.push(chunk);
    },
    close: async () => {
      calls.push("close");
    },
    abort: async () => {
      calls.push("abort");
    },
  };
}

const okResponse = (bytes: Uint8Array = BYTES): Response => new Response(streamOf(bytes));

describe("keepStream", () => {
  it("keeps a file of the right size and hash, and gives each count of bytes", async () => {
    const sink = recordingSink();
    const counts: number[] = [];
    expect(await keepStream(streamOf(BYTES), KEPT, sink, (bytes) => counts.push(bytes))).toBe("ok");
    expect(sink.calls.at(-1)).toBe("close");
    expect(counts.at(-1)).toBe(BYTES.length);
    expect(Buffer.concat(sink.chunks).equals(Buffer.from(BYTES))).toBe(true);
  });

  it("keeps a file with no known size or hash", async () => {
    expect(await keepStream(streamOf(BYTES), { file: "any.gguf" }, recordingSink())).toBe("ok");
  });

  it("drops a short file, a long file and a file with the wrong hash", async () => {
    const short = recordingSink();
    expect(await keepStream(streamOf(BYTES.slice(1)), KEPT, short)).toBe("wrong-size");
    expect(short.calls.at(-1)).toBe("abort");

    const long = recordingSink();
    const longer = new Uint8Array([...BYTES, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(await keepStream(streamOf(longer), KEPT, long)).toBe("wrong-size");
    expect(long.calls.at(-1)).toBe("abort");
    // The check stops at the first byte past the size: no chunk past the size goes to the sink.
    expect(long.chunks.reduce((sum, chunk) => sum + chunk.length, 0)).toBeLessThanOrEqual(BYTES.length);

    const wrong = recordingSink();
    expect(await keepStream(streamOf(BYTES), { ...KEPT, sha256: "0".repeat(64) }, wrong)).toBe("wrong-hash");
    expect(wrong.calls.at(-1)).toBe("abort");
  });

  it("drops the copy and gives the error of a broken stream", async () => {
    const sink = recordingSink();
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(BYTES.slice(0, 4));
        controller.error(new Error("the connection broke"));
      },
    });
    await expect(keepStream(broken, KEPT, sink)).rejects.toThrow("the connection broke");
    expect(sink.calls.at(-1)).toBe("abort");
  });

  it("gives the error of the stream when the abort of the sink also fails", async () => {
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error("the connection broke"));
      },
    });
    const sink: Sink = { ...recordingSink(), abort: () => Promise.reject(new Error("the sink is gone")) };
    await expect(keepStream(broken, KEPT, sink)).rejects.toThrow("the connection broke");
  });

  it("drops a long file when the stream refuses the cancel", async () => {
    const longer = new Uint8Array([...BYTES, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    let at = 0;
    const stubborn = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(longer.slice(at, at + 5));
        at += 5;
      },
      cancel() {
        throw new Error("the stream cannot stop");
      },
    });
    const sink = recordingSink();
    expect(await keepStream(stubborn, KEPT, sink)).toBe("wrong-size");
    expect(sink.calls.at(-1)).toBe("abort");
  });
});

describe("memoryStore", () => {
  it("keeps a file only at close, and gives no file of the wrong size", async () => {
    const store = memoryStore();
    const sink = await store.open(KEPT);
    await sink.write(BYTES);
    expect(await store.read(KEPT)).toBeUndefined();
    await sink.close();
    expect((await store.read(KEPT))?.size).toBe(BYTES.length);
    expect(await store.read({ ...KEPT, bytes: 1 })).toBeUndefined();
    expect(await store.read({ file: KEPT.file })).toBeDefined();
    expect(await store.names()).toEqual([KEPT.file]);
    await store.remove(KEPT);
    expect(await store.names()).toEqual([]);
  });

  it("keeps no file after abort", async () => {
    const store = memoryStore();
    const sink = await store.open(KEPT);
    await sink.write(BYTES);
    await sink.abort();
    expect(await store.read(KEPT)).toBeUndefined();
  });
});

describe("the URLs of the model files", () => {
  it("give the folder of the site, and no folder when the site has none", () => {
    expect(modelsFolder(undefined)).toBeUndefined();
    expect(modelsFolder("")).toBeUndefined();
    expect(modelsFolder("models")).toBe("/models/");
    expect(modelsFolder("models/", "/app")).toBe("/app/models/");
    expect(modelsFolder("/a/prep-app/models", "/app/")).toBe("/a/prep-app/models/");
    expect(modelsFolder("https://files.example/models")).toBe("https://files.example/models/");
    expect(modelUrl(SEARCH_MODEL, "/models")).toBe("/models/all-MiniLM-L6-v2-Q8_0.gguf");
    expect(modelUrl(SEARCH_MODEL, "/models/")).toBe("/models/all-MiniLM-L6-v2-Q8_0.gguf");
  });

  it("give the name of the file of a URL", () => {
    expect(fileOf("https://files.example/models/a.gguf?download=1#part")).toBe("a.gguf");
    expect(fileOf("/models/b.gguf")).toBe("b.gguf");
    expect(fileOf("c.gguf")).toBe("c.gguf");
  });
});

describe("modelStep", () => {
  it("reads the store before the rule", async () => {
    const store = memoryStore();
    const wifi = { online: true, type: "wifi" };
    expect((await modelStep(ANSWER_MODEL, store, wifi, false)).step).toBe("wait-tap");
    const small: LocalModel = { ...ANSWER_MODEL, file: KEPT.file, bytes: BYTES.length, sha256: SHA };
    await keptFile(small, "/models/small.gguf", store, { fetch: async () => okResponse() });
    expect((await modelStep(small, store, { online: false }, false)).step).toBe("use");
  });
});

describe("keptFile", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    unregister = capture.register();
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await capture.reset();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  const keepSpans = async (): Promise<readonly { name: string; attributes: Record<string, unknown>; status: { code: number } }[]> =>
    (await capture.spans()).filter((span) => span.name === KEEP_SPAN);
  const keepPoints = async (): Promise<readonly { attributes: Readonly<Record<string, unknown>> }[]> =>
    (await capture.metricPoints()).filter((point) => point.name === KEEP_DURATION_METRIC);

  it("gets a file one time, then gives the kept file with no fetch", async () => {
    const store = memoryStore();
    const fetch = vi.fn(async (_url: string) => okResponse());
    const first = await keptFile(KEPT, "/models/small.gguf", store, { fetch });
    const second = await keptFile(KEPT, "/models/small.gguf", store, { fetch });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/models/small.gguf");
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(BYTES);
    expect(second.size).toBe(BYTES.length);

    const spans = await keepSpans();
    expect(spans.map((span) => span.attributes["llm.model.source"])).toEqual(["network", "store"]);
    expect(spans.every((span) => span.attributes["llm.model.file"] === KEPT.file)).toBe(true);
    const points = await keepPoints();
    expect(points.map((point) => point.attributes["llm.model.source"]).sort()).toEqual(["network", "store"]);
  });

  it("uses the global fetch when the call gives none", async () => {
    const fetch = vi.fn(async (_url: string) => okResponse());
    vi.stubGlobal("fetch", fetch);
    await keptFile(KEPT, "/models/small.gguf", memoryStore());
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("refuses an error status with FETCH and the status", async () => {
    const error = await keptFile(KEPT, "/models/small.gguf", memoryStore(), { fetch: async () => new Response("missing", { status: 404 }) }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LocalModelError);
    expect(error).toMatchObject({ code: "FETCH", status: 404 });

    const [span] = await keepSpans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.attributes["error.type"]).toBe("FETCH");
    expect((await keepPoints()).some((point) => point.attributes["error.type"] === "FETCH")).toBe(true);
  });

  it("refuses a failed fetch with FETCH and its cause", async () => {
    const cause = new TypeError("Failed to fetch");
    const error = await keptFile(KEPT, "/models/small.gguf", memoryStore(), {
      fetch: async () => {
        throw cause;
      },
    }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "FETCH", cause });
  });

  it("refuses a file that fails its check, and keeps no part of it", async () => {
    const store = memoryStore();
    const error = await keptFile({ ...KEPT, sha256: "f".repeat(64) }, "/models/small.gguf", store, { fetch: async () => okResponse() }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "CHECK", message: expect.stringContaining("wrong-hash") });
    expect(await store.names()).toEqual([]);
  });

  it("refuses a store that does not keep the file", async () => {
    const forgetful: FileStore = { ...memoryStore(), read: async () => undefined };
    const error = await keptFile(KEPT, "/models/small.gguf", forgetful, { fetch: async () => okResponse() }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "NOT_KEPT" });
  });

  it("puts no byte count and no URL in the metric", async () => {
    await keptFile(KEPT, "/models/small.gguf?token=secret", memoryStore(), { fetch: async () => okResponse() });
    const allowed = new Set(["llm.model.file", "llm.model.source", "error.type"]);
    for (const point of await keepPoints()) expect(Object.keys(point.attributes).filter((key) => !allowed.has(key))).toEqual([]);
    for (const span of await capture.spans()) expect(JSON.stringify(span.attributes)).not.toContain("secret");
  });
});
