/**
 * The reader of definitions on a real MongoDB server. The tests make a collection with the driver, as a shell makes it.
 * They run in CI only: set `MONGO_TEST_URL`.
 */

import { afterAll, describe, expect, it } from "vitest";
import { PLANT_INDEXES, PLANTS } from "../../test/documents-database.js";
import { HAS_MONGO, TestDatabases } from "../../test/mongo-server.js";
import { checkCatalog, schemaAlgebra } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import { mongoAdapter } from "../mongo/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { driftOf, importCatalog, withDefinitions } from "./index.js";
import { mongoReader } from "./mongo.js";

const databases = new TestDatabases();
afterAll(() => databases.close());

describe.runIf(HAS_MONGO)("the definitions of a real MongoDB database", () => {
  it("gives a collection of a shell with its fields, keys and indexes, and shows a change from outside", async () => {
    const database = databases.client.db(databases.next());
    const plants = database.collection("plants");
    await plants.insertMany(PLANTS.map((plant) => ({ ...plant })));
    for (const { key, name, unique } of PLANT_INDEXES.slice(0, 2)) await plants.createIndex(key as Record<string, 1>, { name: name as string, unique: unique === true });
    await plants.createIndex({ name: "text" }, { name: "words" });
    const read = mongoReader({ database });
    const definitions = await read();
    const { catalog, inferred } = importCatalog(definitions, { workspace: "garden" });
    expect(checkCatalog(catalog).problems).toEqual([]);
    expect(Object.fromEntries(inferred.map(({ name, share }) => [name, share]))).toMatchObject({ "name": 1, "height": 0.75, "place.bed": 0.5 });
    expect(catalog.keys!.map(({ name }) => name)).toEqual(["primary", "name_1"]);
    expect(catalog.indexes!.map(({ name, kind }) => [name, kind])).toEqual([["place.bed_1_height_-1", "value"], ["words", "text"]]);
    expect(driftOf(catalog, definitions)).toEqual([]);

    await plants.dropIndex("name_1");
    await plants.insertOne({ _id: 5 as never, name: "Iris", colour: "blue" });
    expect(driftOf(catalog, await read()).map(({ kind, part, name, store }) => [kind, part, name, store])).toEqual([
      ["extra", "field", "colour", "string, in 1 of 5 documents"],
      ["missing", "key", "name", null],
    ]);
  });

  it("finds no drift in the collections of the adapter, and finds an index that went", async () => {
    const name = databases.next();
    const reader = mongoReader({ database: databases.client.db(name), form: "rows" });
    const adapter = withDefinitions(await mongoAdapter({ client: databases.client, database: name, catalog: CONTRACT_CATALOG }), reader);
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: schemaAlgebra(CONTRACT_CATALOG.workspace) });
    try {
      for (const person of PEOPLE) await store.collection("people").set(person.id, person);
      await store.collection("badges").set("b1", { id: "b1", values: { s_person: PEOPLE[0]!.id } });
      expect(driftOf(store.catalog, await store.definitions(), store)).toEqual([]);
      const badges = databases.client.db(name).collection("s-badges");
      for (const { name: index } of await badges.listIndexes().toArray()) if (index !== "_id_") await badges.dropIndex(index as string);
      expect(driftOf(store.catalog, await store.definitions(), store)).toMatchObject([{ kind: "missing", part: "key", container: "s-badges" }]);
    } finally {
      await store.close();
    }
  });
});
