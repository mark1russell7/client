/**
 * The facts that the plain procedures of the shell tell: the cut of a large output, and the path of a program on a host
 * that has no program `which`.
 */

import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fakeShell } from "../../testing.js";
import { ShellExecInputSchema, ShellRunInputSchema } from "../../types.js";
import { shellExec } from "./exec.js";
import { shellRun } from "./run.js";
import { shellWhich } from "./which.js";

const POSIX = process.platform !== "win32";

describe.skipIf(!POSIX)("the cut of an output", () => {
  it("is in the text and in the field truncated of shell.run", async () => {
    const limit = 64 * 1024 * 1024;
    const result = await shellRun(ShellRunInputSchema.parse({ command: "sh", args: ["-c", `head -c ${limit + 1} /dev/zero`] }));
    expect(result).toMatchObject({ exitCode: 0, truncated: { stdout: true } });
    expect(result.stdout.slice(limit)).toBe(`\n[output truncated at ${limit} bytes]`);
  });

  it("comes at the maxBuffer of shell.exec", async () => {
    const result = await shellExec(ShellExecInputSchema.parse({ command: "printf 0123456789", maxBuffer: 4 }));
    expect(result).toMatchObject({ stdout: "0123", truncated: { stdout: true } });
  });
});

describe.skipIf(!POSIX)("shell.which", () => {
  it("finds a program on a host that has no program which", async () => {
    const bin = mkdtempSync(join(tmpdir(), "shell-which-"));
    const path = process.env["PATH"];
    writeFileSync(join(bin, "tool-of-the-test"), "#!/bin/sh\n");
    chmodSync(join(bin, "tool-of-the-test"), 0o755);
    process.env["PATH"] = bin;
    try {
      expect(await shellWhich({ command: "tool-of-the-test" })).toEqual({ path: join(bin, "tool-of-the-test"), found: true });
      expect(await shellWhich({ command: "which" })).toEqual({ path: null, found: false });
    } finally {
      process.env["PATH"] = path;
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

describe("the fake shell", () => {
  it("gives the error of a failed start as the standard error, as shell.run does", async () => {
    const missing = { error: "spawn no-such-tool ENOENT", errorCode: "ENOENT" };
    const fake = (await fakeShell(missing).client.call(["shell", "run"], { command: "no-such-tool" })) as { stderr: string };
    const real = await shellRun(ShellRunInputSchema.parse({ command: "no-such-tool" }));
    expect(fake).toMatchObject({ ...missing, success: false });
    expect(fake.stderr).toBe(real.stderr);
  });
});
