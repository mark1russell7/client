/** The telemetry of `exif.read`: no path of a photo and no field of its metadata goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { exifModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "exif-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const photo = join(folder, `${SECRET}.jpg`);
// A JPEG with no EXIF block: the start marker and the end marker
writeFileSync(photo, Uint8Array.of(0xff, 0xd8, 0xff, 0xd9));

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/exif",
    registry: createRegistry(exifModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["exif", "read"], input: { path: photo }, secret: SECRET },
      { path: ["exif", "read"], input: { path: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
