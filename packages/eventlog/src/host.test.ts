// The host wiring: a host of `@procedures/peer` serves the procedures of `openEventlogHost`, and a page follows the log
// over HTTP with `followLog`. The clock of the host never starts the backstop read of a follow, so only the doorbell can
// wake a follow. No test here reads a time of a run.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { platformClock, type Clock } from "@mark1russell7/algebra/clock";
import { service } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { openDatabase } from "@mark1russell7/sqlite";
import { captureTelemetry, type TelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, ms, seconds } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { createProcedureHost, LOCAL_LISTENER_KNOBS } from "@procedures/peer";
import { afterEach, describe, expect, it } from "vitest";
import { followLog, type FollowClientItem } from "./follow-client.js";
import { openEventlogHost, type EventlogHost } from "./host.js";
import { DOORBELL_RINGS, FOLLOW_BACKSTOP_MS, FOLLOW_CLIENT_SPAN, type EventEnvelope } from "./index.js";
import { ENTRY } from "../test/samples.js";
import { SITE, START, doc } from "../test/logs.js";

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

const TOPIC = { types: ["*"] };

/** A clock that does not start a timer of the backstop read at any time. The platform clock starts each shorter timer. */
function noBackstop(): Clock {
  const real = platformClock({ unref: true });
  return { now: () => real.now(), after: (wait, run) => (wait >= FOLLOW_BACKSTOP_MS ? () => undefined : real.after(wait, run)) };
}

/** A host of one log on a port: the eventlog host, a host of `@procedures/peer` and its service. */
interface Served {
  readonly eventlog: EventlogHost;
  readonly base: string;
  readonly port: number;
  stop(): Promise<void>;
}

/** This function serves a log file over HTTP. Each caller is an administrator that appends as `site`. */
async function serve(file: string, port = 0): Promise<Served> {
  const db = openDatabase(file);
  const eventlog = openEventlogHost({ db, catalog: [ENTRY], now: () => START, clock: noBackstop(), callerOf: () => ({ readable: "all", appender: SITE, admin: true }) });
  const host = createProcedureHost({ name: "eventlog", registry: createRegistry(eventlog.module), listen: [{ port, knobs: LOCAL_LISTENER_KNOBS }] });
  // The package and the peer host can resolve two versions of the service package. Their builders are the same at run time.
  const svc = host.declare(
    service("eventlog-host")
      .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
      .liveness({ type: "window", failAfter: seconds(45) })
      .startup(seconds(10))
      .phase("fail readiness", ms(10))
      .phase("stop intake", ms(200))
      .phase("drain", ms(200))
      .phase("close transports", ms(200))
      .phase("stop the poller", ms(100))
      .phase("tear down dependencies", ms(200))
      .phase("close the health server", ms(100))
      .cooperativeWindow(ms(200))
      .onRepeatSignal("ignore") as unknown as Parameters<typeof host.declare>[0],
  );
  const life = await svc.run({ process: fakeProcess() });
  const base = host.info.endpoints()[0]!.address;
  let stopped = false;
  return {
    eventlog,
    base,
    port: Number(new URL(base).port),
    async stop() {
      if (stopped) return;
      stopped = true;
      await life.shutdown("the test ended");
      await life.done;
      db.close();
    },
  };
}

/** This function gives a client of a page for a host. */
function pageClient(base: string): Client {
  return new Client({ transport: new HttpTransport({ baseUrl: base }) });
}

