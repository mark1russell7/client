/** The telemetry of `notify.send` with a fake fetch: no topic, no title and no message goes into it. */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { notifyModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const post = vi.fn(async () => new Response("{}", { status: 200 }));
beforeAll(() => void vi.stubGlobal("fetch", post));
afterAll(() => void vi.unstubAllGlobals());

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/notify",
    registry: createRegistry(notifyModule),
    capture: captureTelemetry(),
    cases: [
      {
        path: ["notify", "send"],
        input: { topic: SECRET, title: SECRET, message: SECRET },
        secret: SECRET,
        output: (output) => {
          expect(output).toEqual({ sent: true });
          expect(post).toHaveBeenCalledTimes(1);
        },
      },
      { path: ["notify", "send"], input: { topic: SECRET, title: "a", message: 7 }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
