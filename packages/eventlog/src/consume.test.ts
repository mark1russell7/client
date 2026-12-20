// The consumer step, the dead letters, the retry and the `processed` helper.
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { describe, expect, it } from "vitest";
import { consumeStep, openProcessed, type ConsumeOptions } from "./index.js";
import { SITE, START, doc, testLog } from "../test/logs.js";

const FAST = { base: 1, cap: 1 };

function setup(handle: ConsumeOptions["handle"], options: Partial<ConsumeOptions> = {}) {
  const system = testLog();
  const step = () => consumeStep({ log: system.log, consumer: "indexer", topic: { types: ["*"] }, readable: "all", handle, backoff: FAST, ...options });
  return { ...system, step };
}

describe("a step of a consumer", () => {
  it("does each event, keeps its position, and does not do an event two times", async () => {
    const seen: string[] = [];
    const { log, step } = setup((event) => void seen.push(event.subject!));
    log.append([doc(1), doc(2)], SITE);
    expect(await step()).toEqual({ handled: 2, deadLettered: 0, stopped: false, caughtUp: true });
    log.append([doc(3)], SITE);
    await step();
    expect(seen).toEqual(["document/1", "document/2", "document/3"]);
    expect(log.position("indexer")).toMatchObject({ position: 3, lag: 0 });
  });

  it("writes a dead letter after its tries and goes on, then a retry delivers the event again", async () => {
    let bad = true;
    let calls = 0;
    const seen: string[] = [];
    const { log, step } = setup(
      (event) => {
        if (bad && event.subject === "document/1") {
          calls += 1;
          throw new Error("cannot index");
        }
        seen.push(event.subject!);
      },
      { tries: 3 },
    );
    log.append([doc(1), doc(2)], SITE);
    expect(await step()).toMatchObject({ handled: 1, deadLettered: 1 });
    expect(calls).toBe(3);
    expect(log.deadLetters.list()).toMatchObject([{ kind: "consumer", actor: "indexer", id: doc(1).id, tries: 3, error: "cannot index", retry: false }]);
    bad = false;
    await step();
    expect(seen).toEqual(["document/2"]);
    expect(log.deadLetters.requestRetry("indexer", doc(1).id)).toBe(true);
    await step();
    expect(seen).toEqual(["document/2", "document/1"]);
    expect(log.deadLetters.list()).toEqual([]);
  });

  it("stops before an unknown version, or writes a dead letter for it", async () => {
    const stop = setup(() => {}, { accepts: { "document.changed": [1] }, onUnknown: "stop" });
    stop.log.append([doc(1)], SITE);
    expect(await stop.step()).toMatchObject({ stopped: true, handled: 0 });
    expect(stop.log.position("indexer")).toBeUndefined();
    const dead = setup(() => {}, { accepts: { "document.changed": [1] } });
    dead.log.append([doc(1)], SITE);
    expect(await dead.step()).toMatchObject({ stopped: false, deadLettered: 1 });
  });

  it("starts at the head for a consumer with an outside effect", async () => {
    const seen: string[] = [];
    const { log, step } = setup((event) => void seen.push(event.subject!), { from: "head" });
    log.append([doc(1)], SITE);
    await step();
    log.append([doc(2)], SITE);
    await step();
    expect(seen).toEqual(["document/2"]);
  });

  it("gives each event a span with a link to the span of its producer, and no subject", async () => {
    const capture = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = capture.register();
    try {
      const { log, step } = setup(() => {});
      log.append([{ ...doc(1), traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01" }], SITE);
      await step();
      const spans = await capture.spans();
      const event = spans.find((span) => span.name === "eventlog.consume.event");
      expect(event?.links.map((link) => link.context.traceId)).toEqual(["0af7651916cd43dd8448eb211c80319c"]);
      expect(spans.map((span) => span.name)).toContain("eventlog.consume");
      expect(JSON.stringify(spans.map((span) => span.attributes))).not.toContain("document/1");
    } finally {
      unregister();
      context.disable();
      await capture.shutdown();
    }
  });
});

describe("the processed helper", () => {
  it("does the work of an event one time, in one transaction with the id", () => {
    const { db } = testLog();
    db.exec("CREATE TABLE notes (id TEXT NOT NULL) STRICT");
    const processed = openProcessed(db, { now: () => START });
    const work = (): void => void db.prepare("INSERT INTO notes (id) VALUES (?)").run("1");
    expect(processed.once("indexer", "e1", work).kind).toBe("done");
    expect(processed.once("indexer", "e1", work).kind).toBe("duplicate");
    expect(() =>
      processed.once("indexer", "e2", () => {
        work();
        throw new Error("stop");
      }),
    ).toThrow("stop");
    expect(db.prepare("SELECT count(*) AS n FROM notes").get()).toEqual({ n: 1 });
    expect(processed.has("indexer", "e2")).toBe(false);
    expect(processed.prune(START + 1)).toBe(1);
  });
});
