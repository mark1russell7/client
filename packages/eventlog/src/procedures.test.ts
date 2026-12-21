// The procedures of the log: the rights of each caller, the calls in process, the follow and the spans.
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { context } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, defineModule, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { createDoorbell, type EventEnvelope } from "./index.js";
import { eventlogProcedures, type EventlogCaller } from "./procedures.js";
import { SITE, doc, testLog } from "../test/logs.js";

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

  it("redacts, lists and retries dead letters for an administrator", async () => {
    const { log, call } = setup({ readable: "all", appender: SITE, admin: true });
    await call("append", { events: [doc(1)] });
    log.deadLetters.add("consumer", "indexer", { id: doc(1).id, error: "a failure" });
    expect(await call("retry", { consumer: "indexer", id: doc(1).id })).toEqual({ retry: true });
    expect(await call("redact", { id: doc(1).id, reason: "a test" })).toMatchObject({ redaction: { seq: 1 } });
    expect(await call("deadLetters", {})).toMatchObject({ deadLetters: [{ error: "", retry: true }] });
    expect(await call("sweep", {})).toEqual({ records: [], more: false });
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
