/**
 * The telemetry of the SQLite procedures: no SQL, no parameter and no path of a file goes into it.
 * A call that runs SQL needs the guard: `confine.test.ts` tests a Node.js without it.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry, type CallTelemetryCase } from "@procedures/client/testing";
import { loadSqlite } from "./load.js";
import { sqliteModule } from "./module.js";
import { isConfineAvailable } from "./procedures/db/shared.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const guard = isConfineAvailable(await loadSqlite());

const folder = mkdtempSync(join(tmpdir(), "client-sqlite-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** The calls that run SQL */
const sqlCases: readonly CallTelemetryCase[] = [
  { path: ["sqlite", "execute"], input: { sql: `CREATE TABLE "${SECRET}" (a)`, dbPath: join(folder, "a.db") }, secret: SECRET },
  { path: ["sqlite", "query"], input: { sql: "SELECT ? AS a", params: [SECRET], dbPath: join(folder, "a.db") }, secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
];

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/sqlite",
    registry: createRegistry(sqliteModule),
    capture: captureTelemetry(),
    cases: [
      ...(guard ? sqlCases : []),
      { path: ["sqlite", "query"], input: { sql: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
