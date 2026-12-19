/**
 * The files of a page: a block of `page/1` holds a file reference, and a reader gets the bytes through `media.ref.read`
 * with the rights of the page. Two pages of two workspaces reference one file, and the media store keeps one copy.
 */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import type { PageValue } from "@mark1russell7/render-page";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import type { ComponentRecord } from "@mark1russell7/splay/catalog";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { addMedia, createMediaModule, decodeBase64, mediaRefValue, type MediaRefReadOutput } from "@procedures/media";
import { mediaStore } from "@procedures/media/store";
import { describe, expect, it } from "vitest";
import { NOTE } from "../test/catalog.js";
import { as, MODEL, memoryStore, PAGE_CATALOG, pageOf } from "../test/pages.js";
import { createPagesModule } from "./module.js";
import { pageMediaHolder, type PagesStoreOptions } from "./pages.js";

const MAP = new TextEncoder().encode("the map of the garden and the orchard");
const MAP_ID = sha256Hex(MAP);

/** A component that shows one picture. Its prop `image` is a file reference. */
const PICTURE: ComponentRecord = {
  ...NOTE,
  id: "picture",
  title: "Picture",
  hint: "One picture",
  order: 35,
  props: { type: "object", properties: { image: { type: "object" }, caption: { type: "string" } }, required: ["image"], additionalProperties: false },
  fits: [{ words: ["picture", "image"], weight: 2 }],
  preview: { props: { image: {} } },
};

/** This function gives a page with one picture block that references the map. */
const pictureOf = (title: string): PageValue => ({
  title,
  layout: { column: [{ block: "map" }, { block: "words" }] },
  blocks: { map: { view: "picture", props: { image: mediaRefValue(MAP_ID, { type: "image/png", name: "map.png" }), caption: "The map" } }, words: { view: "note", props: { text: "Hello" } } },
  bindings: {},
  actions: [],
  state: {},
});

/**
 * This function gives a host with two pages: `garden` in the workspace garden and `orchard` in the workspace orchard. Ben
 * reads only garden, Dov reads only orchard, Ana reads both, and Cleo is a reader of garden.
 */
function host() {
  const blobs = blobStore(memoryBytes());
  const media = mediaStore(blobs);
  const pages: PagesStoreOptions = { store: memoryStore(pageOf("garden", "garden", pictureOf("Garden")), pageOf("orchard", "orchard", pictureOf("Orchard"))), workspaces: MODEL };
  const registry = createRegistry(
    createPagesModule({ catalog: [...PAGE_CATALOG, PICTURE], clock: () => Date.UTC(2026, 11, 19), pages }),
    createMediaModule({ store: media, holders: { page: pageMediaHolder(pages) } }),
  );
  const call = async <T = any>(key: string, input: unknown, who: string): Promise<T> => outputValue(await invokePath(key.split("."), input, { registry, principal: as(who) })) as T;
  const read = (who: string, holder: string, path = "/blocks/map/props/image") => call<MediaRefReadOutput>("media.ref.read", { kind: "page", holder, path }, who);
  /** This function uploads the map for one app, and gives the ids that the store asked for. */
  const upload = async (name: string): Promise<readonly string[]> => {
    const { token, missing } = await media.putDocument(name, addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: MAP.length, sha256: MAP_ID }));
    if (missing.length > 0) await media.putChunk(MAP_ID, 0, MAP, token);
    return missing;
  };
  const blobCount = async (): Promise<number> => {
    let count = 0;
    for await (const _key of blobs.blobKeys()) count++;
    return count;
  };
  return { call, read, upload, blobCount };
}

describe("a file reference in a page", () => {
  it("keeps one copy for two pages, and gives the file to a reader only through a page that the reader can read", async () => {
    const { read, upload, blobCount } = host();
    expect(await upload("garden-map")).toEqual([MAP_ID]);
    expect(await upload("orchard-map")).toEqual([]);
    expect(await blobCount()).toBe(1);

    const ben = await read("ben", "garden");
    expect(ben.ok && [ben.file, ben.type, decodeBase64(ben.base64)]).toEqual([MAP_ID, "image/png", MAP]);
    expect((await read("cleo", "garden")).ok).toBe(true);
    expect((await read("dov", "orchard")).ok).toBe(true);
    expect([(await read("ana", "garden")).ok, (await read("ana", "orchard")).ok]).toEqual([true, true]);

    expect(await read("ben", "orchard")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await read("dov", "garden")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await read("nobody", "garden")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await read("ana", "no-such-page")).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("reads only the blocks of the head version", async () => {
    const { call, read, upload } = host();
    await upload("garden-map");
    expect(await read("ana", "garden", "/title")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await read("ana", "garden", "/blocks/words/props/text")).toEqual({ ok: false, code: "NOT_FOUND" });
    const changed = await call("pages.change", { id: "garden", base: 1, changes: [{ op: "block.set", key: "map", field: "props", value: { image: { $file: sha256Hex(new TextEncoder().encode("a new map")) } } }] }, "ana");
    expect(changed).toMatchObject({ ok: true, version: 2 });
    // The head references another file now, so the old map is not readable through this page
    expect(await read("ana", "garden")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect((await read("ana", "orchard")).ok).toBe(true);
  });

  it("refuses a change with a bad file reference, with the check of the media core", async () => {
    const { call } = host();
    const change = (image: unknown) => call("pages.change", { id: "garden", base: 1, changes: [{ op: "block.set", key: "map", field: "props", value: { image } }] }, "ana");
    expect(await change({ $file: "not-an-id" })).toEqual({
      ok: false,
      code: "INVALID",
      problems: [{ pointer: "/blocks/map/props/image/$file", words: "The field $file is the id of a file: a SHA-256 in 64 lowercase hex characters" }],
    });
    expect(await change({ $file: MAP_ID, url: "https://example.com/map.png" })).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/blocks/map/props/image/url" }] });
    expect(await change({ $file: MAP_ID, name: "The new map" })).toMatchObject({ ok: true, version: 2 });
  });
});
