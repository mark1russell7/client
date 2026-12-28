/**
 * The tests of the hand-written procedures: a visit of a server on the loopback address, with a host of the tools
 * that starts no program. No test sends a packet to another computer, and no test compares a time.
 */

import type { ToolHost } from "@mark1russell7/netdiag/tools";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterEach, describe, expect, it } from "vitest";
import { createNetdiagModule } from "./module.js";
import { handWrittenProcedures } from "./procedures.js";
import { call, fakeTools, GRANTS, listen as start, SERVER, type Step } from "../test/network.js";

/** An address of the documentation range: the grants of the tests do not have it. */
const OUTSIDE = "192.0.2.7";

let server: Awaited<ReturnType<typeof start>> | undefined;
async function listen(): Promise<number> {
  server = await start();
  return server.port;
}
async function close(): Promise<void> {
  const open = server;
  server = undefined;
  await open?.close();
}
afterEach(close);

describe("the effects of the procedures", () => {
  // A host reads the effects to permit a call. A visit that tells no network effect passes a rule that forbids the network.
  it("tells that a visit uses the network and starts programs, and that the standard catalog has no effect", () => {
    expect(Object.fromEntries(handWrittenProcedures.map(({ path, metadata }) => [path.join("."), metadata?.effects]))).toEqual({
      "netdiag.visitTarget": { reads: ["network", "process"], writes: ["process"], destructive: false, idempotent: false },
      "netdiag.tools.availability": { reads: ["process"], writes: ["process"], destructive: false, idempotent: true },
      "netdiag.standard": { reads: [], writes: [], idempotent: true },
    });
  });
});

describe("netdiag.visitTarget", () => {
  it("gives the subject, the time and the source of each fact", async () => {
    const { host } = fakeTools();
    const port = await listen();
    const { steps } = await call<{ steps: Step[] }>({ tools: host }, ["visitTarget"], { target: { host: SERVER, port }, grants: GRANTS, scheme: "http", pingCount: 0, wifi: false });
    expect(steps.find((step) => step.fact?.kind === "http.response")?.fact).toMatchObject({
      subject: { host: SERVER, kind: "ipv4", port },
      time: { start: expect.any(Number), end: expect.any(Number) },
      source: { probe: "http.request", version: expect.any(String) },
    });
  });

  it("reads the Wi-Fi link of this computer when the input does not tell it", async () => {
    const { host, commands } = fakeTools();
    const port = await listen();
    const visit = { target: { host: SERVER, port }, grants: GRANTS, scheme: "http", pingCount: 0 };
    await call({ tools: host }, ["visitTarget"], { ...visit, wifi: false });
    expect(commands).toEqual([]);
    await call({ tools: host }, ["visitTarget"], visit);
    expect(commands.length).toBeGreaterThan(0);
  });

  it.each([
    ["more than 8 references", { references: Array.from({ length: 9 }, () => ({ host: SERVER })) }],
    ["a gateway of more than 64 characters", { gateway: "1".repeat(65) }],
    ["a path of more than 2000 characters", { path: `/${"a".repeat(2_000)}` }],
    ["a time limit of more than one minute for a DNS query", { dnsTimeoutMs: 60_001 }],
    ["a time limit of 0 for a DNS query", { dnsTimeoutMs: 0 }],
  ])("refuses %s before the first probe", async (_name, more) => {
    const { host, commands } = fakeTools();
    await expect(call({ tools: host }, ["visitTarget"], { target: { host: SERVER }, grants: GRANTS, ...more })).rejects.toThrow();
    expect(commands).toEqual([]);
  });

  it("gives the facts of a server that answers", async () => {
    const { host } = fakeTools();
    const port = await listen();
    const { steps } = await call<{ steps: Step[] }>({ tools: host }, ["visitTarget"], { target: { host: SERVER, port }, grants: GRANTS, scheme: "http", pingCount: 1, wifi: false });
    const kinds = steps.flatMap((step) => (step.role === "target" && step.fact ? [step.fact.kind] : []));
    expect(kinds).toEqual(expect.arrayContaining(["icmp.echo", "tcp.connect", "http.response"]));
    expect(steps.find((step) => step.fact?.kind === "http.response")?.fact?.value).toMatchObject({ outcome: "response", status: 200 });
    expect(steps.filter((step) => step.role === "local" && step.fact)).toHaveLength(1);
  });

  it("gives the refusal of a closed port as a fact, not as an error", async () => {
    const { host } = fakeTools();
    const port = await listen();
    await close();
    const { steps } = await call<{ steps: Step[] }>({ tools: host }, ["visitTarget"], { target: { host: SERVER, port }, grants: GRANTS, scheme: "http", pingCount: 0, wifi: false });
    expect(steps.find((step) => step.fact?.kind === "tcp.connect")?.fact?.value).toMatchObject({ outcome: "refused" });
  });

  it("starts no probe for a target out of the grants", async () => {
    const { host, commands } = fakeTools();
    const { steps } = await call<{ steps: Step[] }>({ tools: host }, ["visitTarget"], { target: { host: OUTSIDE }, grants: GRANTS, pingCount: 1, wifi: false });
    const target = steps.filter((step) => step.role === "target");
    expect(target.length).toBeGreaterThan(0);
    for (const step of target) expect(step).toMatchObject({ kind: "problem", problem: expect.stringContaining("scope") });
    expect(commands.filter((command) => command.includes(OUTSIDE))).toEqual([]);
  });

  it("needs a grant, and refuses a grant with a problem", async () => {
    const { host } = fakeTools();
    await expect(call({ tools: host }, ["visitTarget"], { target: { host: SERVER }, grants: [] })).rejects.toThrow();
    await expect(call({ tools: host }, ["visitTarget"], { target: { host: SERVER }, grants: [{ kind: "range", cidr: "127.0.0.0/99", basis: "owned" }] })).rejects.toThrow("The grants of the visit have problems");
  });
});

