/**
 * The tests of `media.text` and `media.ref.text`: a folder of files goes to a host in one upload, and the host gives the
 * text of each file. A reader gets a text by the same rule as the bytes, and no signal holds a word of a file.
 */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { writeZipEntries } from "@mark1russell7/files/archive";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue, type ProcedureContext } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { fileTextReader } from "./file-text-reader.js";
import type { MediaDocument } from "./document.js";
import { storedText, type FileTextRead } from "./media-text.js";
import { MAX_READ_BYTES, MediaStoreError } from "./media-store.js";
import { createMediaModule, type MediaModuleOptions } from "./module.js";
import { mediaRefValue } from "./reference.js";
import { mediaStore } from "./store.js";
import { MEDIA_ATTRIBUTES, MEDIA_DURATION, MEDIA_FAILURE_EVENT, MEDIA_SCOPE } from "./telemetry.js";
import { pdfOf } from "../test/fixtures/pdf.js";
import { addMedia } from "./transfer.js";
import type { MediaRefTextOutput, MediaTextOutput } from "./types.js";
import { uploadMedia } from "./upload.js";

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** The files of a folder, by name. */
const FOLDER: Readonly<Record<string, Uint8Array>> = {
  "notes/plan9c4e.txt": utf8("The secret9c4e plan"),
  "notes/letter.docx": writeZipEntries([{ name: "word/document.xml", bytes: utf8("<w:p><w:t>Dear harbour</w:t></w:p>") }]),
  "map.pdf": pdfOf("Harbour map"),
  "photo.bin": Uint8Array.of(0, 1, 2),
};

/** This function gives the upload document of a folder: the name and the id of each file in `$data`. */
function documentOf(folder: Readonly<Record<string, Uint8Array>>): MediaDocument {
  const names = Object.keys(folder);
  let document: MediaDocument = { $media: {}, $data: { files: names.map((name) => ({ name, id: null })) } };
  names.forEach((name, i) => {
    const bytes = folder[name]!;
    document = addMedia(document, { path: `/files/${i}/id`, type: "application/octet-stream", size: bytes.length, sha256: sha256Hex(bytes) });
  });
  return document;
}

/** This function makes a host with a store, and gives the call of a procedure of it. */
function host(options: Omit<MediaModuleOptions, "store"> = {}) {
  const store = mediaStore(blobStore(memoryBytes()));
  const registry = createRegistry(createMediaModule({ store, texts: { read: fileTextReader() }, ...options }));
  const call = async <T>(path: string, input: unknown, person = "ada"): Promise<T> => outputValue(await invokePath<T>(path.split("."), input, { registry, metadata: { person } }), path.split("."));
  const has = (path: string): boolean => registry.getByPrefix(["media"]).some((entry) => entry.path.join(".") === path);
  const upload = async (): Promise<void> => {
    const byId = new Map(Object.values(FOLDER).map((bytes) => [sha256Hex(bytes), bytes]));
    await uploadMedia((path, input) => call(path.join("."), input), { name: "folder", document: documentOf(FOLDER), bytesOf: async (id, { start, end }) => byId.get(id)!.slice(start, end) });
  };
  return { store, call, has, upload };
}

const spans = async () => (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === MEDIA_SCOPE);

describe("media.text", () => {
  it("gives the text of each file of an uploaded folder, and the cause for a file with no text", async () => {
    const { call, upload } = host();
    await upload();
    const texts = await Promise.all(Object.entries(FOLDER).map(async ([name, bytes]) => (await call<MediaTextOutput>("media.text", { id: sha256Hex(bytes), name })).text));
    expect(texts).toEqual([
      { state: "ready", text: "The secret9c4e plan", cut: false },
      { state: "ready", text: "Dear harbour", cut: false },
      { state: "ready", text: "Harbour map", cut: false },
      { state: "none", why: expect.any(String) },
    ]);
  });

  it("is there only with a text reader, and never next to the read through a holding document", () => {
    const holders = { page: () => undefined };
    const names = ["media.text", "media.ref.text"];
    const of = (options: Omit<MediaModuleOptions, "store">): boolean[] => names.map((name) => host(options).has(name));
    expect(of({})).toEqual([true, false]);
    expect(of({ holders })).toEqual([false, true]);
    expect(of({ texts: undefined })).toEqual([false, false]);
    expect(of({ holders, texts: undefined })).toEqual([false, false]);
  });

  it("asks the host before each text, and a refusal reads nothing", async () => {
    let reads = 0;
    const { call, upload } = host({
      texts: { read: async () => ((reads += 1), { state: "none", why: "" }) },
      before: (ctx: ProcedureContext, { procedure }) => {
        if (procedure === "text" && (ctx.metadata as Readonly<Record<string, unknown>>)["person"] !== "ada") throw new Error("refused by the host");
      },
    });
    await upload();
    const input = { id: sha256Hex(FOLDER["map.pdf"]!) };
    await expect(call("media.text", input, "cy")).rejects.toThrow("refused by the host");
    expect(reads).toBe(0);
    await call("media.text", input);
    expect(reads).toBe(1);
  });
});

