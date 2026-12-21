/**
 * The conformance suite of the event log: one simulation that each backend passes, for each set of switches.
 *
 * - A run is data: a set of switches and a plan. The plan has the appends, the work, the steps of the clock and the
 *   faults. A fault is a failure of the work, a stop of a worker, a restart of the log or the loss of a host.
 * - The same input gives the same run.
 * - `simulate` does the plan on a backend and keeps a history: each accepted event, each start of the work and each write
 *   of the work. Then it lets each consumer end its work.
 * - `promiseBreaks` compares a history with the promises of `promisesOf`. An empty list is a pass.
 * - A break is a loss that the promises do not permit, a duplicate, an unknown event, a wrong order or a wrong time.
 *   A group that is too large and a count of waiting events above the credit are breaks too.
 *
 * An adapter of a new backend gives its own `ConformanceAdapter` to `simulate`. The caller gives the SQLite connection of
 * the consumers and the fault of each call. This module needs no test framework, and it has no browser and no Node import.
 */

import { type Result } from "@mark1russell7/optional";
import { type SqlConnection } from "@mark1russell7/sqlite/portable";
import { type Awaitable, type BackendSupport, type EventBackend } from "./backend.js";
import { decodeCatalogEntry, type EventTypeEntry } from "./catalog.js";
import { type EventEnvelope } from "./envelope.js";
import { buildEvent } from "./identity.js";
import { type Appender } from "./log.js";
import { optionsSettings, promisesOf, type EventOptions, type EventPromises, type EventSettings, type LossCause } from "./options.js";
import { openSubscription, type Subscription } from "./subscription.js";

/** One open backend of a run. */
export interface ConformanceTarget {
  /** This function gives the backend of this moment: another one after a restart or a failover. */
  readonly backend: () => EventBackend;
  /** This function stops the process of the log and starts it again. */
  readonly restart?: (() => Awaitable<void>) | undefined;
  /**
   * This function takes the host of the log away, and a second host takes the log. It ends when the log has two hosts
   * again, because the loss of the second host before that time is a second fault.
   */
  readonly failover?: (() => Awaitable<void>) | undefined;
  readonly close: () => Awaitable<void>;
}

/** The adapter of one backend. */
export interface ConformanceAdapter {
  readonly support: BackendSupport;
  open(options: { readonly catalog: readonly EventTypeEntry[]; readonly now: () => number }): Awaitable<ConformanceTarget>;
}

/** One event of a plan: the number of its type (0 or 1), of its workspace and of its subject. */
export interface PlanEvent {
  readonly type: number;
  readonly workspace: number;
  readonly subject: number;
}

/** One step of a plan. */
export type PlanStep =
  | { readonly do: "append"; readonly events: readonly PlanEvent[] }
  /** Worker 0 or 1 does steps. In a broadcast, each is a consumer. In a queue, the two share the work. */
  | { readonly do: "work"; readonly worker: number; readonly steps: number }
  /** The next calls of the work fail. */
  | { readonly do: "fail"; readonly times: number }
  /** The next call of the work stops its worker: before its write, or after its write and before the end of the call. */
  | { readonly do: "stop"; readonly at: "before" | "after" }
  | { readonly do: "restart" }
  | { readonly do: "failover" }
  | { readonly do: "tick"; readonly ms: number };

/** The fault of one call of the backend: an error before the call or after it, a second call, or a wait in ms. */
export type CallFault = "before" | "after" | "twice" | { readonly ms: number };

/** The input of one run. */
export interface SimulationInput {
  readonly adapter: ConformanceAdapter;
  readonly options: EventOptions;
  readonly plan: readonly PlanStep[];
  /** This function gives a new connection for the state of the consumers, for example a database in memory. */
  readonly database: () => SqlConnection;
  /** The fault of the call with a number, from 0. The end of the run has no fault. */
  readonly faults?: ((call: number) => CallFault | undefined) | undefined;
}

/** One event that the log accepted. */
export interface AcceptedEvent {
  readonly id: string;
  readonly seq: number;
  readonly type: string;
  readonly workspace: string;
  readonly subject: string;
  readonly at: number;
}

/** One call of the work: its events, its time, and true when its write stayed. */
export interface WorkCall {
  readonly consumer: string;
  readonly ids: readonly string[];
  readonly at: number;
  readonly wrote: boolean;
}

/** What occurred in a run. */
export interface History {
  readonly settings: EventSettings;
  readonly accepted: readonly AcceptedEvent[];
  readonly calls: readonly WorkCall[];
  /** The ids that each consumer has as dead letters at the end. */
  readonly letters: ReadonlyMap<string, ReadonlySet<string>>;
  /** The ids in the log at the end, with their positions. */
  readonly log: ReadonlyMap<string, number>;
  /** The most events that waited in the rows of one consumer after a step. */
  readonly mostWaiting: number;
  /** The causes that occurred in the run and can lose an event. */
  readonly causes: ReadonlySet<LossCause>;
  /** True when a stop, a failure or a fault occurred. Only then can the work of an event start two times. */
  readonly trouble: boolean;
}