describe("netdiag.tools.availability", () => {
  it("gives the version of a tool that starts, and the reason for a tool that does not", async () => {
    const { host } = fakeTools();
    const { tools } = await call<{ tools: { tool: string; available: boolean; version: string | null; reason: string | null }[] }>({ tools: host }, ["tools", "availability"], { tools: ["ping", "mtr"] });
    expect(tools).toEqual([
      { tool: "ping", available: true, version: expect.any(String), reason: null },
      { tool: "mtr", available: false, version: null, reason: expect.stringContaining("mtr") },
    ]);
  });

  it("gives null for a version that the tool does not tell, and stops with the call", async () => {
    const quiet: ToolHost = { platform: "linux", run: async (_command, _args, { signal }) => (signal.throwIfAborted(), { exitCode: 0, stdout: "", stderr: "" }) };
    const registry = createRegistry(createNetdiagModule({ tools: quiet }));
    const check = (signal: AbortSignal) => invokePath(["netdiag", "tools", "availability"], { tools: ["mtr"] }, { registry, signal }).then((result) => outputValue(result, ["netdiag"]));
    expect(await check(new AbortController().signal)).toEqual({ tools: [{ tool: "mtr", available: true, version: null, reason: null }] });
    await expect(check(AbortSignal.abort())).rejects.toThrow();
  });

  it("starts the default tools with the command runner of the shell package, as a program and its arguments", async () => {
    const capture = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = capture.register();
    const path = process.env["PATH"];
    // No tool is in this folder, so the start fails on each computer. The check of mtr starts no program on Windows, so it is not here.
    process.env["PATH"] = import.meta.dirname;
    try {
      const { tools } = await call<{ tools: { tool: string; available: boolean }[] }>({}, ["tools", "availability"], { tools: ["iperf3"] });
      expect(tools).toMatchObject([{ tool: "iperf3", available: false }]);
      const commands = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/shell");
      expect(commands.map((span) => [span.attributes["process.executable.name"], span.attributes["error.type"], span.status.code])).toEqual([["iperf3", "ENOENT", SpanStatusCode.ERROR]]);
    } finally {
      process.env["PATH"] = path;
      unregister();
      await capture.shutdown();
      context.disable();
    }
  });
});
