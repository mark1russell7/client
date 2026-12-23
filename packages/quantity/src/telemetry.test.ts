/** The telemetry of the calls of the wrap: an amount, and a value that is a text. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { quantityModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/quantity",
    registry: createRegistry(quantityModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["quantity", "quantity"], input: { value: 1234567, unit: "ns" }, secret: "1234567" },
      { path: ["quantity", "quantity"], input: { value: SECRET, unit: "ns" }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
