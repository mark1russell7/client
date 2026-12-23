/** The telemetry of the vitest procedures: a stop of a watcher that does not exist, and a refused input. No name goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { vitestModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/vitest",
    registry: createRegistry(vitestModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["vitest", "stop"], input: { watcherId: SECRET }, secret: SECRET },
      { path: ["vitest", "run"], input: { include: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
