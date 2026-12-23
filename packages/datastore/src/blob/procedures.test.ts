/**
 * The tests of `datastore.bucket.*`. One person sends a large file, opens a part of it, and finds files by their metadata, on
 * a folder and on a store with the S3 interface. The host decides for each use, and for each upload.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, describeRegistry, invokePath, outputValue } from "@procedures/client";
import { addMedia, createMediaModule, createOwnerToken, decodeBase64, encodeBase64, MAX_READ_BYTES } from "@procedures/media";
import { mediaStore } from "@procedures/media/store";
import { uploadMedia, type MediaCall } from "@procedures/media/upload";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { fakeBucket } from "../../test/fake-s3.js";
import { rowsOf } from "../../test/imports.js";
import { callIn, openStoreHost } from "../../test/open-store.js";
import { schemaAlgebra, type Catalog } from "../catalog/index.js";
import { openDatastore, type FileInfo, type StoreAdapter } from "../contract/index.js";
import type { OpenStoreUse } from "../document/procedures.js";
import { folderAdapter } from "../folder/index.js";
import { memoryAdapter } from "../memory/index.js";
import { s3Adapter } from "../s3/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_SCOPE } from "../telemetry.js";
import type { BucketPutOutput, BucketReadOutput } from "./procedure-schemas.js";
import type { UploadUse } from "./procedures.js";

const EMPTY: Catalog = { workspace: "garden", tables: [], columns: [], links: [] };
const PHOTOS = { id: "ctr-photos0000", shape: "file", name: "photos", title: "Photos", types: ["image/*"], versions: 2 } as const;
const CATALOG: Catalog = {
  ...EMPTY,
  containers: [{ ...PHOTOS, stored: "photos" }],
  fields: [{ id: "fld-plant00000", container: "ctr-photos0000", kind: "field", name: "plant", stored: "plant", order: 0, value: { type: "string" } }],
};

const START = Date.UTC(2026, 0, 1);
let time = START;
const now = (): number => time;
const parent = mkdtempSync(join(tmpdir(), "datastore-bucket-"));
const CONNECTION = { endpoint: "https://s3.example.test", bucket: "store", region: "test-1", provider: "aws", credentials: { accessKeyId: "id", secretAccessKey: "secret" } } as const;

/** This function gives bytes of a pattern. */
const pattern = (size: number): Uint8Array => Uint8Array.from({ length: size }, (_, at) => (at * 37 + (at >> 7)) & 0xff);
const SMALL = encodeBase64(pattern(6));

const PLACE = { store: "garden", container: "photos" };
const FILE = { ...PLACE, name: "a.png" };
const INPUTS = {
  "datastore.bucket.read": FILE,
  "datastore.bucket.versions": FILE,
  "datastore.bucket.put": { ...FILE, type: "image/png", base64: SMALL },
  "datastore.bucket.delete": FILE,
  "datastore.bucket.restore": FILE,
  "datastore.bucket.sweep": PLACE,
};

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});
afterEach(() => capture.reset());
afterAll(async () => {
  rmSync(parent, { recursive: true, force: true });
  context.disable();
  trace.disable();
  unregister();
  await capture.shutdown();
});

/** This function sends a file to a media store in chunks. The connection is cut one time, and `resume` sends the other chunks. */
async function cutUpload(photo: Uint8Array) {
  const media = mediaStore(blobStore(memoryBytes()));
  const registry = createRegistry(createMediaModule({ store: media }));
  const id = sha256Hex(photo);
  let isCut = true;
  const call: MediaCall = async (path, input) => {
    if (isCut && path[1] === "chunk" && (input as { readonly offset: number }).offset > 0) throw new Error("the connection is cut");
    return outputValue(await invokePath([...path], input, { registry }), [...path]);
  };
  const upload = {
    name: "photo",
    document: addMedia({ $media: {}, $data: { photos: [] } }, { path: "/photos/-", type: "image/jpeg", size: photo.length, sha256: id }),
    bytesOf: (_id: string, { start, end }: { readonly start: number; readonly end: number }) => photo.subarray(start, end),
    chunkBytes: 1_000,
    token: createOwnerToken(),
  };
  expect(await rejects(() => uploadMedia(call, { ...upload, tries: 1 }), "the first upload")).toMatchObject({ code: "TOO_MANY_TRIES" });
  return { media, id, resume: () => ((isCut = false), uploadMedia(call, upload)) };
}

