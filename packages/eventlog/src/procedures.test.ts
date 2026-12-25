// The procedures of the log: the rights of each caller, the calls in process, the follow and the spans.
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { context } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, defineModule, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { SWITCHES, createDoorbell, openMemoryLog, optionsId, optionsProblems, type EventEnvelope, type OptionsPreview } from "./index.js";
import { eventOptionsProcedures, eventlogProcedures, switchList, type EventlogCaller, type EventTypeOptions, type SwitchList } from "./procedures.js";
import { SHORT_ENTRY, SITE, START, doc, testLog } from "../test/logs.js";
import { ENTRY } from "../test/samples.js";

function setup(caller: EventlogCaller) {
  const doorbell = createDoorbell();
  const { log } = testLog({ onAppend: doorbell.ring });
  const registry = createRegistry(defineModule("@procedures/eventlog", eventlogProcedures({ log, doorbell, callerOf: () => caller })));
  const call = async <T>(name: string, input: unknown): Promise<T> => outputValue((await invokePath(["eventlog", name], input, { registry })) as never) as Promise<T>;
  return { log, call, registry };
}

const TOPIC = { types: ["*"] };

describe("the procedures eventlog.*", () => {
  it("appends, reads, acks and gives the position", async () => {
    const { call } = setup({ readable: "all", appender: SITE, owns: (consumer) => consumer === "indexer" });
    expect(await call("append", { events: [doc(1)] })).toMatchObject({ results: [{ kind: "added" }] });
    const page = await call<{ events: EventEnvelope[]; next: string }>("read", { topic: TOPIC });
    expect(page.events.map((event) => event.id)).toEqual([doc(1).id]);
    await call("ack", { consumer: "indexer", cursor: page.next });
    expect(await call("positions", { consumer: "indexer" })).toMatchObject({ positions: [{ position: 1, lag: 0 }] });
  });

  it("refuses each call with no right", async () => {
    const { call } = setup({ readable: [] });
    for (const [name, input] of [
      ["append", { events: [] }],
      ["lookup", { event: "e1" }],
      ["ack", { consumer: "indexer", cursor: "x" }],
      ["positions", {}],
      ["deadLetters", {}],
      ["retry", { consumer: "indexer", id: "e1" }],
      ["redact", { id: "e1", reason: "a test" }],
      ["sweep", {}],
    ] as const) {
      await expect(call(name, input), name).rejects.toThrow(/cannot/u);
    }
  });

  it("looks up an event by its id, its trace and its type", async () => {
    const { call } = setup({ readable: "all", appender: SITE });
    const trace = "0af7651916cd43dd8448eb211c80319c";
    await call("append", { events: [doc(1), { ...doc(2), traceparent: `00-${trace}-b7ad6b7169203331-01` }] });
    const ids = async (input: unknown) => (await call<{ events: EventEnvelope[] }>("lookup", input)).events.map((event) => event.id);
    expect(await ids({ event: doc(1).id })).toEqual([doc(1).id]);
    expect(await ids({ trace })).toEqual([doc(2).id]);
    expect(await ids({ type: ENTRY.type })).toEqual([doc(2).id, doc(1).id]);
    for (const input of [{}, { event: "e1", trace }, { trace: "not a trace" }]) await expect(call("lookup", input)).rejects.toThrow();
  });

  it("redacts, lists and retries dead letters for an administrator", async () => {
    const { log, call } = setup({ readable: "all", appender: SITE, admin: true });
    await call("append", { events: [doc(1)] });
    log.deadLetters.add("consumer", "indexer", { id: doc(1).id, error: "a failure" });
    expect(await call("retry", { consumer: "indexer", id: doc(1).id })).toEqual({ retry: true });
    expect(await call("redact", { id: doc(1).id, reason: "a test" })).toMatchObject({ redaction: { seq: 1 } });
    expect(await call("deadLetters", {})).toMatchObject({ deadLetters: [{ error: "", retry: true }] });
    expect(await call("sweep", {})).toEqual({ records: [], more: false });
  });

  it("operates with each backend of the log", async () => {
    const doorbell = createDoorbell();
    const log = openMemoryLog({ catalog: [ENTRY], now: () => START, allowWeaker: true, onAppend: doorbell.ring });
    const registry = createRegistry(defineModule("@procedures/eventlog", eventlogProcedures({ log, doorbell, callerOf: () => ({ readable: "all", appender: SITE }) })));
    const call = async (name: string, input: unknown): Promise<unknown> => outputValue((await invokePath(["eventlog", name], input, { registry })) as never);
    await call("append", { events: [doc(1)] });
    expect(await call("read", { topic: TOPIC })).toMatchObject({ events: [{ id: doc(1).id }] });
  });

  it("follows a topic as a stream", async () => {
    const { registry, log } = setup({ readable: "all" });
    log.append([doc(1)], SITE);
    const output = await invokePath<{ kind: string }>(["eventlog", "follow"], { topic: TOPIC }, { registry });
    if (output.kind !== "stream") throw new Error("the follow is a stream");
    const kinds: string[] = [];
    for await (const item of output.items) {
      kinds.push(item.kind);
      if (item.kind === "caught-up") break;
    }
    expect(kinds).toEqual(["events", "caught-up"]);
  });

  it("applies a change of a right to an open follow", async () => {
    let readable: string[] = ["example"];
    const doorbell = createDoorbell();
    const { log } = testLog({ onAppend: doorbell.ring });
    const registry = createRegistry(defineModule("@procedures/eventlog", eventlogProcedures({ log, doorbell, callerOf: () => ({ readable }) })));
    log.append([doc(1), doc(2)], SITE);
    const output = await invokePath<{ kind: string; events?: EventEnvelope[] }>(["eventlog", "follow"], { topic: TOPIC, limit: 1 }, { registry });
    if (output.kind !== "stream") throw new Error("the follow is a stream");
    const ids: string[] = [];
    for await (const item of output.items) {
      if (item.kind === "caught-up") break;
      ids.push(...item.events!.map((event) => event.id));
      readable = [];
    }
    expect(ids).toEqual([doc(1).id]);
  });

  it("gives spans of the log with no subject and no actor", async () => {
    const capture = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = capture.register();
    try {
      const { call } = setup({ readable: "all", appender: { ...SITE, authid: "a-person" }, admin: true });
      await call("append", { events: [doc(1)] });
      await call("sweep", {});
      const spans = await capture.spans();
      expect(spans.map((span) => span.name)).toEqual(expect.arrayContaining(["eventlog.append", "eventlog.sweep"]));
      const text = JSON.stringify(spans.map((span) => span.attributes));
      expect(text).not.toContain("document/1");
      expect(text).not.toContain("a-person");
    } finally {
      unregister();
      context.disable();
      await capture.shutdown();
    }
  });
});

