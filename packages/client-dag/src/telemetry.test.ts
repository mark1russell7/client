/** The telemetry of the calls of the wrap: a node with a name of the caller, and a list of dependencies that is a text. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { dagModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/dag",
    registry: createRegistry(dagModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["dag", "createNode"], input: { id: SECRET, dependencies: ["a"] }, secret: SECRET },
      { path: ["dag", "createNode"], input: { id: "a", dependencies: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