describe.each<[string, () => StoreAdapter | Promise<StoreAdapter>]>([
  ["memory", () => memoryAdapter({ now })],
  ["a folder", () => folderAdapter({ root: mkdtempSync(join(parent, "case-")), chunkBytes: 700, now })],
  ["a store with the S3 interface", () => s3Adapter({ ...CONNECTION, fetch: fakeBucket().fetch, chunkBytes: 700, now })],
])("the files of a person on %s", (_name, make) => {
  it("come from an upload that continues after a cut, open in parts, and are found by their metadata", async () => {
    const photo = pattern(3_000);
    const { media, id, resume } = await cutUpload(photo);
    const store = openDatastore({ catalog: CATALOG, adapter: await make() });
    const host = openStoreHost(() => store, { uploadsOf: () => media });
    const call = <T = unknown>(name: string, input: object): Promise<T> => callIn<T>(host, `datastore.bucket.${name}`, { ...PLACE, ...input });
    const put = { name: "2026/fern.jpg", type: "image/jpeg", upload: id, metadata: { plant: "fern" }, expectedVersion: null };

    expect(await call("put", put)).toEqual({ ok: false, code: "NOT_COMPLETE", message: expect.any(String) });
    expect(await call("read", { name: put.name })).toEqual({ ok: true, file: null });
    await resume();
    const info = { name: put.name, type: "image/jpeg", size: 3_000, version: expect.any(String), time: new Date(time).toISOString(), metadata: { plant: "fern" } };
    expect(await call("put", put)).toEqual({ ok: true, info });
    expect(await call("put", put)).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    expect(await call("put", { name: "2026/rose.png", type: "image/png", base64: SMALL, metadata: { plant: "rose" } })).toMatchObject({ ok: true, info: { size: 6 } });

    const part = async (range: object): Promise<unknown> => {
      const { file } = (await call("read", { name: put.name, ...range })) as Extract<BucketReadOutput, { readonly ok: true }>;
      return [file!.info, file!.offset, decodeBase64(file!.base64)];
    };
    expect(await part({ offset: 600, length: 900 })).toEqual([info, 600, photo.slice(600, 1_500)]);
    expect(await part({ offset: 2_990 })).toEqual([info, 2_990, photo.slice(2_990)]);
    expect(await part({ offset: 3_000 })).toEqual([info, 3_000, new Uint8Array(0)]);
    const found = { format: "query/1", from: { table: "photos" }, where: { "photos.plant": "fern", "photos.folder": "2026" }, select: [{ column: "photos.name", as: "name" }] };
    expect(await rowsOf(store, found)).toEqual([{ name: put.name }]);
    await store.close();
  });

  it("have versions, a grace time after a delete, and a sweep of their bytes", async () => {
    const store = openDatastore({ catalog: CATALOG, adapter: await make() });
    const host = openStoreHost(() => store);
    const call = <T = unknown>(name: string, input: object = {}): Promise<T> => callIn<T>(host, `datastore.bucket.${name}`, { ...PLACE, ...input });
    const infos: FileInfo[] = [];
    for (const size of [1, 2, 3]) {
      const answer = await call<BucketPutOutput>("put", { ...FILE, type: "image/png", base64: encodeBase64(pattern(size)) });
      infos.push((answer as Extract<BucketPutOutput, { readonly ok: true }>).info);
    }
    expect(await call("versions", FILE)).toEqual({ ok: true, versions: [infos[2], infos[1]] });
    expect(await call("read", { ...FILE, version: infos[1]!.version })).toEqual({ ok: true, file: { info: infos[1], offset: 0, base64: encodeBase64(pattern(2)) } });
    expect(await call("read", { ...FILE, version: infos[0]!.version })).toEqual({ ok: true, file: null });

    expect(await call("delete", { ...FILE, expectedVersion: infos[1]!.version })).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    expect([await call("delete", { ...FILE, graceSeconds: 60 }), await call("read", FILE)]).toEqual([{ ok: true, changed: true }, { ok: true, file: null }]);
    expect([await call("restore", FILE), await call("read", FILE)]).toMatchObject([{ ok: true, changed: true }, { ok: true, file: { info: infos[2] } }]);
    expect(await call("delete", { ...FILE, graceSeconds: 60 })).toEqual({ ok: true, changed: true });
    time += 61_000;
    expect([await call("restore", FILE), await call("delete", FILE), await call("sweep"), await call("sweep")]).toEqual([{ ok: true, changed: false }, { ok: true, changed: false }, { ok: true, count: 1 }, { ok: true, count: 0 }]);

    expect(await call("put", { ...FILE, type: "image/png", base64: SMALL, seconds: 60 })).toMatchObject({ ok: true });
    time += 61_000;
    expect([await call("read", FILE), await call("sweep")]).toEqual([{ ok: true, file: null }, { ok: true, count: 1 }]);
    await store.close();
  });
});

