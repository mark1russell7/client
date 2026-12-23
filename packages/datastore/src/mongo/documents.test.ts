/** The document containers of the MongoDB adapter on a fake server: the definitions, the writes of two programs, and the errors of the server. */

import { seedOf } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DOCS, documentCatalog, fieldRecord, NESTED } from "../../test/documents.js";
import { FakeServer, fakeClient } from "../../test/fake-mongo.js";
import type { Catalog } from "../catalog/index.js";
import { openDatastore, type Datastore, type DocumentWriteOptions } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG, TO_CATALOG } from "../testing/fixtures.js";
import { documentCollection } from "./definitions.js";
import { mongoAdapter } from "./index.js";

let time = Date.parse("2026-01-01T00:00:00Z");
const now = (): number => time;

/** This function opens a datastore of the database `fake`. */
const open = async (server: FakeServer, catalog: Catalog, options: { prefix?: string } = {}): Promise<Datastore<Catalog>> =>
  openDatastore({ catalog, adapter: await mongoAdapter({ client: fakeClient(server), database: "fake", catalog, now, ...options }), changes: TO_CATALOG });

/** A catalog with one table and the container with nested fields. */
const FULL: Catalog = documentCatalog({ ...NESTED, tables: CONTRACT_CATALOG.tables, columns: CONTRACT_CATALOG.columns, links: CONTRACT_CATALOG.links });
const NAME = "fake/docs";
const settings = (catalog: Catalog, more: object): Catalog => ({ ...catalog, containers: catalog.containers!.map((one) => (one.id === DOCS ? { ...one, ...more } : one)) });

