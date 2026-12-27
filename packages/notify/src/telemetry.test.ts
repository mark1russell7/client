/** The telemetry of `notify.send` with a fake fetch: no topic, no title and no message goes into it. */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { notifyModule } from "./module.js";
import { newPushKeys } from "./web-push.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const post = vi.fn(async () => new Response("{}", { status: 200 }));
beforeAll(() => {
  vi.stubGlobal("fetch", post);
  vi.stubEnv("WEB_PUSH_PRIVATE_KEY", newPushKeys().privateKey);
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** An input of `notify.web-push.send` with the secret in the address and in the message. */
const push = { endpoint: `https://push.example/${SECRET}`, p256dh: newPushKeys().publicKey, auth: Buffer.alloc(16, 7).toString("base64url"), data: SECRET, subject: "https://example.com/" };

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
      { path: ["notify", "web-push", "send"], input: push, secret: SECRET, output: (output) => expect(output).toEqual({ ok: true, status: 200 }) },
      { path: ["notify", "web-push", "send"], input: { ...push, auth: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
