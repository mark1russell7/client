/** The telemetry of the procedures: the span of the browser is in the trace of the call, and no address, text, path or id goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { SHELL_TRACER_NAME } from "@procedures/shell/command";
import { pipeLauncher } from "./cdp.js";
import { createBrowserModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";
/** A fake Chrome: Node.js runs it as a true child process, so its span is the span of `pipeLauncher`. */
const CHROME = fileURLToPath(new URL("../test/fixtures/fake-chrome.ts", import.meta.url));

const folder = mkdtempSync(join(tmpdir(), "browser-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const files = { list: async () => ["Default"], size: async () => 2, read: async () => "{}" };

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/browser",
    registry: createRegistry(
      createBrowserModule({
        search: { executable: process.execPath },
        launcher: (_program, args) => pipeLauncher(process.execPath, [CHROME, ...args]),
        files,
        dataFolders: [{ browser: "chrome", folder: "/chrome" }],
      }),
    ),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: SHELL_TRACER_NAME,
    cases: [
      { path: ["browser", "screenshot"], input: { html: `<title>${SECRET}</title>`, output: join(folder, `${SECRET}.png`) }, commands: [basename(process.execPath)], secret: SECRET },
      // The error of the format names the output path
      { path: ["browser", "screenshot"], input: { html: "x", output: join(folder, `${SECRET}.gif`) }, error: "HANDLER_ERROR", commands: [], secret: SECRET },
      { path: ["browser", "screenshot"], input: { url: `http://127.0.0.1/${SECRET}` }, error: "FORBIDDEN", commands: [], secret: SECRET },
      { path: ["browser", "find"], input: {} },
      { path: ["browser", "bookmarks", "list"], input: {} },
      { path: ["browser", "bookmarks", "read"], input: { id: SECRET }, error: "NOT_FOUND", secret: SECRET },
    ],
  },
);
