/** The telemetry of the archive procedures: the names of the files of a good call stay out of it. The message of a refused file names its path, for the person who reads the error. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { archiveModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "archive-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

writeFileSync(join(folder, `${SECRET}.txt`), "a made-up text");

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/archive",
    registry: createRegistry(archiveModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["archive", "create"], input: { output: join(folder, "out.zip"), cwd: folder, files: [`${SECRET}.txt`] }, secret: SECRET },
      { path: ["archive", "list"], input: { archive: join(folder, `${SECRET}.txt`) }, error: "BAD_FORMAT" },
    ],
  },
);
