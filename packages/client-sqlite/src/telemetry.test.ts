/** The telemetry of the SQLite procedures: no SQL, no parameter and no path of a file goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { sqliteModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "client-sqlite-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/sqlite",
    registry: createRegistry(sqliteModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["sqlite", "execute"], input: { sql: `CREATE TABLE "${SECRET}" (a)`, dbPath: join(folder, "a.db") }, secret: SECRET },
      { path: ["sqlite", "query"], input: { sql: "SELECT ? AS a", params: [SECRET], dbPath: join(folder, "a.db") }, secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["sqlite", "query"], input: { sql: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
