/** The property of the writes of the SQL layer, on SQLite and on a dialect of each way to check the foreign keys. A dialect with no foreign key also has the memory store as its reference. */

import { expect, it } from "vitest";
import { checkBatches } from "../../test/batches.js";
import { secondAdapter } from "../../test/second-dialect.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";

it.each([
  ["at the commit", "late", "commit"],
  ["at each write", "early", "write"],
  ["in the core", "core", "core"],
] as const)("a batch has the same outcome, the same rows and the same feed in a store that checks the links %s", async (_name, keys, checkedAt) => {
  const adapter = await secondAdapter(CONTRACT_CATALOG, keys);
  await checkBatches({ adapter, checkedAt, runs: 150 });
  await adapter.close();
  expect.hasAssertions();
});
