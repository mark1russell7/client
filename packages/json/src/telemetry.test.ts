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
      // One case for each place of a text of the caller, and at least one for each code of JsonError
      { path: ["json", "query"], input: { value: { [SECRET]: Number.NaN }, path: "a" }, error: "NOT_JSON", secret: SECRET },
      { path: ["json", "query"], input: { value: {}, pointer: SECRET }, error: "INVALID_POINTER", secret: SECRET },
      { path: ["json", "query"], input: { value: {}, path: `${SECRET}.` }, error: "INVALID_POINTER", secret: SECRET },
      { path: ["json", "query"], input: { value: {}, pointer: `/${SECRET}/constructor` }, error: "PROTOTYPE_KEY", secret: SECRET },
      { path: ["json", "merge"], input: { target: {}, patch: { [SECRET]: { constructor: 1 } } }, error: "PROTOTYPE_KEY", secret: SECRET },
      { path: ["json", "patch"], input: { value: {}, patch: [{ op: "remove", path: `/${SECRET}` }] }, error: "INVALID_PATCH", secret: SECRET },
      { path: ["json", "patch"], input: { value: { a: 1 }, patch: [{ op: "test", path: "/a", value: SECRET }] }, error: "TEST_FAILED", secret: SECRET },
      { path: ["json", "patch"], input: { value: {}, patch: [{ op: SECRET, path: "/a" }] }, error: "VALIDATION_ERROR", secret: SECRET },
      { path: ["json", "validate"], input: { value: 1, schema: SECRET }, error: "INVALID_SCHEMA", secret: SECRET },
      { path: ["yaml", "parse"], input: { text: `id: !${SECRET} 12345678901234567890\n` }, secret: SECRET },
      { path: ["yaml", "parse"], input: { text: `${SECRET}: [1` }, error: "INVALID_YAML", secret: SECRET },
      { path: ["yaml", "parse"], input: { text: `a: *${SECRET}\n` }, error: "INVALID_YAML", secret: SECRET },
      { path: ["yaml", "parse"], input: { text: `a: |${SECRET}\n` }, error: "INVALID_YAML", secret: SECRET },
      { path: ["csv", "parse"], input: { text: `"${SECRET}` }, error: "INVALID_CSV", secret: SECRET },
      { path: ["csv", "parse"], input: { text: `${SECRET},${SECRET}\n`, header: true }, error: "INVALID_CSV", secret: SECRET },
    ],
  },
);