describe("the definitions of the collections", () => {
  it("come from the catalog at the open, and a second open changes nothing", async () => {
    const server = new FakeServer();
    await (await open(server, FULL)).close();
    expect(server.options.get(NAME)).toMatchObject({ validator: { $jsonSchema: { type: "object", required: ["title"], additionalProperties: false } } });
    const specs = server.indexes.get(NAME)!.map(({ name, ...spec }) => ({ ...spec, name: String(name).replace(/:[^:]*$/, "") }));
    expect(specs).toEqual([
      { name: "dx:key:key-buyer00000", key: { "buyer.mail": 1, "buyer.active": 1 }, unique: true, partialFilterExpression: { "buyer.mail": { $type: "string" }, "buyer.active": { $type: "bool" } } },
      { name: "dx:value:idx-lines00000", key: { "lines.sku": 1, "lines.n": 1 } },
      { name: "dx:text:idx-words00000", key: { title: "text", tags: "text" }, default_language: "none", language_override: "_datastore_language" },
      { name: "dx:end:time", key: { _ends: 1 }, expireAfterSeconds: 0 },
    ]);
    const steps = server.steps.length;
    await (await open(server, FULL)).close();
    expect(server.steps).toHaveLength(steps);
  });

  it("have the type of each key field, so an empty value has no place in the key", async () => {
    const server = new FakeServer();
    const catalog = documentCatalog({ fields: [fieldRecord("n", { type: "integer" })], keys: [{ id: "key-n000000000", container: DOCS, name: "n", fields: ["fld-n000000000"] }] });
    const store = await open(server, catalog);
    expect(server.indexes.get(NAME)![0]).toMatchObject({ key: { n: 1 }, unique: true, partialFilterExpression: { n: { $type: "number" } } });
    await store.close();
  });

  it("follow a change: a new validator, a changed index, and no step for a table that stays", async () => {
    const server = new FakeServer();
    const store = await open(server, FULL);
    const before = server.steps.length;
    const next: Catalog = { ...store.catalog, fields: [...FULL.fields!, fieldRecord("more", { type: "number" })], indexes: [{ ...FULL.indexes![0]!, fields: ["fld-more000000"] }, { ...FULL.indexes![1]!, dropped: true }] };
    expect(await store.change([next])).toMatchObject({ ok: true });
    expect(server.steps.slice(before).filter((step) => step.includes("docs")).map((step) => step.replace(/:[^:]*$/, ""))).toEqual([`collMod ${NAME}`, `drop-index ${NAME} dx:value:idx-lines00000`, `drop-index ${NAME} dx:text:idx-words00000`, `make-index ${NAME} dx:value:idx-lines00000`]);
    expect((server.options.get(NAME)!["validator"] as { $jsonSchema: { properties: object } }).$jsonSchema.properties).toHaveProperty("more");
    await store.close();
  });

  it("give a collection the validator when a different program made it with none", async () => {
    const server = new FakeServer();
    server.docs(NAME);
    await (await open(server, FULL)).close();
    expect(server.options.get(NAME)).toHaveProperty("validator");
  });

  it("start again when a different program makes the collection at the same time", async () => {
    const server = new FakeServer();
    const [first, second] = await Promise.all([open(server, FULL), open(server, FULL)]);
    expect(server.steps.filter((step) => step === `make ${NAME}`)).toHaveLength(1);
    await first.documents("docs").set("a", { title: "one" });
    expect((await second.documents("docs").get("a"))?.value).toEqual({ title: "one" });
    await Promise.all([first.close(), second.close()]);
  });

  it("have the sizes and the times as the server keeps them, so a second open changes nothing", async () => {
    const at = { timeField: "fld-day0000000", timeLimit: { seconds: 60.5, field: "fld-day0000000" } };
    const timed = settings({ ...FULL, keys: [], indexes: [] }, at);
    for (const [catalog, options] of [
      [settings(FULL, { sizeLimit: { bytes: 5000 } }), { capped: true, size: 5120 }],
      [settings(FULL, { sizeLimit: { bytes: 10, records: 3 } }), { capped: true, size: 4096, max: 3 }],
      [timed, { timeseries: { timeField: "_at" }, expireAfterSeconds: 61 }],
      [settings(timed, { ...at, timeLimit: { ...at.timeLimit, seconds: 5e9 } }), { timeseries: { timeField: "_at" } }],
    ] as const) {
      const server = new FakeServer();
      await (await open(server, catalog)).close();
      const { validator: _validator, ...rest } = server.options.get(NAME)!;
      expect(rest).toEqual(options);
      const steps = server.steps.length;
      await (await open(server, catalog)).close();
      expect(server.steps).toHaveLength(steps);
    }
  });

  it("change the numbers of the blocks, and take a limit away", async () => {
    const server = new FakeServer();
    const store = await open(server, settings(FULL, { sizeLimit: { bytes: 5000, records: 3 } }));
    await store.change([settings(store.catalog, { sizeLimit: { bytes: 9000 } })]);
    expect(server.options.get(NAME)).toMatchObject({ size: 9216, max: 0 });
    const steps = server.steps.length;
    await (await open(server, store.catalog)).close();
    expect(server.steps).toHaveLength(steps);
    await store.close();
    const other = new FakeServer();
    const timed = await open(other, settings({ ...FULL, keys: [], indexes: [] }, { timeField: "fld-day0000000", timeLimit: { seconds: 60, field: "fld-day0000000" } }));
    await timed.change([{ ...timed.catalog, containers: timed.catalog.containers!.map(({ timeLimit: _limit, ...one }) => one) }]);
    expect(other.options.get(NAME)).not.toHaveProperty("expireAfterSeconds");
    await timed.close();
  });

  it("have the prefix and the stored name of the namespace in the name", async () => {
    expect([documentCollection({ stored: "a" }), documentCollection({ stored: "a", namespace: "space" }, "p_")]).toEqual(["a", "p_space.a"]);
    const server = new FakeServer();
    const store = await open(server, FULL, { prefix: "p_" });
    await store.documents("docs").set("a", { title: "one" });
    expect([...server.docs("fake/p_docs").values()]).toEqual([{ _id: "a", _version: expect.any(String) as string, title: "one" }]);
    await store.close();
  });
});

