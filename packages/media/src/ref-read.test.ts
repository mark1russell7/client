/**
 * The tests of `media.ref.read`: two documents of two kinds reference one file, the store keeps one copy, and a reader
 * gets the bytes only through a document that the reader can read.
 */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { createRegistry, effectsOf, invokePath, outputValue, type ProcedureContext } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { decodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument } from "./document.js";
import { MediaStoreError } from "./media-store.js";
import { createMediaModule } from "./module.js";
import { mediaRefValue } from "./reference.js";
import type { MediaHolders } from "./ref-read.js";
import { mediaStore } from "./store.js";
import { addMedia } from "./transfer.js";
import type { MediaRefReadOutput } from "./types.js";

const MAP = new TextEncoder().encode("the bytes of one map, in one copy");
const MAP_ID = sha256Hex(MAP);
const OTHER = new TextEncoder().encode("the bytes of another file");
const OTHER_ID = sha256Hex(OTHER);

/** The person of a call, from the metadata of the call. */
const personOf = (context: ProcedureContext): string => String((context.metadata as Readonly<Record<string, unknown>>)["person"]);

/** The upload document of one file: the form that an app sends with media.put. */
function uploadOf(bytes: Uint8Array): MediaDocument {
  return addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: bytes.length, sha256: sha256Hex(bytes) });
}

/**
 * This function makes a host with a page and a board. Ada reads the page, Ben reads the board, and Cy reads neither.
 * The page and the board reference the same map. The page also references a file that the store waits for.
 */
function host(options: { readonly holders?: MediaHolders } = {}) {
  const blobs = blobStore(memoryBytes());
  const store = mediaStore(blobs);
  const page = { blocks: { hero: { view: "image", props: { image: mediaRefValue(MAP_ID, { type: "image/png", name: "map.png" }) } }, later: { view: "image", props: { image: mediaRefValue(OTHER_ID) } } } };
  const board = { shapes: [{ kind: "note", text: "the route" }, { kind: "image", file: mediaRefValue(MAP_ID, { type: "image/png" }) }] };
  const readers: Record<string, Record<string, unknown>> = { page: { p1: page }, board: { b1: board } };
  const rights: Record<string, string> = { ada: "page", ben: "board" };
  const asked: string[] = [];
  const holders: MediaHolders = options.holders ?? {
    page: (id, context) => (asked.push(`page ${id}`), rights[personOf(context)] === "page" ? readers["page"]![id] : undefined),
    board: async (id, context) => (asked.push(`board ${id}`), rights[personOf(context)] === "board" ? readers["board"]![id] : undefined),
  };
  const registry = createRegistry(createMediaModule({ store, holders }));
  const as = (person: string) => async (input: Record<string, unknown>) =>
    outputValue(await invokePath<MediaRefReadOutput>(["media", "ref", "read"], input, { registry, metadata: { person } }), ["media", "ref", "read"]);
  /** This function uploads a file for one owner, as an app does. */
  const upload = async (name: string, bytes: Uint8Array, send = true): Promise<readonly string[]> => {
    const { token, missing } = await store.putDocument(name, uploadOf(bytes));
    if (send && missing.length > 0) await store.putChunk(sha256Hex(bytes), 0, bytes, token);
    return missing;
  };
  const blobKeys = async (): Promise<string[]> => {
    const keys: string[] = [];
    for await (const key of blobs.blobKeys()) keys.push(key);
    return keys;
  };
  return { registry, store, as, upload, blobKeys, asked };
}

/** This function tells if a registry has a procedure of the path. */
const has = (registry: ReturnType<typeof createRegistry>, path: string): boolean => registry.getByPrefix(["media"]).some((entry) => entry.path.join(".") === path);

/** This function calls a procedure and gives its output, or throws its error. */
const call = async (registry: ReturnType<typeof createRegistry>, path: string, input: unknown): Promise<unknown> => outputValue(await invokePath(path.split("."), input, { registry }), path.split("."));

const atPage = { kind: "page", holder: "p1", path: "/blocks/hero/props/image" };
const atBoard = { kind: "board", holder: "b1", path: "/shapes/1/file" };

