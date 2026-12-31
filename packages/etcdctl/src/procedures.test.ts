/** The procedures with the fake shell of `@procedures/shell/testing`: no program starts. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { createEtcdctlModule } from "./module.js";

const module = createEtcdctlModule({ executable: "/usr/bin/etcdctl" });

async function call(shell: FakeShell, name: string, input: unknown, chosen = module): Promise<unknown> {
  const path: ProcedurePath = ["etcdctl", name];
  return outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, chosen) }));
}

const response = JSON.stringify({ header: { revision: 9 }, deleted: 2 });

describe("the procedures of etcdctl", () => {
  it("builds the argv of each command, with -- before the key and the value", async () => {
    const shell = fakeShell((input) => ({
      stdout: input.args.includes("grant") ? readFileSync(new URL("../test/fixtures/lease-grant.json", import.meta.url), "utf8") : response,
    }));
    await call(shell, "get", { key: "--help", prefix: true, limit: 5, revision: 3 });
    expect(await call(shell, "put", { key: "jobs/a", value: "-x", lease: "694d5a0f", endpoints: ["http://127.0.0.1:2379", "[::1]:2379"] })).toEqual({ revision: 9 });
    expect(await call(shell, "delete", { key: "jobs/", prefix: true })).toEqual({ revision: 9, deleted: 2 });
    expect(await call(shell, "leaseGrant", { ttlSeconds: 60 })).toMatchObject({ ttlSeconds: 60 });
    await call(shell, "leaseRevoke", { id: "694d5a0f" });
    expect(shell.calls.map((_, at) => shell.args(at).join(" "))).toEqual([
      "--write-out=json get --prefix --limit=5 --rev=3 -- --help",
      "--endpoints=http://127.0.0.1:2379,[::1]:2379 --write-out=json put --lease=694d5a0f -- jobs/a -x",
      "--write-out=json del --prefix -- jobs/",
      "--write-out=json lease grant 60",
      "--write-out=json lease revoke 694d5a0f",
    ]);
  });

  it("uses the endpoints of the host when the input has none", async () => {
    const shell = fakeShell({ stdout: response });
    await call(shell, "delete", { key: "a" }, createEtcdctlModule({ executable: "/usr/bin/etcdctl", endpoints: ["etcd:2379"] }));
    expect(shell.args()[0]).toBe("--endpoints=etcd:2379");
  });

  it("refuses a bad endpoint, lease id and program", async () => {
    const shell = fakeShell();
    await expect(call(shell, "get", { key: "a", endpoints: ["--user=root"] })).rejects.toThrow();
    await expect(call(shell, "leaseRevoke", { id: "--help" })).rejects.toThrow();
    await expect(call(shell, "get", { key: "a", executable: "/tmp/x" })).rejects.toThrow("from the host");
    expect(shell.calls).toEqual([]);
  });

  it("gives an error for a failure, and the version or found false", async () => {
    await expect(call(fakeShell({ exitCode: 1, stderr: "context deadline exceeded" }), "get", { key: "a" })).rejects.toThrow("context deadline exceeded");
    await expect(call(fakeShell({ exitCode: 0, stdout: response, timedOut: true, timeLimitMs: 50, signal: "SIGTERM" }), "delete", { key: "a" })).rejects.toThrow("failed (the time limit of 50 ms stopped it)");
    expect(await call(fakeShell({ stdout: "etcdctl version: 3.6.15\nAPI version: 3.6\n" }), "version", {})).toEqual({ found: true, version: "3.6.15", apiVersion: "3.6" });
    const none = createEtcdctlModule({ env: {}, platform: "linux", exists: () => false });
    expect(await call(fakeShell(), "version", {}, none)).toEqual({ found: false });
  });
});
