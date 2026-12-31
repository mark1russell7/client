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
      { path: ["json", "query"], input: { value: { [SECRET]: [1, 2, 3] }, path: `${SECRET}[*]`, maxSteps: 2 }, error: "LIMIT", secret: SECRET },
      { path: ["json", "patch"], input: { value: { a: [SECRET, 1] }, patch: [{ op: "copy", from: "/a", path: `/${SECRET}` }], maxSteps: 1 }, error: "LIMIT", secret: SECRET },
      { path: ["json", "validate"], input: { value: 1, schema: { properties: { [SECRET]: { $ref: `#/${SECRET}` } } } }, error: "INVALID_SCHEMA", secret: SECRET },
      { path: ["yaml", "parse"], input: { text: `${SECRET}: [1` }, error: "INVALID_YAML", secret: SECRET },
      { path: ["yaml", "parse"], input: { text: `- &a [${SECRET}, 1]\n- *a`, maxSteps: 1 }, error: "LIMIT", secret: SECRET },
      { path: ["csv", "parse"], input: { text: `"${SECRET}` }, error: "INVALID_CSV", secret: SECRET },
    ],
  },
);
