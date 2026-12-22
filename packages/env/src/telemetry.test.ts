/** The telemetry of the environment procedures: no name and no value of a variable goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { createEnvModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/env",
    registry: createRegistry(createEnvModule({ env: { ZQ_PRIVATE: SECRET } })),
    capture: captureTelemetry(),
    cases: [
      { path: ["env", "get"], input: { name: "ZQ_PRIVATE" }, secret: "ZQ_PRIVATE", output: (output) => expect(output).toMatchObject({ value: SECRET }) },
      { path: ["env", "get"], input: { name: `A=${SECRET}` }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
