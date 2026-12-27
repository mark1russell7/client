/**
 * The start of the cue program. A stand-in program comes first in PATH. It writes down its arguments, so the test
 * reads the argument list that the program gets. The span of the command has the program and its exit code, and no path.
 */

import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { COMMAND_SPAN_ATTRIBUTES, SHELL_TRACER_NAME } from "@procedures/shell/command";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cueModule } from "./module.js";
import { packageRoot } from "./shared.js";
import type { CueValidateOutput } from "./types.js";

/** A shell metacharacter in the folder name shows that no shell reads the arguments. */
const base = mkdtempSync(join(tmpdir(), "client-cue-program-"));
const project = join(base, "a $(touch leaked) project");
const log = join(base, "arguments.jsonl");
const capture = captureTelemetry();
let unregister: () => void = () => undefined;

/** The stand-in: `cue version` passes, and `cue vet` fails with exit code 3. */
const STAND_IN = `#!${process.execPath}
const args = process.argv.slice(2);
require("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + "\\n");
if (args[0] === "vet") { console.error("a wrong field"); process.exitCode = 3; }
`;

beforeAll(() => {
  unregister = capture.register();
  mkdirSync(join(base, "bin"));
  mkdirSync(project);
  writeFileSync(join(base, "bin", "cue"), STAND_IN);
  chmodSync(join(base, "bin", "cue"), 0o755);
  writeFileSync(join(project, "dependencies.json"), JSON.stringify({ dependencies: ["ts"] }));
  vi.stubEnv("PATH", `${join(base, "bin")}${delimiter}${process.env["PATH"] ?? ""}`);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  unregister();
  await capture.shutdown();
  rmSync(base, { recursive: true, force: true });
});

// Windows starts no script with a first line for its interpreter
describe.skipIf(process.platform === "win32")("the cue program", () => {
  it("gets an argument list, and its span has no argument", async () => {
    const path = ["cue", "validate"];
    const result = await outputValue(await invokePath<CueValidateOutput>(path, { cwd: project }, { registry: createRegistry(cueModule) }), path);
    expect(result).toMatchObject({ valid: false, errors: [expect.stringContaining("a wrong field")] });
    const calls = readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line) as string[]);
    expect(calls).toEqual([["version"], ["vet", "-d", "#Dependencies", join(packageRoot, "dependencies", "schema.cue"), join(project, "dependencies.json")]]);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === SHELL_TRACER_NAME);
    expect(spans.map((span) => [span.name, span.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode], span.attributes[COMMAND_SPAN_ATTRIBUTES.errorType]])).toEqual([
      ["cue version", 0, undefined],
      ["cue vet", 3, "3"],
    ]);
    expect(JSON.stringify(spans.map((span) => [span.attributes, span.status, span.events]))).not.toContain("project");
  });
});
