/** The telemetry of the server procedures: the status of a port with no server, and a refused input. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "server-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

// The lockfile module reads the home folder when it loads, so the module comes after HOME. No test reads the lockfiles of the user.
const saved = { HOME: process.env["HOME"], USERPROFILE: process.env["USERPROFILE"] };
process.env["HOME"] = folder;
process.env["USERPROFILE"] = folder;
afterAll(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const { serverModule } = await import("./module.js");

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/server",
    registry: createRegistry(serverModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["server", "status"], input: {} },
      { path: ["server", "status"], input: { port: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
