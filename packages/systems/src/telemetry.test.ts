/** The telemetry of `systems.timers`: the verdicts of the default timers, and a refused input. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { systemsModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/systems",
    registry: createRegistry(systemsModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["systems", "timers"], input: {} },
      { path: ["systems", "timers"], input: { retry: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