describe("the writes of documents", () => {
  it("give a conflict when a different program writes between the read and the write", async () => {
    const server = new FakeServer();
    const store = await open(server, FULL);
    const docs = store.documents("docs");
    await docs.set("a", { title: "one" });
    const { version } = (await docs.get("a"))!;
    // The second write starts before the first one ends, so its read finds the old version.
    const results = await Promise.allSettled([docs.set("a", { title: "two" }, { expectedVersion: version }), docs.set("a", { title: "three" }, { expectedVersion: version })]);
    expect(results.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
    expect((results[1] as PromiseRejectedResult).reason).toMatchObject({ code: "VERSION_CONFLICT" });
    await store.close();
  });

  it("free the values of a key when the time of a document ended", async () => {
    const server = new FakeServer();
    const store = await open(server, FULL);
    const docs = store.documents("docs");
    const buyer = { mail: "a@example.com", active: true };
    await docs.set("a", { title: "one", buyer }, { seconds: 5 });
    await rejects(() => docs.set("b", { title: "two", buyer }), "a value two times");
    time += 5_000;
    await docs.set("b", { title: "two", buyer });
    expect([await docs.get("a"), server.docs(NAME).size]).toEqual([undefined, 1]);
    await store.close();
  });

  it("write a new document over an ended one in a container with a time, and the read gives the new one", async () => {
    const server = new FakeServer();
    const store = await open(server, settings({ ...FULL, keys: [], indexes: [] }, { timeField: "fld-day0000000", timeLimit: { seconds: 86_400, field: "fld-day0000000" } }));
    const docs = store.documents("docs");
    const day = (n: number): string => new Date(time + n * 86_400_000).toISOString().slice(0, 10);
    await docs.set("a", { title: "old", day: day(0) });
    time += 86_400_000;
    await docs.set("a", { title: "new", day: day(0) });
    expect([(await docs.get("a"))?.value["title"], server.docs(NAME).size]).toEqual(["new", 2]);
    expect((await docs.span()).map(({ value }) => value["title"])).toEqual(["new"]);
    await store.close();
  });

  it("give the refusal of the validator with no value in it, and a different error of the server as it is", async () => {
    const server = new FakeServer();
    const store = await open(server, FULL);
    server.options.set(NAME, { validator: { $jsonSchema: { required: ["never"] } } });
    const error = await rejects(() => store.documents("docs").set("a", { title: "secret" }), "the write");
    expect(error).toMatchObject({ code: "BAD_ROWS", message: expect.not.stringContaining("secret") as string });
    server.writeError = Object.assign(new Error("not authorized"), { code: 13 });
    for (const options of [{}, { expectedVersion: null }]) expect(await rejects(() => store.documents("docs").set("a", { title: "a" }, options), "the write")).toBe(server.writeError);
    await store.close();
  });

  it("do the same as the memory adapter", async () => {
    const id = fc.constantFrom("a", "b", "c");
    const title = fc.constantFrom("red kite", "blue kite", "boat");
    const mail = fc.option(fc.constantFrom("x", "y"), { nil: undefined });
    const step = fc.oneof(
      { weight: 6, arbitrary: fc.record({ op: fc.constant("set" as const), id, title, mail, expected: fc.constantFrom("none", "none", "absent", "current", "stale"), seconds: fc.constantFrom(undefined, undefined, 1, 3) }) },
      { weight: 2, arbitrary: fc.record({ op: fc.constant("delete" as const), id, expected: fc.constantFrom("none", "absent", "current", "stale") }) },
      { weight: 2, arbitrary: fc.record({ op: fc.constant("wait" as const), id }) },
    );
    const kinds = fc.constantFrom({}, { timeLimit: { seconds: 2 } }, { sizeLimit: { bytes: 100_000, records: 2 } });
    await fc.assert(
      fc.asyncProperty(kinds, fc.array(step, { minLength: 1, maxLength: 12 }), async (kind, steps) => {
        const catalog = settings(FULL, kind);
        const stores = [openDatastore({ catalog, adapter: memoryAdapter({ now }) }), await open(new FakeServer(), catalog)];
        for (const one of steps) {
          if (one.op === "wait") time += 1_000;
          const outcomes = await Promise.all(
            stores.map(async (store) => {
              const docs = store.documents("docs");
              if (one.op === "wait") return undefined;
              const current = (await docs.get(one.id))?.version ?? null;
              const expected = one.expected === "none" ? {} : { expectedVersion: { absent: null, current, stale: "stale" }[one.expected as "stale"] };
              if (one.op === "delete") return docs.delete(one.id, expected).catch((error: unknown) => (error as { code: string }).code);
              const options: DocumentWriteOptions = { seconds: "sizeLimit" in kind ? undefined : one.seconds, ...expected };
              return docs.set(one.id, { title: one.title, ...(one.mail === undefined ? {} : { buyer: { mail: one.mail, active: true } }) }, options).then(() => "done", (error: unknown) => (error as { code: string }).code);
            }),
          );
          expect(outcomes[1]).toEqual(outcomes[0]);
          const [memory, mongo] = await Promise.all(stores.map(async (store) => ({ list: (await store.documents("docs").list()).map(({ id: key, value }) => [key, value]), kites: (await store.documents("docs").search("kite")).map(({ id: key }) => key).sort() })));
          expect(mongo).toEqual(memory);
        }
        await Promise.all(stores.map((store) => store.close()));
      }),
      { seed: seedOf("datastore: the documents of MongoDB and memory"), numRuns: 150 },
    );
  });
});
