/** The telemetry of the calls of the wrap: a sum of two fractions, and a numerator that is not an integer. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { rationalModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/rational",
    registry: createRegistry(rationalModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["rational", "add"], input: { a: { n: "1234567", d: "3" }, b: { n: "1", d: "6" } }, secret: "1234567" },
      { path: ["rational", "add"], input: { a: { n: SECRET, d: "3" }, b: { n: "1", d: "6" } }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