describe("media.ref.read", () => {
  it("keeps one copy of a file that two documents of two apps reference", async () => {
    const { upload, blobKeys, as } = host();
    expect(await upload("page-upload", MAP)).toEqual([MAP_ID]);
    // The second app sends the same file: the store has its bytes, so the app sends nothing
    expect(await upload("board-upload", MAP)).toEqual([]);
    expect(await blobKeys()).toHaveLength(1);
    const fromPage = await as("ada")(atPage);
    const fromBoard = await as("ben")(atBoard);
    expect(fromPage).toEqual({ ok: true, file: MAP_ID, type: "image/png", size: MAP.length, offset: 0, base64: expect.any(String) });
    expect(fromBoard).toEqual(fromPage);
    expect(fromPage.ok && decodeBase64(fromPage.base64)).toEqual(MAP);
  });

  it("gives the bytes only through a document that the reader can read", async () => {
    const { upload, as } = host();
    await upload("page-upload", MAP);
    expect((await as("ada")(atPage)).ok).toBe(true);
    expect(await as("ada")(atBoard)).toEqual({ ok: false, code: "NOT_FOUND" });
    expect((await as("ben")(atBoard)).ok).toBe(true);
    expect(await as("ben")(atPage)).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await as("cy")(atPage)).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await as("cy")(atBoard)).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("has no read by the id alone", async () => {
    const { registry, upload } = host();
    await upload("page-upload", MAP);
    await expect(call(registry, "media.read", { id: MAP_ID })).rejects.toThrow();
    expect([has(registry, "media.read"), has(registry, "media.ref.read")]).toEqual([false, true]);
  });

  it("keeps media.read for a host with no holders", () => {
    const registry = createRegistry(createMediaModule({ store: mediaStore(blobStore(memoryBytes())) }));
    expect([has(registry, "media.read"), has(registry, "media.ref.read")]).toEqual([true, false]);
  });

  it("is a read procedure that a page can call", () => {
    const procedure = host().registry.getByPrefix(["media"]).find((entry) => entry.path.join(".") === "media.ref.read")!;
    expect(effectsOf(procedure)).toMatchObject({ writes: [], destructive: false, idempotent: true });
    expect(procedure.metadata["page"]).toBe(true);
  });

  it.each<[string, Record<string, unknown>]>([
    ["an unknown kind", { ...atPage, kind: "comment" }],
    ["an unknown document", { ...atPage, holder: "p2" }],
    ["a path with no reference", { ...atPage, path: "/blocks/hero/props" }],
    ["a path that is not in the document", { ...atPage, path: "/blocks/gone/props/image" }],
    ["another file than the caller expects", { ...atPage, file: OTHER_ID }],
  ])("gives NOT_FOUND for %s", async (_name, input) => {
    const { upload, as } = host();
    await upload("page-upload", MAP);
    expect(await as("ada")(input)).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("gives NOT_FOUND for a file that the store does not have, and NOT_COMPLETE for a file that it waits for", async () => {
    const { upload, as } = host();
    expect(await as("ada")(atPage)).toEqual({ ok: false, code: "NOT_FOUND" });
    await upload("later-upload", OTHER, false);
    expect(await as("ada")({ ...atPage, path: "/blocks/later/props/image" })).toEqual({ ok: false, code: "NOT_COMPLETE" });
  });

  it("reads a range, gives the size with length 0, and refuses a range past the end", async () => {
    const { upload, as } = host();
    await upload("page-upload", MAP);
    const part = await as("ada")({ ...atPage, file: MAP_ID, offset: 4, length: 5 });
    expect(part.ok && [part.offset, part.size, new TextDecoder().decode(decodeBase64(part.base64))]).toEqual([4, MAP.length, "bytes"]);
    const size = await as("ada")({ ...atPage, length: 0 });
    expect(size.ok && [size.size, size.base64]).toEqual([MAP.length, ""]);
    expect(await as("ada")({ ...atPage, offset: MAP.length + 1 })).toEqual({ ok: false, code: "BAD_RANGE" });
  });

  it("refuses an input with a bad path, kind or file before it asks a holder", async () => {
    const { as, asked } = host();
    for (const input of [{ ...atPage, path: "blocks" }, { ...atPage, path: "#/blocks" }, { ...atPage, kind: "Page" }, { ...atPage, file: "abc" }, { ...atPage, holder: "" }]) {
      await expect(as("ada")(input)).rejects.toThrow();
    }
    expect(asked).toEqual([]);
  });

  it("gives an error of a holder or of the store to the caller", async () => {
    const failing = host({ holders: { page: () => Promise.reject(new Error("the holder failed")) } });
    await expect(failing.as("ada")(atPage)).rejects.toThrow();
    const broken = host({ holders: { page: () => ({ image: mediaRefValue(MAP_ID) }) } });
    await broken.upload("page-upload", MAP);
    broken.store.read = () => Promise.reject(new MediaStoreError("BAD_HASH", "the bytes changed"));
    const registry = createRegistry(createMediaModule({ store: broken.store, holders: { page: () => ({ image: mediaRefValue(MAP_ID) }) } }));
    await expect(call(registry, "media.ref.read", { kind: "page", holder: "p1", path: "/image" })).rejects.toThrow();
  });

  it.each([
    ["NO_FILE", { ok: false, code: "NOT_FOUND" }],
    ["NOT_COMPLETE", { ok: false, code: "NOT_COMPLETE" }],
    ["BAD_RANGE", { ok: false, code: "BAD_RANGE" }],
  ])("gives the answer of %s from a store of a second copy of the package", async (code, answer) => {
    /** The class of the second copy. Its errors are not an instance of the class of this copy. */
    const SecondCopy = class MediaStoreError extends Error {
      override readonly name = "MediaStoreError";
      readonly code = code;
    };
    const store = mediaStore(blobStore(memoryBytes()));
    store.read = () => Promise.reject(new SecondCopy("a refusal"));
    const registry = createRegistry(createMediaModule({ store, holders: { page: () => ({ image: mediaRefValue(MAP_ID) }) } }));
    expect(await call(registry, "media.ref.read", { kind: "page", holder: "p1", path: "/image" })).toEqual(answer);
  });

  it("runs the hook before with the call, and a throw refuses it", async () => {
    const calls: string[] = [];
    const store = mediaStore(blobStore(memoryBytes()));
    const registry = createRegistry(
      createMediaModule({
        store,
        holders: { page: () => ({ image: mediaRefValue(MAP_ID) }) },
        before: (_ctx, call) => {
          calls.push(call.procedure);
          if (call.procedure === "ref.read" && call.input.holder === "locked") throw new Error("refused by the host");
        },
      }),
    );
    expect(await call(registry, "media.ref.read", { kind: "page", holder: "p1", path: "/image" })).toEqual({ ok: false, code: "NOT_FOUND" });
    await expect(call(registry, "media.ref.read", { kind: "page", holder: "locked", path: "/image" })).rejects.toThrow();
    expect(calls).toEqual(["ref.read", "ref.read"]);
  });
});
