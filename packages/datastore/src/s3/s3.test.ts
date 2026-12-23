/** The tests of the S3 adapter on a bucket in memory: the index, the answers of a server, and the secrets. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it, vi } from "vitest";
import { fakeBucket, type FakeBucketOptions } from "../../test/fake-s3.js";
import { followsModel } from "../../test/key-records.js";
import { openDatastore } from "../contract/index.js";
import type { KeyRecords } from "../key/family.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { s3Records } from "./index-records.js";
import { S3_NAME_BYTES, S3_PROVIDERS, s3Adapter, type S3AdapterOptions, type S3ProviderName } from "./index.js";

const PLACE = { endpoint: "https://s3.example.test/", bucket: "store", region: "test-1", credentials: { accessKeyId: "AKIDPLANTED", secretAccessKey: "secret7f3a", sessionToken: "session7f3a" } };
const text = { type: "text/plain" };
const one = (...list: readonly number[]): Uint8Array => Uint8Array.from(list);

/** This function makes the records of an index in a new bucket. */
function index(provider: S3ProviderName = "aws", options: FakeBucketOptions = {}) {
  const bucket = fakeBucket(options);
  return { ...bucket, records: s3Records({ root: "https://s3.example.test/store", start: "index/ctr-a/", region: "test-1", credentials: PLACE.credentials, fetch: bucket.fetch, provider: S3_PROVIDERS[provider] }) };
}

/** This function opens the files of the container `papers` in a new bucket. */
function open(options: Partial<S3AdapterOptions> = {}, bucket = fakeBucket()) {
  const store = openDatastore({ catalog: SHAPES_CATALOG, adapter: s3Adapter({ ...PLACE, provider: "aws", fetch: bucket.fetch, ...options }) });
  return { ...bucket, store, files: store.bucket("papers") };
}

describe("the index of a bucket", () => {
  it("gives the answers of the model, for each kind of provider", async () => {
    for (const provider of ["aws", "r2", "b2"] as const) {
      await followsModel(() => ({ records: index(provider, { ignoresPreconditions: provider === "b2" }).records }), { expiry: false });
    }
  });

  it("gives the answers of the model on a server that gives short pages, and does not know the start of a list", async () => {
    await followsModel(() => ({ records: index("r2", { ignoresStart: true, page: 2 }).records }), { expiry: false });
  });

  it("keeps the order and the prefixes of long names, and no key is the folder of a different key", async () => {
    const { records, objects } = index();
    const names = ["a".repeat(99), "a".repeat(100), "a".repeat(101), "a".repeat(200), "a".repeat(250), "b"];
    for (const name of [...names].reverse()) await records.write(name, "1", { expected: null });
    const page = async (own: Parameters<NonNullable<KeyRecords["page"]>>[0]) => (await records.page!(own)).map(({ name }) => name);
    expect(await page({ limit: 9 })).toEqual(names);
    expect(await page({ limit: 9, prefix: "a".repeat(100) })).toEqual(names.slice(1, 5));
    expect(await page({ limit: 2, after: "a".repeat(100) })).toEqual(names.slice(2, 4));
    const keys = [...objects.keys()];
    expect(keys.filter((key) => keys.some((other) => other.startsWith(`${key}/`)))).toEqual([]);
    expect(Math.max(...keys.flatMap((key) => key.split("/")).map((part) => part.length))).toBeLessThanOrEqual(255);
  });

  it("does not read the object of a different program", async () => {
    const { records, objects } = index();
    objects.set("index/ctr-a/readme.txt", new Uint8Array(new TextEncoder().encode("hello")));
    await records.write("a", "1", { expected: null });
    expect(await records.page!({ limit: 9 })).toMatchObject([{ name: "a" }]);
  });

  it("leaves a mark after a delete where the provider has no conditional delete, and a new record takes its place", async () => {
    for (const [provider, left] of [["r2", 1], ["aws", 0], ["b2", 0]] as const) {
      const { records, objects } = index(provider);
      await records.write("a", "1", { expected: null });
      expect(await records.write("a", undefined, { expected: (await records.read("a"))!.version })).toBe(true);
      expect([objects.size, await records.read("a"), await records.page!({ limit: 9 })], provider).toEqual([left, undefined, []]);
      expect(await records.write("a", undefined, { expected: null })).toBe(false);
      expect(await records.write("a", "2", { expected: null })).toBe(true);
      expect(await records.read("a")).toMatchObject({ text: "2" });
      expect(await records.write("a", undefined, { expected: null })).toBe("conflict");
    }
  });

  it("gives an error with the status only, when the server refuses a request or gives no ETag", async () => {
    const { records, plant, answer } = index();
    plant(() => answer(403, "<Error><Code>AccessDenied</Code><AWSAccessKeyId>AKIDPLANTED</AWSAccessKeyId></Error>"));
    expect(await rejects(() => records.read("a"), "a read")).toMatchObject({ message: "The S3 server refused GET of the index with the status 403" });
    expect(await rejects(() => records.write("a", "1", { expected: null }), "a write")).toMatchObject({ message: "The S3 server refused PUT of the index with the status 403" });
    expect(await rejects(() => records.page!({ limit: 1 }), "a list")).toMatchObject({ message: "The S3 server refused LIST of the index with the status 403" });
    plant(() => answer(200, "1"));
    expect(await rejects(() => records.read("a"), "a read with no ETag")).toMatchObject({ message: "The S3 server refused GET of the index with the status 200" });
  });
});

