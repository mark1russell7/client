/** The telemetry of the mail procedures: no header and no text of a message goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { mailModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/mail",
    registry: createRegistry(mailModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["mail", "parse"], input: { raw: `From: ${SECRET}@example.org\r\nSubject: ${SECRET}\r\n\r\n${SECRET}` }, secret: SECRET, output: (output) => expect(output).toMatchObject({ subject: SECRET, text: SECRET }) },
      { path: ["mail", "headers"], input: { host: "imap.example.org", user: SECRET, passwordEnv: "PATH" }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
