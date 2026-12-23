/** The search of the core on the rows of the MongoDB adapter, against a real server. Without `MONGO_TEST_URL`, the tests do not start. */

import { MongoClient } from "mongodb";
import { afterAll, describe } from "vitest";
import { searchCases } from "../../test/core-search.js";
import { mongoAdapter } from "./index.js";

const url = process.env["MONGO_TEST_URL"] ?? "";
const prefix = `ds_search_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const client = url === "" ? undefined : new MongoClient(url);
const databases: string[] = [];

afterAll(async () => {
  for (const database of databases) await client!.db(database).dropDatabase().catch(() => undefined);
  await client?.close();
});

describe.runIf(client !== undefined)("a search on MongoDB", () =>
  searchCases(async (catalog) => {
    const database = `${prefix}_${databases.length}`;
    databases.push(database);
    return mongoAdapter({ client: await client!.connect(), database, catalog });
  }));