describe("the procedures eventlog.options.*", () => {
  const registry = createRegistry(defineModule("@procedures/eventlog", eventOptionsProcedures({ catalog: [ENTRY, { ...SHORT_ENTRY, type: "document.short" }] })));
  const call = async <T>(name: string, input: unknown = {}): Promise<T> => outputValue((await invokePath(["eventlog", "options", name], input, { registry })) as never) as Promise<T>;

  it("gives each switch, and pairs that the check refuses", async () => {
    const { switches, rules } = await call<SwitchList>("switches");
    expect(switches.map((one) => one.name)).toEqual(SWITCHES.map((one) => one.name));
    expect(rules).toEqual(switchList().rules);
    for (const rule of rules) {
      const options = Object.fromEntries(rule.switches.map((name, index) => [name, { option: rule.values[index] }]));
      expect(optionsProblems(options as never).map((problem) => problem.switches)).toContainEqual(rule.switches);
    }
  });

  it("gives the promises of each type of the catalog", async () => {
    const { types } = await call<{ types: EventTypeOptions[] }>("types");
    expect(types.map((one) => [one.type, one.preview.kind])).toEqual([["document.changed", "good"], ["document.short", "good"]]);
    const [keep, short] = types.map((one) => (one.preview.kind === "good" ? one.preview.id : ""));
    expect(keep).toBe(optionsId());
    expect(short).not.toBe(keep);
  });

  it("previews a good set, a contradiction and a bad value", async () => {
    const preview = (options: Record<string, unknown>): Promise<OptionsPreview> => call("preview", { options });
    expect(await preview({ delivery: "effectively-once" })).toMatchObject({ kind: "good" });
    expect(await preview({ order: "total", priority: "lane" })).toMatchObject({ kind: "refused", problems: [{ switches: ["priority"] }] });
    expect(await preview({ delivery: "always" })).toMatchObject({ kind: "refused", problems: [{ switches: ["delivery"] }] });
    expect(await preview({ speed: "fast" })).toMatchObject({ kind: "refused" });
  });
});