const APPENDER: Appender = { producer: "probe", authtype: "service", authid: "probe" };

/** The start of the clock of each run. */
const START: number = Date.parse("2026-03-04T05:06:07.089Z");

/** The most rounds of the end of a run. More rounds are a consumer that does not end its work. */
const END_ROUNDS: number = 2_000;

/** This function makes the two types of a run. They have the same switches. */
function probeEntry(type: string, options: EventOptions): EventTypeEntry {
  const entry = decodeCatalogEntry({
    type,
    title: "A probe",
    description: "An event of the conformance suite.",
    owner: "probe",
    key: ["data.n"],
    versions: [{ version: 1, started: "2026-01-02", schema: { type: "object", required: ["n"] } }],
    scope: { rule: "workspace" },
    producers: [{ id: "probe", sources: ["/probe"] }],
    options,
  });
  return goodOf(entry);
}

/** This function gives the value of a result. It throws for an error, because each result of the suite is good. */
function goodOf<T, E>(result: Result<T, E>): T {
  if (result.tag === "err") throw new Error(`The log gave an error for a good call: ${JSON.stringify(result.error)}`);
  return result.value;
}

/** The error of a fault of the backend. */
class FaultError extends Error {
  override readonly name = "FaultError";
}

/** This function puts the faults into the calls of a backend. `pass` true gives each call with no fault. */
function faulty(backend: EventBackend, next: () => CallFault | undefined, wait: (ms: number) => void): EventBackend {
  const call = async <T>(work: () => Awaitable<T>): Promise<T> => {
    const fault = next();
    if (fault === "before") throw new FaultError("the call did not reach the log");
    if (typeof fault === "object") wait(fault.ms);
    const result = await work();
    if (fault === "after") throw new FaultError("the answer of the log got lost");
    return fault === "twice" ? work() : result;
  };
  // Each function of the backend and of its dead letters is a call. The id is a text.
  const wrapped = <T extends object>(target: T): T =>
    new Proxy(target, {
      get: (_, name) => {
        const value: unknown = Reflect.get(target, name);
        if (typeof value === "function") return (...input: unknown[]) => call(() => value.apply(target, input) as unknown);
        return typeof value === "object" ? wrapped(value as object) : value;
      },
    });
  return wrapped(backend);
}

