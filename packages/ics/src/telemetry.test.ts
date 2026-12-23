/** The telemetry of the calendar procedures: no text of an event goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { icsModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const calendar = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:1", "DTSTART:20261016T120000Z", `SUMMARY:${SECRET}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/ics",
    registry: createRegistry(icsModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["ics", "parse"], input: { text: calendar }, secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["ics", "parse"], input: { text: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