/** This function gives the next item of a follow, or fails after `wait` ms with no item. */
async function nextItem(follow: AsyncGenerator<FollowClientItem, void>, wait = 3000): Promise<FollowClientItem> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no item in ${String(wait)} ms: nothing woke the follow`)), wait);
  });
  try {
    const step = await Promise.race([follow.next(), late]);
    if (step.done === true) throw new Error("the follow ended");
    return step.value;
  } finally {
    clearTimeout(timer);
  }
}

/** This function gives the ids of the events of an item. */
const idsOf = (item: FollowClientItem): string[] => (item.kind === "events" ? item.events.map((event: EventEnvelope) => event.id) : []);

function folder(): string {
  const path = mkdtempSync(join(tmpdir(), "eventlog-host-"));
  stops.push(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

describe("openEventlogHost on a host of @procedures/peer", () => {
  it("wakes the follow of a page at the ring of an append, from the procedure and from a producer in the process", async () => {
    const served = await serve(join(folder(), "log.db"));
    stops.push(() => served.stop());
    const controller = new AbortController();
    stops.push(() => controller.abort());
    const follow = followLog({ client: pageClient(served.base), topic: TOPIC, signal: controller.signal });
    expect(await nextItem(follow)).toMatchObject({ kind: "caught-up" });

    // A producer on another connection appends through the procedure eventlog.append.
    await pageClient(served.base).call({ service: "eventlog", operation: "append" }, { events: [doc(1)] });
    expect(idsOf(await nextItem(follow))).toEqual([doc(1).id]);

    // A producer in the process of the host appends to the log directly.
    served.eventlog.log.append([doc(2)], SITE);
    expect(idsOf(await nextItem(follow))).toEqual([doc(2).id]);
    expect(served.eventlog.doorbell.count()).toBe(2);
  }, 20_000);

  it("follows from a position: a page with a cursor gets only the later events", async () => {
    const served = await serve(join(folder(), "log.db"));
    stops.push(() => served.stop());
    served.eventlog.log.append([doc(1), doc(2)], SITE);
    const page = served.eventlog.log.read({ topic: TOPIC, readable: "all", limit: 1 });
    if (page.tag === "err") throw new Error("the read failed");
    const controller = new AbortController();
    stops.push(() => controller.abort());
    const follow = followLog({ client: pageClient(served.base), topic: TOPIC, cursor: page.value.next, signal: controller.signal });
    expect(idsOf(await nextItem(follow))).toEqual([doc(2).id]);
    expect(await nextItem(follow)).toMatchObject({ kind: "caught-up" });
  }, 20_000);

  it("resumes from its cursor after a restart of the host, and gets each event one time", async () => {
    const file = join(folder(), "log.db");
    const first = await serve(file);
    stops.push(() => first.stop());
    first.eventlog.log.append([doc(1)], SITE);
    const controller = new AbortController();
    stops.push(() => controller.abort());
    const retries: string[] = [];
    const follow = followLog({ client: pageClient(first.base), topic: TOPIC, signal: controller.signal, backoff: { base: 50 }, maxAttempts: 100, onRetry: (retry) => retries.push(retry.code) });
    expect(idsOf(await nextItem(follow))).toEqual([doc(1).id]);
    expect(await nextItem(follow)).toMatchObject({ kind: "caught-up" });

    // The host stops while the page waits. The follow calls again until the new host on the same port answers.
    const pending = nextItem(follow, 10_000);
    await first.stop();
    const second = await serve(file, first.port);
    stops.push(() => second.stop());
    second.eventlog.log.append([doc(2)], SITE);
    const items = [await pending];
    while (!items.some((item) => idsOf(item).length > 0)) items.push(await nextItem(follow));
    expect(items.flatMap(idsOf)).toEqual([doc(2).id]);
    expect(retries.length).toBeGreaterThan(0);
  }, 30_000);

  it("gives the trace of the page to the call of the host, and counts each ring", async () => {
    const capture = startSdk();
    const served = await serve(join(folder(), "log.db"));
    stops.push(() => served.stop());
    const controller = new AbortController();
    const follow = followLog({ client: pageClient(served.base), topic: TOPIC, signal: controller.signal });
    expect(await nextItem(follow)).toMatchObject({ kind: "caught-up" });
    served.eventlog.log.append([doc(1)], SITE);
    expect(idsOf(await nextItem(follow))).toEqual([doc(1).id]);
    controller.abort();
    await follow.return(undefined);
    await served.stop();

    const spans = await capture.spans();
    const page = spans.find((span) => span.name === FOLLOW_CLIENT_SPAN);
    expect(page).toBeDefined();
    const server = spans.filter((span) => span.kind === SpanKind.SERVER && span.spanContext().traceId === page!.spanContext().traceId);
    expect(server.length).toBeGreaterThan(0);
    const rings = (await capture.metricPoints()).filter((point) => point.name === DOORBELL_RINGS);
    expect(rings.length).toBeGreaterThan(0);
  }, 20_000);
});

/** This function starts the SDK of the test: the capture, its global providers and a context manager. */
function startSdk(): TelemetryCapture {
  const capture = captureTelemetry();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  const unregister = capture.register();
  stops.push(async () => {
    unregister();
    context.disable();
    await capture.shutdown();
  });
  return capture;
}
