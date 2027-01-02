/** The telemetry of the assistant bundle: a call of a tool from the registry of the whole bundle. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { SpanKind } from "@opentelemetry/api";
import { createRegistry, invokePath } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { bundleAssistantModule, mcpHostModules } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/bundle-assistant",
    registry: createRegistry(bundleAssistantModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["mail", "parse"], input: { raw: `Subject: ${SECRET}\r\n\r\ntext` }, secret: SECRET },
      { path: ["geo", "distanceKm"], input: { from: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);

describe("a request of geo with mcpHostModules", () => {
  const capture = captureTelemetry();
  let unregister: () => void;
  beforeAll(() => {
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  it("has one client span: the transport of geo makes it, and the fetch of the host makes none", async () => {
    const registry = createRegistry(...mcpHostModules, bundleAssistantModule);
    // A name of the domain .invalid has no address, so no request leaves this computer
    const input = { query: "x", userAgent: "test/1.0", baseUrl: "http://geocoder.invalid" };
    await expect(invokePath(["geo", "geocode"], input, { registry })).rejects.toThrow();
    const clients = (await capture.spans()).filter((span) => span.kind === SpanKind.CLIENT);
    expect(clients.map((span) => span.attributes["server.address"])).toEqual(["geocoder.invalid"]);
    expect(clients[0]!.instrumentationScope.name).not.toBe("@procedures/http");
  }, 30_000);
});
