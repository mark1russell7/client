/** The procedures with the fake shell of `@procedures/shell/testing`: no program starts. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { createSystemctlModule } from "./module.js";

const module = createSystemctlModule({ executable: "/usr/bin/systemctl" });

async function call(shell: FakeShell, name: string, input: unknown): Promise<unknown> {
  const path: ProcedurePath = ["systemctl", name];
  return outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, module) }));
}

const argsOf = (shell: FakeShell, at = 0): string => shell.args(at).join(" ");
const SYSTEM = "--no-pager --no-ask-password";
const USER = `--user ${SYSTEM}`;

describe("the commands that change units", () => {
  it("builds the argv of each command, with -- before the units", async () => {
    const shell = fakeShell({});
    await call(shell, "start", { units: ["a.service"] });
    await call(shell, "stop", { units: ["a.service", "b.timer"], user: true });
    await call(shell, "restart", { units: ["a.service"], user: true });
    await call(shell, "enable", { units: ["a.service"], user: true, now: true });
    await call(shell, "disable", { units: ["a.service"] });
    await call(shell, "daemonReload", { user: true });
    await call(shell, "setProperty", { unit: "job.scope", properties: { MemoryMax: "2G", CPUWeight: "10" }, runtime: true, user: true });
    expect(shell.calls.map((_, at) => argsOf(shell, at))).toEqual([
      `${SYSTEM} start -- a.service`,
      `${USER} stop -- a.service b.timer`,
      `${USER} restart -- a.service`,
      `${USER} enable --now -- a.service`,
      `${SYSTEM} disable -- a.service`,
      `${USER} daemon-reload`,
      `${USER} set-property --runtime -- job.scope MemoryMax=2G CPUWeight=10`,
    ]);
    expect(shell.calls[0]).toMatchObject({ command: "/usr/bin/systemctl", env: { LC_ALL: "C", SYSTEMD_COLORS: "0" } });
  });

  it("gives the messages, and an error for a failure", async () => {
    expect(await call(fakeShell({ stderr: "Created symlink a -> b.\n" }), "enable", { units: ["a.service"] })).toEqual({ message: "Created symlink a -> b." });
    await expect(call(fakeShell({ exitCode: 5, stderr: "Unit a.service not found." }), "start", { units: ["a.service"] })).rejects.toThrow("systemctl start failed (exit 5)");
  });

  it("refuses a name that is an option or a glob, and a property that is not a name", async () => {
    const shell = fakeShell();
    for (const unit of ["--force", "*", "a b.service", "nginx*.service", ""]) await expect(call(shell, "stop", { units: [unit] })).rejects.toThrow();
    await expect(call(shell, "setProperty", { unit: "a.service", properties: { "--runtime": "1" } })).rejects.toThrow();
    await expect(call(shell, "setProperty", { unit: "a.service", properties: { MemoryMax: "1\nX=2" } })).rejects.toThrow();
    await expect(call(shell, "setProperty", { unit: "a.service", properties: {} })).rejects.toThrow();
    await expect(call(shell, "start", { units: ["a.service"], executable: "/tmp/x" })).rejects.toThrow("from the host");
    expect(shell.calls).toEqual([]);
  });
});

describe("the questions", () => {
  const fixture = (name: string): string => readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), "utf8");

  it("shows the properties, and found false for a unit that does not exist", async () => {
    const shell = fakeShell([{ stdout: fixture("show-journald.txt") }, { stdout: fixture("show-missing.txt") }]);
    expect(await call(shell, "show", { unit: "systemd-journald.service", properties: ["Id", "ActiveState"] })).toMatchObject({ found: true, properties: { ActiveState: "active" } });
    expect(argsOf(shell)).toBe(`${SYSTEM} show --property=Id,ActiveState -- systemd-journald.service`);
    expect(await call(shell, "show", { unit: "nothing-here.service" })).toMatchObject({ found: false });
  });

  it("reads the state word, and gives an error when there is no word", async () => {
    expect(await call(fakeShell({ stdout: "active\n" }), "isActive", { unit: "a.service" })).toEqual({ active: true, state: "active" });
    expect(await call(fakeShell({ stdout: "inactive\n", exitCode: 4 }), "isActive", { unit: "a.service" })).toEqual({ active: false, state: "inactive" });
    expect(await call(fakeShell({ stdout: "disabled\n", exitCode: 1 }), "isEnabled", { unit: "a.service" })).toEqual({ enabled: false, state: "disabled" });
    expect(await call(fakeShell({ stdout: "static\n" }), "isEnabled", { unit: "a.service" })).toEqual({ enabled: true, state: "static" });
    await expect(call(fakeShell({ exitCode: 1, stderr: "Failed to connect to bus" }), "isEnabled", { unit: "a.service" })).rejects.toThrow("Failed to connect to bus");
  });

  it("reads no answer from a systemctl that something stopped", async () => {
    const late = { stdout: "inactive\n", timedOut: true, timeLimitMs: 50, signal: "SIGTERM" } as const;
    await expect(call(fakeShell(late), "isActive", { unit: "a.service" })).rejects.toMatchObject({ message: "systemctl is-active failed (the time limit of 50 ms stopped it):", end: { timedOut: true } });
    await expect(call(fakeShell({ stdout: "disabled\n", signal: "SIGKILL" }), "isEnabled", { unit: "a.service" })).rejects.toThrow("the signal SIGKILL ended it");
    await expect(call(fakeShell({ ...late, exitCode: 0 }), "show", { unit: "a.service" })).rejects.toThrow("systemctl show failed (the time limit of 50 ms stopped it)");
    await expect(call(fakeShell({ ...late, exitCode: 0 }), "stop", { units: ["a.service"] })).rejects.toThrow("systemctl stop failed (the time limit of 50 ms stopped it)");
  });
});
