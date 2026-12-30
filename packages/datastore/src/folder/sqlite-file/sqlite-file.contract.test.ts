/** The contract tests of a SQLite file with its keys, its documents and its files, on a new file for each case. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vitest";
import { describeAdapterContract } from "../../testing/index.js";
import { sqliteFileAdapter } from "./index.js";

const parent = mkdtempSync(join(tmpdir(), "datastore-sqlite-file-"));
afterAll(() => rmSync(parent, { recursive: true, force: true }));

let ahead = 0;
describeAdapterContract(
  "sqliteFileAdapter",
  {
    create: (catalog) => sqliteFileAdapter({ path: join(mkdtempSync(join(parent, "case-")), "store.db"), catalog, write: true, busyTimeoutMs: 5_000, now: () => Date.now() + ahead }),
    pass: async (ms) => void (ahead += ms),
  },
  { describe, it },
);
