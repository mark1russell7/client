/** The telemetry of `pdf.join` and `pdf.pages`: the command span is in the trace of the call, and no path of a file goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { pdfModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "pdf-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
/** A PDF file of one page */
const PAGE = join(folder, `${SECRET}-page.pdf`);
writeFileSync(PAGE, "%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");

/** The shell of the host: no program starts */
const shell = fakeShell((input) => {
  // The last argument of pdfunite is the output file
  writeFileSync(input.args.at(-1)!, "%PDF-1.7\n%%EOF\n");
  return {};
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/pdf",
    registry: createRegistry(shell.module, pdfModule),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["pdf", "join"], input: { files: [`${SECRET}.pdf`], output: join(folder, "out.pdf") }, commands: ["pdfunite"], secret: SECRET },
      { path: ["pdf", "join"], input: { files: SECRET, output: join(folder, "out.pdf") }, error: "VALIDATION_ERROR", secret: SECRET },
      { path: ["pdf", "pages"], input: { file: PAGE }, output: (output) => expect(output).toMatchObject({ pages: 1 }), secret: SECRET },
      // The error of the file system names the path
      { path: ["pdf", "pages"], input: { file: `${SECRET}.pdf` }, error: "ENOENT", secret: SECRET },
    ],
  },
);
