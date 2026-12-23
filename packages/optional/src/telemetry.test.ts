/** The telemetry of the calls of the wrap: a value goes through, and an incorrect option is refused. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { optionalModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/optional",
    registry: createRegistry(optionalModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["optional", "getOr"], input: { o: { tag: "none" }, fallback: SECRET }, secret: SECRET, output: (output) => expect(output).toBe(SECRET) },
      { path: ["optional", "isSome"], input: { o: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
