/** The contract tests of the folder adapter, on a new folder for each case. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { describeAdapterContract } from "../testing/index.js";
import { folderAdapter } from "./index.js";

const parent = mkdtempSync(join(tmpdir(), "datastore-folder-"));
afterAll(() => rmSync(parent, { recursive: true, force: true }));

let ahead = 0;
describeAdapterContract(
  "folderAdapter",
  {
    create: () => folderAdapter({ root: mkdtempSync(join(parent, "case-")), now: () => Date.now() + ahead }),
    pass: async (ms) => void (ahead += ms),
    table: tableOf("Folder"),
  },
  { describe, it },
);
