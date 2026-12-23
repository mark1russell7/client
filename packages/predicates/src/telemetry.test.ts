/** The telemetry of the calls of the wrap: a sign of three points, and a coordinate that is a text. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { predicatesModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/predicates",
    registry: createRegistry(predicatesModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["predicates", "orient2dSign"], input: { ax: 0, ay: 0, bx: 1234567, by: 1234567, cx: 0, cy: 1 }, secret: "1234567" },
      { path: ["predicates", "orient2dSign"], input: { ax: 0, ay: 0, bx: 1, by: 1, cx: SECRET, cy: 1 }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
