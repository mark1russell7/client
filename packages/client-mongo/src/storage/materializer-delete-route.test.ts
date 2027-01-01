/**
 * The partitions that a delete reaches: with a pre-image, with a rule in `storageSources`, and with neither.
 *
 * The first tests use a fake database, so they always run and they count each pass at 1, 100 and 1,000 partitions. The last
 * test uses a real MongoDB: set `MONGO_TEST_URL` to a replica set. It skips on a single server.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoClient, type Db, type Document } from "mongodb";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { ms } from "@procedures/client";
import { DEFAULT_STORED_FORM, SEPARATOR } from "./document-storage.js";
import { identityPartition, ViewMaterializer, type ViewMaterializerOptions, type ViewStorageSource } from "./materializer.js";
import { BROADCAST_PARTITIONS } from "./view-telemetry.js";
import { fakeViewDb, SOURCE } from "../../test/fake-views.js";

type Warning = { message: string; fields: Record<string, unknown> };

const partitionAt = (index: number): string => `t${index}`;
const allOf = (partitions: number): string[] => Array.from({ length: partitions }, (_, index) => partitionAt(index));
/** The stored id of a document in the default form. */
const storedId = (partition: string, id: string): string => DEFAULT_STORED_FORM.storedId(partition, id) as string;

const viewOf = (partition: string): Document => ({ _id: `v-${partition}`, _part: partition, collections: [SOURCE], pipeline: [{ $group: { _id: "$kind", total: { $sum: "$n" } } }], targetCollection: "sums" });

/** A rule whose form reads the partition from a field of the document. The key of a delete does not have that field. */
const fieldRule: ViewStorageSource = { form: { partitionOf: (doc) => (typeof doc["_part"] === "string" ? doc["_part"] : undefined) }, viewPartitionOf: identityPartition };

/** A materializer on a fake database, with one view for each partition. `passes` has the partition of each pass. */
async function routedViews(partitions: number, options: { images?: boolean; checked?: Promise<void>; storageSources?: ViewMaterializerOptions["storageSources"] } = {}) {
  const passes: string[] = [];
  const warnings: Warning[] = [];
  const { db, streams } = fakeViewDb({
    documents: allOf(partitions).map(viewOf),
    // The first command of a run reads the status of its view. The run ends there: these tests count the runs
    onRead: ([stage]) => {
      passes.push((stage!["$match"] as Document)["_part"] as string);
      throw new Error("the fake runs no pipeline");
    },
    listCollections: async () => (await options.checked, [{ name: SOURCE, options: options.images ? { changeStreamPreAndPostImages: { enabled: true } } : {} }]),
  });
  const materializer = new ViewMaterializer({
    db: () => db,
    debounce: ms(5),
    logger: { log: (level, message, fields) => void (level === "warn" && warnings.push({ message, fields: fields ?? {} })) },
    ...(options.storageSources ? { storageSources: options.storageSources } : {}),
  });
  const started = materializer.start();
  // With a start check that waits, the test gives its changes before the start ends
  if (options.checked) await expect.poll(() => materializer["started"]).toBe(true);
  else await started;
  passes.length = 0;
  return {
    warnings,
    started,
    /** This function gives the changes to the stream of the source, and waits for the passes. It gives the partition of each pass, sorted. */
    async after(...changes: Document[]): Promise<string[]> {
      for (const change of changes) streams.get(SOURCE)!.emit("change", change);
      while (materializer["timers"].size > 0 || materializer.inFlight() > 0) await new Promise((resolve) => setTimeout(resolve, 5));
      return passes.splice(0).sort();
    },
    end: () => materializer.stop(),
  };
}

const deleted = (partition: string, id = "x", image = false): Document => ({ operationType: "delete", documentKey: { _id: storedId(partition, id) }, ...(image ? { fullDocumentBeforeChange: { _id: storedId(partition, id), _part: partition } } : {}) });

