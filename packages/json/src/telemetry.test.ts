/** The telemetry of the JSON procedures: no value and no pointer of the caller goes into it, also for a refused call. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { jsonModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/json",
    registry: createRegistry(jsonModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["json", "query"], input: { value: { a: SECRET }, path: "a" }, secret: SECRET },
      { path: ["json", "mergeThreeWay"], input: { base: { [SECRET]: 1 }, ours: { [SECRET]: SECRET }, theirs: {} }, secret: SECRET },
      { path: ["yaml", "parse"], input: { text: `${SECRET}: [1` }, error: "INVALID_YAML", secret: SECRET },
      { path: ["csv", "parse"], input: { text: `"${SECRET}` }, error: "INVALID_CSV", secret: SECRET },
    ],
  },
);