describe("the S3 adapter", () => {
  it("lets one of two writers win, when both start with no file", async () => {
    const { files, objects } = open();
    const both = await Promise.allSettled([1, 2].map((n) => files.put("a", one(n), { ...text, expectedVersion: null })));
    expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    // The bytes of the refused write are gone: one record and one chunk stay.
    expect(objects.size).toBe(2);
  });

  it("keeps each write of one process for a provider with no preconditions", async () => {
    const { files } = open({ provider: "b2" }, fakeBucket({ ignoresPreconditions: true }));
    await Promise.all([1, 2, 3, 4].map((n) => files.put(`a${n % 2}`, one(n), text)));
    expect((await files.list()).map(({ name, size }) => [name, size])).toEqual([["a0", 1], ["a1", 1]]);
    expect(await rejects(() => files.put("a0", one(1), { ...text, expectedVersion: null }), "an expected version")).toMatchObject({ code: "NO_CAPABILITY", capability: "file-swap" });
  });

  it("keeps its objects under the folder of the option, for an address with a path", async () => {
    const { files, seen, objects } = open({ prefix: "shop/files/", endpoint: "https://s3.example.test/api/" });
    await files.put("a", one(1), text);
    expect(seen.every(({ url }) => url.startsWith("https://s3.example.test/api/store"))).toBe(true);
    // The bucket in memory takes the first part of the path as its own name.
    expect([...objects.keys()].map((key) => key.split("/").slice(0, 5).join("/")).sort()).toEqual(["store/shop/files/files/ctr-papers0000", "store/shop/files/index/ctr-papers0000"]);
  });

  it("refuses a name that is too long for a key", async () => {
    const { files, seen } = open();
    const name = "\u00e9".repeat(S3_NAME_BYTES / 2);
    await files.put(name, one(1), text);
    expect((await files.get(name))?.bytes).toEqual(one(1));
    const count = seen.length;
    expect(await rejects(() => files.put(`${name}a`, one(1), text), "a long name")).toMatchObject({ code: "BAD_ROWS" });
    expect(seen).toHaveLength(count);
  });

  it("takes the record of a provider that is not in the list, and the fetch of the host", async () => {
    const { fetch, objects } = fakeBucket();
    vi.stubGlobal("fetch", fetch);
    try {
      const store = openDatastore({ catalog: SHAPES_CATALOG, adapter: s3Adapter({ ...PLACE, provider: { ...S3_PROVIDERS.r2, title: "Own" } }) });
      await store.bucket("papers").put("a", one(1), text);
      await store.bucket("papers").delete("a");
    } finally {
      vi.unstubAllGlobals();
    }
    expect([...objects.values()].map(({ byteLength }) => byteLength)).toEqual([1]);
  });
});

describe("the key of the account", () => {
  const SECRETS = ["secret7f3a", "session7f3a", "AKIDPLANTED"];
  const wordsOfError = (error: unknown): string => `${String(error)} ${(error as Error).stack ?? ""} ${JSON.stringify(error)} ${String((error as Error).cause ?? "")}`;

  it("is not in an error of a server that gives no answer, or that repeats the key in its answer", async () => {
    const { files, plant, answer } = open();
    for (const fault of [new TypeError(`fetch failed for https://AKIDPLANTED:secret7f3a@s3.example.test`), answer(403, `<Error><Code>SignatureDoesNotMatch</Code><Message>${SECRETS.join(" ")}</Message></Error>`)]) {
      plant(() => fault);
      for (const call of [() => files.get("a"), () => files.put("a", one(1), text), () => files.list(), () => files.sweep()]) {
        const error = wordsOfError(await rejects(call, "a call"));
        for (const secret of SECRETS) expect(error).not.toContain(secret);
      }
    }
  });

  it("is not in the error of a wrong option", () => {
    for (const wrong of [{ endpoint: "AKIDPLANTED:secret7f3a" }, { endpoint: "ftp://AKIDPLANTED:secret7f3a@host" }, { bucket: "NOT A BUCKET" }, { prefix: "../secret7f3a" }]) {
      const make = (): unknown => s3Adapter({ ...PLACE, provider: "aws", ...wrong });
      expect(make).toThrow(new TypeError("The address, the bucket or the folder of the S3 adapter is not correct"));
    }
  });

  it("is not in an object of the bucket, and the secret is in no request", async () => {
    const { files, objects, seen } = open();
    await files.put("a", one(1), text);
    const all = [...objects].map(([key, bytes]) => key + new TextDecoder().decode(bytes)).join(" ");
    for (const secret of SECRETS) expect(all).not.toContain(secret);
    expect(JSON.stringify(seen)).not.toContain("secret7f3a");
  });
});
