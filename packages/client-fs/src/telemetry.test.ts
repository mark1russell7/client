/** The telemetry of the file procedures: no path and no content goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { fsModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "client-fs-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/fs",
    registry: createRegistry(fsModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["fs", "write"], input: { path: join(folder, SECRET), content: SECRET }, secret: SECRET },
      { path: ["fs", "exists"], input: { path: join(folder, SECRET) }, secret: SECRET, output: (output) => expect(output).toMatchObject({ exists: true }) },
      { path: ["fs", "read"], input: { path: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