/** This function runs a plan on a backend, and gives its history. */
export async function simulate(input: SimulationInput): Promise<History> {
  const { adapter, options, plan } = input;
  const settings = optionsSettings(options);
  const catalog = [probeEntry("probe.first", options), probeEntry("probe.second", options)];
  const clock = { now: START };
  const target = await adapter.open({ catalog, now: () => clock.now });
  const queue = settings.leaseMs !== undefined;
  const databases = queue ? [input.database()] : [input.database(), input.database()];
  const accepted: AcceptedEvent[] = [];
  const calls: WorkCall[] = [];
  const causes = new Set<LossCause>();
  let trouble = false;
  let mostWaiting = 0;
  let made = 0;
  let call = 0;
  let faults = input.faults;
  let failing = 0;
  let stopping: "before" | "after" | undefined;

  const backend = (): EventBackend =>
    faulty(
      target.backend(),
      () => {
        const fault = faults?.(call++);
        if (fault !== undefined) trouble = true;
        return fault;
      },
      (ms) => (clock.now += ms),
    );

  /** One worker: its subscription, and the sign that its process stopped. */
  const workers: { subscription?: Subscription | undefined; stopped?: () => void }[] = [{}, {}];
  const consumerOf = (worker: number): string => (queue ? "workers" : `consumer-${String(worker)}`);

  for (const db of databases) db.exec("CREATE TABLE effects (n INTEGER PRIMARY KEY, ids TEXT NOT NULL) STRICT");

  const open = (worker: number): Subscription => {
    const db = databases[queue ? 0 : worker]!;
    const consumer = consumerOf(worker);
    // Each call of the backend goes to the log as it is now, so a subscription continues after a restart of the log.
    const log = new Proxy({} as EventBackend, { get: (_, name: string) => Reflect.get(backend(), name) as unknown });
    const handle = (events: readonly EventEnvelope[]): void | Promise<void> => {
      const n = calls.length;
      const record = (wrote: boolean): void => void calls.push({ consumer, ids: events.map((event) => event.id), at: clock.now, wrote });
      const effect = (): void => void db.prepare("INSERT INTO effects (n, ids) VALUES (?, ?)").run(n, JSON.stringify(events.map((event) => event.id)));
      const fail = (): never => {
        record(false);
        trouble = true;
        if (settings.failure === "skip") causes.add("failure");
        throw new Error("the work failed");
      };
      if (failing > 0) {
        failing -= 1;
        return fail();
      }
      if (stopping !== undefined) {
        const at = stopping;
        stopping = undefined;
        trouble = true;
        // The work of a transaction does not await, so a stop of the process is a rollback.
        if (settings.delivery === "effectively-once") {
          effect();
          return fail();
        }
        if (settings.delivery === "at-most-once") causes.add("consumer-stop");
        if (at === "after") effect();
        record(at === "after");
        workers[worker]!.stopped!();
        return new Promise<void>(() => undefined);
      }
      effect();
      record(true);
      return undefined;
    };
    return openSubscription(db, { log, catalog, consumer, topic: { types: ["probe.*"] }, readable: "all", handle, now: () => clock.now, worker: `worker-${String(worker)}`, onReset: "start" });
  };

  /** This function keeps the causes of a loss that a worker counted. */
  const count = (subscription: Subscription | undefined): void => {
    if (subscription === undefined) return;
    const { dropped, expired } = subscription.totals();
    if (dropped > 0) causes.add("overflow");
    if (expired > 0) causes.add("expiry");
  };

  /** This function does one step of a worker. It gives false when the worker has nothing to do at this time. */
  const work = async (index: number): Promise<{ readonly busy: boolean; readonly nextAt: number | undefined; readonly stopped: boolean }> => {
    const worker = workers[index]!;
    worker.subscription ??= open(index);
    const gone = new Promise<"gone">((resolve) => {
      worker.stopped = () => resolve("gone");
    });
    try {
      const report = await Promise.race([worker.subscription.step(), gone]);
      if (report === "gone") {
        count(worker.subscription);
        worker.subscription = undefined;
        return { busy: true, nextAt: undefined, stopped: false };
      }
      mostWaiting = Math.max(mostWaiting, worker.subscription.waiting());
      return { busy: !report.idle, nextAt: report.nextAt, stopped: report.stopped };
    } catch (error) {
      if (!(error instanceof FaultError)) throw error;
      return { busy: true, nextAt: undefined, stopped: false };
    } finally {
      count(worker.subscription);
    }
  };

  const append = async (events: readonly PlanEvent[]): Promise<void> => {
    const built = events.map(({ type, workspace, subject }) => {
      made += 1;
      return goodOf(buildEvent(catalog[type % 2]!, { source: "/probe", schemaversion: 1, time: new Date(clock.now).toISOString(), workspace: `space-${String(workspace)}`, subject: `subject/${String(subject)}`, data: { n: made } }));
    });
    // A producer sends the same events again until the log answers.
    for (;;) {
      try {
        const results = await backend().append(built, APPENDER);
        for (const [index, result] of results.entries()) {
          const event = built[index]!;
          const stored = await target.backend().get(event.id);
          if (!["added", "duplicate"].includes(result.kind) || stored === undefined) throw new Error(`The log gave ${result.kind} for a new event, and ${stored === undefined ? "no" : "an"} event for its id.`);
          accepted.push({ id: event.id, seq: Number(stored.sequence), type: event.type, workspace: event.workspace, subject: event.subject!, at: Date.parse(stored.recordedtime!) });
        }
        return;
      } catch (error) {
        if (!(error instanceof FaultError)) throw error;
      }
    }
  };

  try {
    for (const step of plan) {
      if (step.do === "append") await append(step.events);
      else if (step.do === "fail") failing = step.times;
      else if (step.do === "stop") stopping = step.at;
      else if (step.do === "tick") clock.now += step.ms;
      else if (step.do === "restart") {
        causes.add("process-stop");
        await target.restart?.();
      } else if (step.do === "failover") {
        if (target.failover === undefined) continue;
        causes.add("process-stop").add("host-loss");
        trouble = true;
        await target.failover();
      } else {
        for (let count = 0; count < step.steps; count += 1) if (!(await work(step.worker % 2)).busy) break;
      }
    }

    // The end: no fault, no failure, and time for each delay, lease and wait.
    faults = undefined;
    failing = 0;
    stopping = undefined;
    for (let round = 0; ; round += 1) {
      if (round > END_ROUNDS) throw new Error("A consumer does not end its work.");
      const reports = [await work(0), await work(1)];
      for (const [index, report] of reports.entries()) if (report.stopped) workers[index]!.subscription!.resume("retry");
      if (reports.some((report) => report.busy || report.stopped)) continue;
      const times = reports.flatMap((report) => (report.nextAt === undefined ? [] : [report.nextAt]));
      if (times.length === 0) break;
      clock.now = Math.max(clock.now + 1, Math.min(...times));
    }

    const effects = new Set(databases.flatMap((db, index) => (db.prepare("SELECT n FROM effects").all() as { n: number }[]).map((row) => `${String(index)}:${String(row.n)}`)));
    const letters = new Map<string, Set<string>>();
    for (const consumer of new Set([consumerOf(0), consumerOf(1)])) letters.set(consumer, new Set((await target.backend().deadLetters.list({ kind: "consumer", actor: consumer })).map((letter) => letter.id)));
    const log = new Map<string, number>();
    for (let cursor: string | undefined; ; ) {
      const page = goodOf(await target.backend().read({ topic: { types: ["*"] }, readable: "all", cursor, limit: 1000 }));
      for (const event of page.events) log.set(event.id, Number(event.sequence));
      if (page.next === page.head) break;
      cursor = page.next;
    }
    return {
      settings,
      accepted,
      // The table of the effects is the proof: a rollback takes the row away.
      calls: calls.map((one, n) => ({ ...one, wrote: effects.has(`${String(queue ? 0 : one.consumer === consumerOf(0) ? 0 : 1)}:${String(n)}`) })),
      letters,
      log,
      mostWaiting,
      causes,
      trouble,
    };
  } finally {
    await target.close();
  }
}