describe("a bucket", () => {
  it("comes from a change of a person, and then it takes files", async () => {
    const store = openDatastore({ catalog: EMPTY, adapter: memoryAdapter(), changes: schemaAlgebra("garden") });
    const host = openStoreHost(() => store);
    expect(await callIn(host, "datastore.bucket.put", INPUTS["datastore.bucket.put"])).toMatchObject({ ok: false, code: "NO_TABLE" });
    expect(await callIn(host, "datastore.store.change", { store: "garden", changes: [{ op: "add-record", collection: "containers", record: PHOTOS }] })).toMatchObject({ ok: true });
    expect(await callIn(host, "datastore.bucket.put", INPUTS["datastore.bucket.put"])).toMatchObject({ ok: true });
  });

  it("gives at most 4 MiB in one answer, and the next part after it", async () => {
    const store = openDatastore({ catalog: CATALOG, adapter: memoryAdapter() });
    await store.bucket("photos").put("a.png", new Uint8Array(MAX_READ_BYTES + 5), { type: "image/png" });
    const host = openStoreHost(() => store);
    const sizes: number[] = [];
    for (const offset of [0, MAX_READ_BYTES]) {
      const { file } = await callIn<Extract<BucketReadOutput, { readonly ok: true }>>(host, "datastore.bucket.read", { ...FILE, offset });
      sizes.push(decodeBase64(file!.base64)!.byteLength);
    }
    expect(sizes).toEqual([MAX_READ_BYTES, 5]);
    for (const length of [0, MAX_READ_BYTES + 1]) await rejects(() => callIn(host, "datastore.bucket.read", { ...FILE, length }), `the length ${length}`);
  });

  it("refuses bytes that are not base64, a type that it does not permit, and a store with no files", async () => {
    const store = openDatastore({ catalog: CATALOG, adapter: memoryAdapter() });
    const host = openStoreHost(() => store);
    for (const bad of [{ base64: "a" }, { type: "text/plain" }]) expect(await callIn(host, "datastore.bucket.put", { ...INPUTS["datastore.bucket.put"], ...bad })).toMatchObject({ ok: false, code: "BAD_ROWS" });
    expect(await store.bucket("photos").list()).toEqual([]);
    const plain = openDatastore({ catalog: CATALOG, adapter: sqliteAdapter({ catalog: EMPTY }) });
    expect(await callIn(openStoreHost(() => plain), "datastore.bucket.read", FILE)).toMatchObject({ ok: false, code: "NO_CAPABILITY", capability: "file-value" });
  });
});

