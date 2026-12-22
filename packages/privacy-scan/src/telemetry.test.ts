/** The telemetry of `privacyScan.text`: no term, no text and no match goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { privacyScanModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/privacy-scan",
    registry: createRegistry(privacyScanModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["privacyScan", "text"], input: { text: `a ${SECRET} b`, terms: [SECRET] }, secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain('"term"') },
      { path: ["privacyScan", "text"], input: { text: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