describe("the passes of a delete, for each way to its partition", () => {
  it.each([1, 100, 1_000])("at %i partitions, a pre-image or a rule gives one pass, and neither gives a pass in each partition", async (partitions) => {
    const last = partitionAt(partitions - 1);
    const hot = (image: boolean): Document[] => Array.from({ length: 100 }, (_, n) => deleted(last, String(n), image));

    const none = await routedViews(partitions);
    expect(await none.after(deleted(last))).toEqual(allOf(partitions).sort());
    // The debounce joins the burst, so a burst in one partition costs the same passes as one delete
    expect(await none.after(...hot(false))).toEqual(allOf(partitions).sort());
    await none.end();

    const image = await routedViews(partitions, { images: true });
    expect(await image.after(deleted(last, "x", true))).toEqual([last]);
    expect(await image.after(...hot(true))).toEqual([last]);
    await image.end();

    const rule = await routedViews(partitions, { storageSources: { [SOURCE]: identityPartition } });
    expect(await rule.after(deleted(last))).toEqual([last]);
    expect(await rule.after(...hot(false))).toEqual([last]);
    // One delete in each partition has work in each partition, so no route makes it smaller
    expect(await rule.after(...allOf(partitions).map((partition) => deleted(partition)))).toEqual(allOf(partitions).sort());
    await rule.end();
  });

  it("asks the rule a fixed number of times for each delete, not one time for each partition", async () => {
    let asked = 0;
    const views = await routedViews(1_000, { storageSources: { [SOURCE]: (partition) => (asked++, partition) } });
    expect(await views.after(deleted("t7"))).toEqual(["t7"]);
    expect(asked).toBe(1);
    await views.end();
  });

  it("with a rule, keeps the old partition and the new partition of a change that can move a document", async () => {
    const key = { _id: storedId("t1", "x") };
    const moved = { ...key, _part: "t2" };
    // This form reads the id only, so the storage partition stays t1 and the views read the document in t2
    const idForm: ViewStorageSource["form"] = { partitionOf: (doc) => String(doc["_id"]).split(SEPARATOR)[0] };
    const views = await routedViews(4, { storageSources: { [SOURCE]: { form: idForm, viewPartitionOf: identityPartition } } });
    expect(await views.after({ operationType: "replace", documentKey: key, fullDocument: { ...key, _part: "t1" } })).toEqual(["t1"]);
    expect(await views.after({ operationType: "update", documentKey: key, fullDocument: moved, updateDescription: { updatedFields: { _part: "t2" } } })).toEqual(["t1", "t2"]);
    await views.end();

    // The form reads the partition of a document from its field, and of a key from its id: the two differ after a move
    const form: ViewStorageSource["form"] = { partitionOf: (doc) => (typeof doc["_part"] === "string" ? doc["_part"] : String(doc["_id"]).split(SEPARATOR)[0]) };
    const moves = await routedViews(4, { storageSources: { [SOURCE]: { form, viewPartitionOf: identityPartition } } });
    expect(await moves.after({ operationType: "replace", documentKey: key, fullDocument: { ...key, _part: "t2" } })).toEqual(allOf(4));
    await moves.end();
  });
});

