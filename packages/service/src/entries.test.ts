/**
 * The tests of the procedures of the other entries of `@mark1russell7/service`. Each procedure gives the value of
 * the function of its entry. The effects are pinned, because a type does not tell them. No test calls a procedure
 * that starts, stops or installs a program: a test of the manifest holds their effects.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as authority from "@mark1russell7/service/authority";
import * as graphLive from "@mark1russell7/service/graph-live";
import * as host from "@mark1russell7/service/host";
import * as httpFolder from "@mark1russell7/service/http-folder";
import * as liveness from "@mark1russell7/service/liveness";
import * as schedule from "@mark1russell7/service/schedule";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import decisions from "../wraps.entries.json" with { type: "json" };
import { serviceEntryManifests, serviceManifest, serviceModule } from "./module.js";

const HOME = "@mark1russell7/service";
const registry = createRegistry(serviceModule);
const call = async <T>(entry: string, name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["service", entry, name], input, { registry }), ["service", entry, name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("the procedures of the entries", () => {
  it("have a procedure or an exemption for each function of each entry", async () => {
    for (const [entry, manifest] of Object.entries(serviceEntryManifests)) {
      const home = (await import(`${HOME}/${entry}`)) as Record<string, unknown>;
      const classes = new Set<string>(manifest.others.classes);
      const functions = Object.keys(home).filter((name) => typeof home[name] === "function" && !classes.has(name)).sort();
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort(), entry).toEqual(functions);
      for (const { path, name } of manifest.procedures) expect(registry.get([...path]), `${entry} ${name}`).toBeDefined();
    }
  });

  it("cover each entry of the home, with a manifest or a decision", () => {
    const decided = Object.entries(decisions.homes[HOME]);
    expect(decided.length + Object.keys(serviceEntryManifests).length).toBe(39);
    for (const [entry, { kind }] of decided) expect(["callback", "object-input", "object-output", "root-entry"], entry).toContain(kind);
  });

  it("are in the module one time each", () => {
    const paths = serviceModule.procedures.map(({ path }) => path.join("."));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toHaveLength(Object.values(serviceEntryManifests).reduce((sum, { procedures }) => sum + procedures.length, serviceManifest.procedures.length));
    expect(paths.filter((path) => path.endsWith(".firstDetector"))).toEqual(["service.websocket.firstDetector"]);
  });

  it("leave out each function whose result holds a password", () => {
    for (const path of [["pg", "poolOptions"], ["mongodb", "mongoOptions"], ["rabbitmq", "rabbitOptions"]]) {
      expect(registry.get(["service", ...path]), path.join(".")).toBeUndefined();
    }
  });

  it("declare each effect on the host", () => {
    const effects = Object.values(serviceEntryManifests)
      .flatMap(({ procedures }) => procedures.map(({ path, effects }) => [path.slice(1).join("."), effects?.reads?.join(" ") ?? "", effects?.writes?.join(" ") ?? ""]))
      .filter(([, reads, writes]) => reads !== "" || writes !== "");
    expect(effects).toEqual([
      ["host.discoveryOf", "process", ""],
      ["host.inspectInstanceLock", "fs process", ""],
      ["host.installService", "fs process env", "fs process"],
      ["host.probeOnce", "network fs process", ""],
      ["host.readDiscovery", "fs process", "fs"],
      ["host.removeDiscovery", "fs process", "fs"],
      ["host.sameProcess", "process", ""],
      ["host.servicePaths", "process env", ""],
      ["host.serviceStatus", "fs process env", ""],
      ["host.startService", "fs process env", "process"],
      ["host.stopService", "fs process env", "process fs"],
      ["host.stopTree", "process", "process"],
      ["host.uninstallService", "fs process env", "fs process"],
      ["host.writeDiscovery", "process", "fs"],
      ["liveness.readLastEnd", "fs", ""],
      ["liveness.writeLastEnd", "", "fs"],
    ]);
  });
});

describe("the values of the procedures", () => {
  it("are the values of the functions of the home", async () => {
    expect(await call("grpc", "codeName", { code: 14 })).toBe("UNAVAILABLE");
    expect(await call("scope", "readTimeout", { headers: { "timeout-ms": "250" } })).toBe(250);
    expect(await call("host", "parseEnvFile", { text: "A=1\nbad" })).toEqual(asJson(host.parseEnvFile("A=1\nbad")));
    expect(await call("schedule", "cronProblems", { time: { cron: "61 * * * *", zone: "Europe/Nowhere" } })).toEqual(
      asJson(schedule.cronProblems({ cron: "61 * * * *", zone: "Europe/Nowhere" } as unknown as Parameters<typeof schedule.cronProblems>[0])),
    );
  });

  it("are the values of the home for generated inputs", async () => {
    const amounts = fc.dictionary(fc.constantFrom("cpu", "memory", "disk"), fc.nat({ max: 1000 }));
    await fc.assert(
      fc.asyncProperty(fc.string(), fc.nat(), fc.array(amounts, { maxLength: 4 }), amounts, async (text, ms, list, size) => {
        expect(await call("host", "windowsArg", { arg: text })).toBe(host.windowsArg(text));
        expect(await call("httpFolder", "contentTypeOf", { file: text })).toBe(httpFolder.contentTypeOf(text));
        expect(await call("liveness", "durationWords", { ms })).toBe(liveness.durationWords(ms));
        const used = authority.totalOf(list);
        expect(await call("authority", "totalOf", { amounts: list })).toEqual(asJson(used));
        expect(await call("authority", "overflowOf", { used, size })).toEqual(asJson(authority.overflowOf(used, size)));
      }),
      { seed: seedOf("service entries: generated inputs"), numRuns: 100 },
    );
  });

  it("refuse an input that does not match the schema", async () => {
    await expect(call("grpc", "codeName", { code: "14" })).rejects.toThrow();
  });

  it("read the files of the host", async () => {
    // The manifest of the package is a file that is not a lock record and not an end record
    const file = "package.json";
    const lock = await host.inspectInstanceLock(file, host.nodeHostPorts());
    expect(await call("host", "inspectInstanceLock", { path: file, ports: {} })).toEqual(asJson(lock));
    expect(lock).not.toEqual(await host.inspectInstanceLock(`${file}.none`, host.nodeHostPorts()));
    expect(await call("liveness", "readLastEnd", { file })).toBeNull();
  });
});

describe("the telemetry of a call of an entry", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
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

  it("gives a client span and a server span with the path of the entry, and an error status for a failure", async () => {
    const path = ["service", "host", "parseEnvFile"];
    const input = { text: `TOKEN=${SECRET}` };
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    await new Client({ transport: new LocalTransport({ registry }) }).call<unknown, unknown>(pathToMethod(path), input);
    await outputValue(await invokePath(path, input, { registry, interceptors }), path);
    const failing = ["service", "graphLive", "graphLayers"];
    const cycle = { nodes: [{ id: "a", type: "t", config: null, dependencies: ["a"] }] };
    expect(() => graphLive.graphLayers(cycle.nodes as unknown as Parameters<typeof graphLive.graphLayers>[0])).toThrow();
    await expect((async () => outputValue(await invokePath(failing, cycle, { registry, interceptors }), failing))()).rejects.toThrow();

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const kinds = spans.filter(({ name }) => name === "service.host.parseEnvFile").map(({ kind }) => kind).sort();
    expect(kinds).toEqual([SpanKind.SERVER, SpanKind.CLIENT].sort());
    expect(spans.find(({ name }) => name === "service.graphLive.graphLayers")?.status.code).toBe(SpanStatusCode.ERROR);
    for (const span of spans) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
