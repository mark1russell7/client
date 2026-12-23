/** The telemetry of `node.run`: a script of the caller runs, and its path and its output stay out of the telemetry. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { nodeModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "client-node-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const script = join(folder, `${SECRET}.cjs`);
writeFileSync(script, `console.log("${SECRET}")`);

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/node",
    registry: createRegistry(nodeModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["node", "run"], input: { script }, secret: SECRET, output: (output) => expect(output).toMatchObject({ exitCode: 0, stdout: expect.stringContaining(SECRET) }) },
      { path: ["node", "run"], input: { script: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
