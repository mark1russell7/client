/**
 * The databases of the tests on a real MongoDB server. Set `MONGO_TEST_URL`: the job `mongo` of CI starts the server.
 * Without the URL, the tests do not start.
 */

import { MongoClient } from "mongodb";

/** The URL of the server of the tests. */
export const MONGO_URL: string | undefined = process.env["MONGO_TEST_URL"];

/** This constant is `true` when the tests have a server. */
export const HAS_MONGO: boolean = MONGO_URL !== undefined && MONGO_URL !== "";

/** The databases of one test file on one server. */
export class TestDatabases {
  readonly client: MongoClient = new MongoClient(MONGO_URL ?? "mongodb://localhost:1/");
  private readonly names: string[] = [];
  private readonly suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  /** This method gives the name of a new, empty database. */
  next(): string {
    const name = `ds_${this.suffix}_${this.names.length}`;
    this.names.push(name);
    return name;
  }

  /** This method drops each database, and closes the client. */
  async close(): Promise<void> {
    if (HAS_MONGO) for (const name of this.names) await this.client.db(name).dropDatabase().catch(() => undefined);
    await this.client.close();
  }
}
