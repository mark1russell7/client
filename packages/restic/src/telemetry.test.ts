/** The telemetry of `restic.run`: a call with a fake runner, and a refused input. No argument and no output of restic goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { createResticModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/restic",
    registry: createRegistry(createResticModule({ run: async () => ({ exitCode: 0, stdout: SECRET, stderr: "", success: true, duration: 1 }) })),
    capture: captureTelemetry(),
    cases: [
      { path: ["restic", "run"], input: { path: ["snapshots"], positional: [SECRET] }, secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["restic", "run"], input: { path: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