describe("the access to a bucket", () => {
  it("is a decision of the host for each use, and a write is a different use", async () => {
    const uses: OpenStoreUse[] = [];
    const host = openStoreHost((use) => void uses.push(use) as undefined);
    for (const [path, input] of Object.entries(INPUTS)) expect(await callIn(host, path, input)).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(uses).toEqual(["read", "read", "write", "write", "write", "write"].map((use) => ({ ...PLACE, use })));
    const own = describeRegistry(host).procedures.filter(({ path }) => path.join(".") in INPUTS);
    expect(Object.fromEntries(own.map(({ path, effects }) => [path.at(-1), [effects?.writes, effects?.destructive]]))).toEqual({
      read: [[], false],
      versions: [[], false],
      put: [["datastore"], true],
      delete: [["datastore"], true],
      restore: [["datastore"], false],
      sweep: [["datastore"], true],
    });
  });

  it("takes only an upload that the host gives to the caller, because the hash of a file is not a right", async () => {
    const photo = pattern(1_500);
    const { media, id, resume } = await cutUpload(photo);
    await resume();
    const store = openDatastore({ catalog: CATALOG, adapter: memoryAdapter() });
    const input = { ...FILE, type: "image/png", upload: id };
    const asked: UploadUse[] = [];
    const closed = openStoreHost(() => store, { uploadsOf: (upload) => void asked.push(upload) as undefined });
    const refusal = { ok: false, code: "NOT_FOUND", message: "The host gives no such upload to this caller" };
    expect(await callIn(closed, "datastore.bucket.put", input)).toEqual(refusal);
    expect(asked).toEqual([{ ...PLACE, id }]);
    expect(await callIn(openStoreHost(() => store), "datastore.bucket.put", input)).toEqual(refusal);
    // A caller with no right on the bucket learns nothing about an upload.
    expect(await callIn(openStoreHost(() => undefined, { uploadsOf: () => expect.unreachable("the host gave no store") }), "datastore.bucket.put", input)).toMatchObject({ code: "NOT_FOUND" });
    const open = openStoreHost(() => store, { uploadsOf: () => media });
    expect(await callIn(open, "datastore.bucket.put", { ...input, upload: sha256Hex("other") })).toEqual(refusal);
    expect(await store.bucket("photos").list()).toEqual([]);
    expect(await callIn(open, "datastore.bucket.put", input)).toMatchObject({ ok: true, info: { size: 1_500 } });
    const broken = openStoreHost(() => store, { uploadsOf: () => ({ read: async () => Promise.reject(new Error("the disk is broken")) }) });
    expect(await rejects(() => callIn(broken, "datastore.bucket.put", input), "a fault of the media store")).toMatchObject({ message: "the disk is broken" });
  });

  it("refuses a file with two sources of its bytes, and a file with none", async () => {
    const host = openStoreHost(() => expect.unreachable("a bad input opens no store"));
    const plain = { ...FILE, type: "image/png" };
    for (const bad of [plain, { ...plain, base64: SMALL, upload: sha256Hex("a") }, { ...plain, upload: "../photo" }]) await rejects(() => callIn(host, "datastore.bucket.put", bad), JSON.stringify(bad));
  });
});

describe("the telemetry of a bucket", () => {
  it("has the count of the files and of the bytes, and no name or metadata", async () => {
    const store = openDatastore({ catalog: CATALOG, adapter: memoryAdapter() });
    const host = openStoreHost(() => store);
    const file = { ...PLACE, name: "secret-name.png" };
    await callIn(host, "datastore.bucket.put", { ...file, type: "image/png", base64: SMALL, metadata: { plant: "secret-plant" } });
    await callIn(host, "datastore.bucket.read", { ...file, offset: 2 });
    await callIn(host, "datastore.bucket.read", { ...file, name: "secret-other.png" });
    await callIn(host, "datastore.bucket.delete", { ...file, expectedVersion: null });
    const spans = (await capture.spans()).filter(({ attributes, instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE && String(attributes[A.method]).startsWith("datastore.bucket."));
    expect(spans.map(({ attributes }) => [attributes[A.method], attributes[A.outcome], attributes[A.rows], attributes[A.fileBytes], attributes[A.problemCodes]])).toEqual([
      ["datastore.bucket.put", "ok", 1, 6, undefined],
      ["datastore.bucket.read", "ok", 1, 4, undefined],
      ["datastore.bucket.read", "ok", 0, undefined, undefined],
      ["datastore.bucket.delete", "problems", undefined, undefined, ["VERSION_CONFLICT"]],
    ]);
    expect(JSON.stringify((await capture.spans()).map(({ name, attributes, events }) => [name, attributes, events]))).not.toContain("secret-");
  });
});
