/** The telemetry of `tailscale.run`: the command span is in the trace of the call. No argument, no node name and no login address goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { createTailscaleModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** The shell of the host: no program starts */
const shell = fakeShell({ exitCode: 1, stderr: `To authenticate, visit:\n\thttps://login.tailscale.com/a/${SECRET}\n` });

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/tailscale",
    registry: createRegistry(shell.module, createTailscaleModule({ executable: "/opt/tailscale" })),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["tailscale", "run"], input: { path: ["up"], positional: [SECRET] }, commands: ["tailscale"], secret: SECRET, output: (output) => expect(output).toMatchObject({ success: false }) },
      { path: ["tailscale", "run"], input: { path: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