/** This function gives each break of the promises in a history. `promises` are the promises of the settings of the run when absent. */
export function promiseBreaks(history: History, promises: EventPromises = promisesOf(history.settings)): readonly string[] {
  const { accepted, calls, letters, log, causes, settings } = history;
  const breaks: string[] = [];
  // A log in memory starts again from position 1, so the order of the answers is the order of the events.
  const byId = new Map(accepted.map((event, order) => [event.id, { ...event, order }] as const));
  const permitted = promises.loss.some((cause) => causes.has(cause));

  // The log: each accepted event is in it, and no position comes two times.
  const lostByLog = promises.loss.some((cause) => ["process-stop", "power-cut", "host-loss", "retention"].includes(cause) && causes.has(cause));
  for (const event of accepted) if (!log.has(event.id) && !lostByLog) breaks.push(`loss: the log does not have ${event.id}, which it accepted`);
  if (new Set(log.values()).size !== log.size) breaks.push("position: two events have one position");

  for (const [consumer, dead] of letters) {
    const own = calls.filter((call) => call.consumer === consumer);
    const starts = own.flatMap((call) => call.ids);
    const effects = own.filter((call) => call.wrote).flatMap((call) => call.ids);
    const count = (ids: readonly string[]): Map<string, number> => ids.reduce((counts, id) => counts.set(id, (counts.get(id) ?? 0) + 1), new Map<string, number>());

    // The delivery: each accepted event has its work or a dead letter.
    const did = new Set(effects);
    for (const event of accepted) if (!did.has(event.id) && !dead.has(event.id) && !permitted) breaks.push(`loss: ${consumer} did not get ${event.id}`);

    // The duplicates.
    const limited = promises.duplicates === "none" ? starts : promises.duplicates === "no-effect" || !history.trouble ? effects : [];
    for (const [id, times] of count(limited)) if (times > 1) breaks.push(`duplicate: ${consumer} did ${id} ${String(times)} times`);

    // The order of the first write of each event. The events of one scope come by their positions.
    const last = new Map<string, AcceptedEvent & { readonly order: number }>();
    for (const id of new Set(promises.order === "none" ? [] : effects)) {
      const event = byId.get(id);
      if (event === undefined) continue;
      const scope = promises.order === "total" ? "" : JSON.stringify([event.type, event.workspace, ...(promises.order === "key" ? [event.subject] : [])]);
      const before = last.get(scope);
      if (before !== undefined && before.order > event.order) breaks.push(`order: ${consumer} did the position ${String(event.seq)} after ${String(before.seq)}`);
      else last.set(scope, event);
    }

    // The times and the groups.
    for (const call of own) {
      if (call.ids.length > settings.batch.events) breaks.push(`group: one call got ${String(call.ids.length)} events`);
      for (const id of call.ids) {
        const event = byId.get(id);
        if (event === undefined) {
          breaks.push(`unknown: ${consumer} got ${id}, which the log did not accept`);
          continue;
        }
        if (call.at < event.at + promises.notBeforeMs) breaks.push(`time: ${id} came ${String(call.at - event.at)} ms after its append`);
        if (promises.notAfterMs !== undefined && call.at >= event.at + promises.notAfterMs) breaks.push(`time: ${id} came ${String(call.at - event.at)} ms after its append, which is too late`);
      }
    }
  }
  // An event that waits for its delay or its next try uses no credit, so the limit holds with no delay and no trouble.
  if (settings.delayMs === 0 && !history.trouble && history.mostWaiting > settings.backpressure.items) breaks.push(`credit: ${String(history.mostWaiting)} events waited`);
  return breaks;
}
