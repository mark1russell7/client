/**
 * The tests of the hand-written procedures: a visit of a server on the loopback address, with a host of the tools
 * that starts no program. No test sends a packet to another computer, and no test compares a time.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { realClock } from "@mark1russell7/algebra/clock";
import * as home from "@mark1russell7/netdiag";
import { HISTORY_PROBE, PATH_REPORT } from "@mark1russell7/netdiag";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import type { ToolHost, ToolOutput, ToolRaw } from "@mark1russell7/netdiag/tools";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createNetdiagModule, type NetdiagOptions } from "./module.js";

const SERVER = "127.0.0.1";
/** An address of the documentation range: the grants of the tests do not have it. */
const OUTSIDE = "192.0.2.7";
const GRANTS = [{ kind: "range", cidr: "127.0.0.0/8", basis: "owned" }];

interface Step {
  readonly kind: "fact" | "problem";
  readonly role: string;
  readonly host: string;
  readonly fact?: { readonly kind: string; readonly value: Record<string, unknown> };
  readonly problem?: string;
}

const PING = [
  `PING ${SERVER} (${SERVER}) 56(84) bytes of data.`,
  `64 bytes from ${SERVER}: icmp_seq=1 ttl=64 time=0.045 ms`,
  "",
  `--- ${SERVER} ping statistics ---`,
  "1 packets transmitted, 1 received, 0% packet loss, time 0ms",
  "",
].join("\n");

/** This function gives a host of the tools that has only ping, and the commands that it got. */
function fakeTools(): { readonly host: ToolHost; readonly commands: string[] } {
  const commands: string[] = [];
  const answer = (command: string, args: readonly string[]): ToolOutput => {
    if (command !== "ping") return { exitCode: 127, stdout: "", stderr: "", error: `spawn ${command} ENOENT` };
    return { exitCode: 0, stdout: args.includes("-V") ? "ping from iputils 20240117\n" : PING, stderr: "" };
  };
  return {
    commands,
    host: {
      platform: "linux",
      run: async (command, args) => {
        commands.push([command, ...args].join(" "));
        return answer(command, args);
      },
    },
  };
}

const call = async <T>(options: NetdiagOptions, path: readonly string[], input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["netdiag", ...path], input, { registry: createRegistry(createNetdiagModule(options)) }), ["netdiag", ...path])) as T;

let server: Server | undefined;
async function listen(): Promise<number> {
  const started = createServer((_request, response) => response.end("shop"));
  server = started;
  await new Promise<void>((resolve) => started.listen(0, SERVER, resolve));
  return (started.address() as AddressInfo).port;
}
async function close(): Promise<void> {
  const open = server;
  server = undefined;
  if (open !== undefined) await new Promise((resolve) => open.close(resolve));
}
afterEach(close);

describe("netdiag.visitTarget", () => {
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
});

describe("the telemetry of a visit", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });
  afterEach(() => capture.reset());

  const probeSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/netdiag");

  it("gives a span for each probe, with no host and no address", async () => {
    const { host } = fakeTools();
    const port = await listen();
    await call({ tools: host }, ["visitTarget"], { target: { host: SERVER, port }, grants: GRANTS, scheme: "http", pingCount: 1, wifi: false });
    const spans = await probeSpans();
    const byId = new Map(spans.map((span) => [span.attributes["netdiag.probe.id"], span]));
    expect([...byId.values()].some((span) => span.kind === SpanKind.CLIENT)).toBe(true);
    expect([...byId.values()].some((span) => span.kind === SpanKind.INTERNAL)).toBe(true);
    expect(spans.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(spans.map((span) => [span.name, span.attributes]))).not.toContain(SERVER);
  });

  it("starts the lookups of a host after mtr, each with a span", async () => {
    const { host } = fakeTools();
    const looked: string[] = [];
    const hop = "127.0.0.9";
    const read = { version: "1", summary: "A test.", layer: "ip" as const, kinds: [PATH_REPORT], peers: () => [], available: async () => ({ available: true as const }) };
    const mtr = { ...read, id: "test.mtr", mode: "passive" as const, run: async () => ({}) as ToolRaw, parse: () => [{ kind: PATH_REPORT, subject: home.target(SERVER), value: { address: SERVER, outcome: "reached", cycles: 1, hops: [{ ttl: 1, address: hop, sent: 1, received: 1 }] } as never }] };
    const lookup = (id: string) => ({ ...read, id, mode: "passive" as const, parse: () => [], run: async (input: { addresses: readonly string[] }) => (looked.push(`${id} ${input.addresses.join(",")}`), {} as never) });
    const port = await listen();
    const input = { target: { host: SERVER, port }, resolver: { address: SERVER }, grants: GRANTS, scheme: "http", pingCount: 0, mtrCycles: 1, wifi: false };
    const { steps } = await call<{ steps: Step[] }>({ tools: host, clock: realClock, probes: { mtr, owner: lookup("test.owner"), origin: lookup("test.origin") } }, ["visitTarget"], input);
    expect(steps.filter((step) => step.kind === "problem")).toEqual([]);
    expect(looked).toEqual([`test.owner ${hop}`, `test.origin ${hop}`]);
    expect((await probeSpans()).map((span) => span.name)).toEqual(expect.arrayContaining(["probe test.mtr", "probe test.owner", "probe test.origin"]));
  });

  it.each([
    ["an error", new RangeError("no history"), "RangeError"],
    ["a text", "no history", "_OTHER"],
  ])("marks the span of a probe that throws %s, and gives the problem as a step", async (_name, thrown, type) => {
    const { host } = fakeTools();
    const broken = { ...HISTORY_PROBE, run: () => Promise.reject(thrown) };
    const history = { checked: "2026-01-01T00:00:00.000Z", key: "k1", values: {} };
    const port = await listen();
    const { steps } = await call<{ steps: Step[] }>({ tools: host, probes: { history: broken } }, ["visitTarget"], { target: { host: SERVER, port, history }, grants: GRANTS, scheme: "http", pingCount: 0, wifi: false });
    expect(steps.find((step) => step.kind === "problem")?.problem).toContain("no history");
    const failed = (await probeSpans()).filter((span) => span.status.code === SpanStatusCode.ERROR);
    expect(failed.map((span) => span.attributes["error.type"])).toEqual([type]);
  });
});