describe("the bytes for a text", () => {
  it("come in parts of at most 4 MiB, in their order", async () => {
    const bytes = Uint8Array.from({ length: MAX_READ_BYTES + 3 }, (_, i) => i % 251);
    const lengths: (number | undefined)[] = [];
    const store = { read: async (id: string, offset = 0, length?: number) => (lengths.push(length), { id, size: bytes.length, offset, bytes: bytes.slice(offset, offset + (length ?? 0)) }) };
    let got: Uint8Array | undefined;
    const read: FileTextRead = async (_name, all) => ((got = all), { state: "none", why: "" });
    expect((await storedText(store, { read }, "a", "")).size).toBe(bytes.length);
    expect(lengths).toEqual([0, MAX_READ_BYTES, 3]);
    expect(Buffer.from(got!).equals(Buffer.from(bytes))).toBe(true);
    // A larger file than the limit gives no byte to the reader
    lengths.length = 0;
    expect((await storedText(store, { read, maxBytes: 10 }, "a", "")).text).toEqual({ state: "none", why: "the file has more than 10 bytes" });
    expect(lengths).toEqual([0]);
  });

  it("give an error when the store ends before the size of the file, not an endless loop", async () => {
    const store = { read: async (id: string, offset = 0) => ({ id, size: 5, offset, bytes: new Uint8Array(0) }) };
    await expect(storedText(store, { read: async () => ({ state: "none", why: "" }) }, "a", "")).rejects.toThrow("no byte at 0 of 5");
  });
});

describe("media.ref.text", () => {
  const LETTER = sha256Hex(FOLDER["notes/letter.docx"]!);
  const page = { file: mediaRefValue(LETTER, { name: "letter.docx" }), gone: mediaRefValue("0".repeat(64)) };
  const holders = { page: (id: string, ctx: ProcedureContext) => (id === "p1" && (ctx.metadata as Readonly<Record<string, unknown>>)["person"] === "ada" ? page : undefined) };

  it("gives the text only to a reader of the document, with the kind of the file from the name in the reference", async () => {
    const { call, upload } = host({ holders });
    await upload();
    const ask = (input: Record<string, unknown>, person?: string) => call<MediaRefTextOutput>("media.ref.text", { kind: "page", holder: "p1", path: "/file", ...input }, person);
    expect(await ask({})).toEqual({ ok: true, file: LETTER, size: FOLDER["notes/letter.docx"]!.length, text: { state: "ready", text: "Dear harbour", cut: false } });
    const none = { ok: false, code: "NOT_FOUND" };
    expect([await ask({}, "cy"), await ask({ kind: "board" }), await ask({ path: "/nothing" }), await ask({ file: "1".repeat(64) }), await ask({ path: "/gone" })]).toEqual([none, none, none, none, none]);
  });

  it("gives NOT_COMPLETE while the store waits for the bytes, and gives each other error to the caller", async () => {
    const { call, store } = host({ holders });
    const input = { kind: "page", holder: "p1", path: "/file" };
    await store.putDocument("folder", documentOf(FOLDER));
    expect(await call("media.ref.text", input)).toEqual({ ok: false, code: "NOT_COMPLETE" });
    store.read = () => Promise.reject(new MediaStoreError("BAD_RANGE", "a range"));
    const broken = createRegistry(createMediaModule({ store, holders, texts: { read: fileTextReader() } }));
    await expect(invokePath(["media", "ref", "text"], input, { registry: broken, metadata: { person: "ada" } }).then((answer) => outputValue(answer))).rejects.toThrow("a range");
  });
});

describe("the telemetry of a text", () => {
  it("has the state of the text and the count of the bytes, with no word, no name and no id", async () => {
    const { call, upload } = host();
    await upload();
    await capture.reset();
    const id = sha256Hex(FOLDER["notes/plan9c4e.txt"]!);
    await call("media.text", { id, name: "plan9c4e.txt" });
    const base = { [MEDIA_ATTRIBUTES.method]: "media.text", [MEDIA_ATTRIBUTES.outcome]: "ok", [MEDIA_ATTRIBUTES.textState]: "ready" };
    const found = await spans();
    expect(found.map(({ name, attributes }) => [name, attributes])).toEqual([["media.text", { ...base, [MEDIA_ATTRIBUTES.bytes]: 19 }]]);
    const { resourceMetrics } = await capture.metricReader.collect();
    const points = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics.filter(({ descriptor }) => descriptor.name === MEDIA_DURATION).flatMap(({ dataPoints }) => dataPoints.map(({ attributes }) => attributes)));
    expect(points).toEqual([base]);
    const text = JSON.stringify([found.map(({ attributes, events, status }) => ({ attributes, events, status })), points]);
    for (const secret of ["9c4e", id]) expect(text).not.toContain(secret);
  });

  it("gives a log record in the trace of a call that fails", async () => {
    const { call } = host();
    await expect(call("media.text", { id: "0".repeat(64) })).rejects.toThrow();
    const [span] = await spans();
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_FAILURE_EVENT);
    expect(records.map(({ spanContext, attributes }) => [spanContext?.traceId, attributes?.[MEDIA_ATTRIBUTES.errorType]])).toEqual([[span?.spanContext().traceId, "NO_FILE"]]);
  });
});
