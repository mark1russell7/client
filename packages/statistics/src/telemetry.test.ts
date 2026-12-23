/** The telemetry of the calls of the wrap: a median, and values that are a text. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { statisticsModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/statistics",
    registry: createRegistry(statisticsModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["statistics", "median"], input: { values: [1234567, 1, 2] }, secret: "1234567" },
      { path: ["statistics", "median"], input: { values: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