describe("the record of a delete that reaches each partition", () => {
  const RUNTIME = "A delete told no partition: it runs a pass in each partition of its source";

  it("warns once when the rule of a source gives no partition for the key of a delete", async () => {
    const views = await routedViews(3, { storageSources: { [SOURCE]: fieldRule } });
    // The start cannot tell it: the source has a rule
    expect(views.warnings).toEqual([]);
    expect(await views.after(deleted("t1"))).toEqual(allOf(3));
    expect(await views.after(deleted("t2"))).toEqual(allOf(3));
    expect(views.warnings).toEqual([{ message: RUNTIME, fields: { component: "materializer", collection: SOURCE, operation: "delete", partitions: 3, rule: true } }]);
    await views.end();
  });

  it("names the error of a rule that fails, and not a key with no partition", async () => {
    const failure = new TypeError("the map has no such partition");
    const views = await routedViews(3, { storageSources: { [SOURCE]: () => {
      throw failure;
    } } });
    expect(await views.after(deleted("t1"), deleted("t2"))).toEqual(allOf(3));
    expect(views.warnings).toEqual([{ message: RUNTIME, fields: { component: "materializer", collection: SOURCE, operation: "delete", partitions: 3, rule: true, error: failure } }]);
    await views.end();
  });

  it("names the error of a rule that fails on a replace, in the line and in the metric", async () => {
    const failure = new TypeError("the map has no such partition");
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const views = await routedViews(3, { storageSources: { [SOURCE]: () => {
        throw failure;
      } } });
      const replaced = { operationType: "replace", documentKey: { _id: storedId("t1", "x") }, fullDocument: { _id: storedId("t1", "x"), _part: "t1" } };
      expect(await views.after(replaced, replaced)).toEqual(allOf(3));
      expect(views.warnings).toEqual([{ message: "A change told no partition: it runs a pass in each partition of its source", fields: { component: "materializer", collection: SOURCE, operation: "replace", partitions: 3, rule: true, error: failure } }]);
      await views.end();
      const points = (await capture.metricPoints()).filter((point) => point.name === BROADCAST_PARTITIONS);
      expect(points).toMatchObject([{ attributes: { "db.operation.name": "replace", "error.type": "TypeError" }, value: { count: 2, sum: 6 } }]);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("writes no line for a replace that tells no partition when no rule fails", async () => {
    const views = await routedViews(3, { storageSources: { [SOURCE]: () => undefined } });
    expect(await views.after({ operationType: "replace", documentKey: { _id: "x" }, fullDocument: { _id: storedId("t1", "x"), _part: "t1" } })).toEqual(allOf(3));
    expect(views.warnings).toEqual([]);
    await views.end();
  });

  it("warns once when a source with pre-images gives a delete with no image", async () => {
    const views = await routedViews(3, { images: true });
    expect(await views.after(deleted("t1", "x", true))).toEqual(["t1"]);
    expect(views.warnings).toEqual([]);
    expect(await views.after(deleted("t1"), deleted("t2"))).toEqual(allOf(3));
    expect(views.warnings).toEqual([{ message: RUNTIME, fields: { component: "materializer", collection: SOURCE, operation: "delete", partitions: 3, rule: false } }]);
    await views.end();
  });

  it("writes no second line for a source with neither, because the start names it", async () => {
    const views = await routedViews(3);
    await views.after(deleted("t1"));
    expect(views.warnings.map((line) => line.message)).toEqual(["A delete in this source runs a pass in each partition: turn on pre-images, or give storageSources"]);
    await views.end();
  });

  it("lets the start check write its line when a delete comes during that check", async () => {
    let end = (): void => undefined;
    const checked = new Promise<void>((resolve) => (end = resolve));
    const views = await routedViews(3, { checked });
    expect(await views.after(deleted("t1"))).toEqual(allOf(3));
    expect(views.warnings).toEqual([]);
    end();
    await views.started;
    await views.after(deleted("t2"));
    expect(views.warnings.map((line) => line.message)).toEqual(["A delete in this source runs a pass in each partition: turn on pre-images, or give storageSources"]);
    await views.end();
  });

  it("writes nothing for a source of one partition, or for a delete that tells its partition", async () => {
    const one = await routedViews(1, { storageSources: { [SOURCE]: fieldRule } });
    await one.after(deleted("t0"));
    expect(one.warnings).toEqual([]);
    await one.end();
    const ruled = await routedViews(3, { storageSources: { [SOURCE]: identityPartition } });
    await ruled.after(deleted("t0"));
    expect(ruled.warnings).toEqual([]);
    await ruled.end();
  });

  it("records each such change with the partitions that it reaches, and no id of a document", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const views = await routedViews(3, { storageSources: { [SOURCE]: fieldRule } });
      await views.after(deleted("t1", "zq-private"), deleted("t2", "zq-private"));
      await views.after({ operationType: "insert", documentKey: { _id: "n" }, fullDocument: { _id: "n", _part: "t1" } });
      await views.end();
      const points = (await capture.metricPoints()).filter((point) => point.name === BROADCAST_PARTITIONS);
      expect(points).toMatchObject([{ type: "histogram", attributes: { "db.collection.name": SOURCE, "db.operation.name": "delete" }, value: { count: 2, sum: 6 } }]);
      expect(JSON.stringify(points)).not.toContain("zq-private");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});

const url = process.env["MONGO_TEST_URL"];

describe.skipIf(url === undefined)("the partitions of a delete on MongoDB", () => {
  let client: MongoClient;
  let replicaSet = false;
  const dbs: Db[] = [];

  beforeAll(async () => {
    client = new MongoClient(url!);
    await client.connect();
    replicaSet = typeof (await client.db("admin").command({ hello: 1 }))["setName"] === "string";
    if (!replicaSet && process.env["MONGO_TEST_TOPOLOGY"] === "replica-set") throw new Error("MONGO_TEST_TOPOLOGY is replica-set, but the test database is a single server");
  });

  afterAll(async () => {
    for (const db of dbs) await db.dropDatabase().catch(() => undefined);
    await client.close();
  });

  it.for([
    { route: "rule", reached: ["t2"] },
    { route: "image", reached: ["t2"] },
    { route: "none", reached: allOf(4) },
    { route: "field rule", reached: allOf(4) },
  ])("a delete with the route $route reaches the views of $reached and no other view", { timeout: 30_000 }, async ({ route, reached }, context) => {
    if (!replicaSet) return context.skip("change streams need a replica set");
    const name = `client_mongo_route_${process.pid}_${Date.now()}_${dbs.length}`;
    const db = client.db(name);
    dbs.push(db);
    if (route === "image") await db.createCollection(SOURCE, { changeStreamPreAndPostImages: { enabled: true } });
    const partitions = allOf(4);
    // The rule reads the partition of the key of a delete from the default form of a MongoDocumentStorage
    await db.collection(SOURCE).insertMany(partitions.flatMap((partition) => ["keep", "gone"].map((id) => ({ _id: storedId(partition, id) as never, _part: partition, kind: "a", n: 1 }))));
    await db.collection("_aggregations").insertMany(partitions.map(viewOf) as never[]);

    const own = new MongoClient(url!, { monitorCommands: true });
    await own.connect();
    // The guard of a pipeline puts the partition in its first stage, so each read of the source names the partition of its pass
    const read: string[] = [];
    own.on("commandStarted", (event) => {
      if (event.commandName === "aggregate" && event.command["aggregate"] === SOURCE && !JSON.stringify(event.command["pipeline"]).includes("$changeStream")) read.push(event.command["pipeline"][0].$match._part);
    });
    const storageSources = route === "rule" ? { [SOURCE]: identityPartition } : route === "field rule" ? { [SOURCE]: fieldRule } : undefined;
    const views = new ViewMaterializer({ db: () => own.db(name), debounce: ms(20), log: () => undefined, ...(storageSources ? { storageSources } : {}) });
    const total = async (partition: string): Promise<unknown> => (await db.collection("sums").findOne({ "_id.id": "a", _part: partition }))?.["total"];
    try {
      await views.start();
      for (const partition of partitions) expect(await total(partition)).toBe(2);
      read.length = 0;
      await db.collection(SOURCE).deleteOne({ _id: storedId("t2", "gone") as never });
      await expect.poll(() => [...new Set(read)].sort(), { timeout: 10_000 }).toEqual(reached);
      await expect.poll(() => total("t2"), { timeout: 10_000 }).toBe(1);
      // The insert comes after the delete on the same stream, so each pass of the delete started before the pass of the insert ends
      await db.collection(SOURCE).insertOne({ _id: storedId("t2", "new") as never, _part: "t2", kind: "a", n: 5 });
      await expect.poll(() => total("t2"), { timeout: 10_000 }).toBe(6);
      expect([...new Set(read)].sort()).toEqual(reached);
      for (const partition of ["t0", "t1", "t3"]) expect(await total(partition)).toBe(2);
    } finally {
      await views.stop();
      await own.close();
    }
  });
});
