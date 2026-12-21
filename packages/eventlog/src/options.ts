/**
 * The switches of an event type, as a strategy space: how the log keeps its events, and how a consumer gets them.
 *
 * - Each stage of the space is one switch, and the first option of a switch is its default.
 * - The defaults are the log with no switch: at least once, an order in each workspace, a synced append and five tries.
 * - A rule refuses a contradiction, for example a dead letter of an event that comes at most one time.
 * - `settingsOf` gives the switches as typed values, and `optionsId` gives one id for each set of switches.
 * - `promisesOf` tells what a set of switches holds: the causes of a loss, the duplicates, the order and the times.
 *
 * This module has no browser and no Node import, so an editor of a page can use it.
 */

import { err, ok } from "@mark1russell7/optional";
import { isRecord, type Decoder } from "@mark1russell7/optional/read";
import { canonicalConfig, checkConfig, configId, type SpaceConstraint, type SpaceParam, type StageChoice, type StageOption, type StrategyConfig, type StrategySpace } from "@mark1russell7/strategy-space";
import { problem } from "./read.js";

/** The name of the space. A config names the space with it. */
export const OPTIONS_SPACE_NAME = "event-options";

/** The values of each switch. */
export interface SwitchValueIds {
  readonly delivery: "at-least-once" | "at-most-once" | "effectively-once";
  readonly order: "workspace" | "none" | "key" | "total";
  readonly durability: "sync" | "memory" | "file" | "replica";
  readonly receive: "doorbell" | "poll" | "long-poll" | "stream";
  readonly backpressure: "credit" | "drop-oldest" | "drop-newest" | "spill";
  readonly retention: "keep" | "age" | "count" | "latest" | "archive";
  readonly fanout: "broadcast" | "queue";
  readonly retry: "backoff" | "none";
  readonly failure: "dead-letter" | "stop" | "skip";
  readonly delay: "none" | "after";
  readonly expiry: "none" | "after";
  readonly priority: "single" | "lane";
  readonly batch: "single" | "group";
  readonly versions: "accepts" | "upcast";
}

/** The name of a switch. */
export type SwitchName = keyof SwitchValueIds;

/** The id of a value of a switch. */
export type SwitchValueId<N extends SwitchName> = SwitchValueIds[N];

/** One value of a switch, for a page: its id, its label and what it does. */
export interface SwitchValue {
  readonly id: string;
  readonly text: string;
  readonly params?: readonly SpaceParam[];
}

/** One switch, for a page: its name, its question and its values. The first value is the default. */
export interface SwitchInfo {
  readonly name: SwitchName;
  readonly text: string;
  readonly values: readonly SwitchValue[];
}

/** This function makes a param that is a whole number. */
const whole = (name: string, min: number, max: number, value: number, scale: "linear" | "log" = "log"): SpaceParam => ({ name, kind: "int", min, max, default: value, scale });

/** The largest time of a param, in ms: 30 days. */
const MONTH_MS = 2_592_000_000;

/** The switches, in the order of a page. */
export const SWITCHES: readonly SwitchInfo[] = [
  {
    name: "delivery",
    text: "How many times a consumer does an event",
    values: [
      { id: "at-least-once", text: "The consumer keeps the event until its work ends. After a stop, the event can come again." },
      { id: "at-most-once", text: "The consumer drops the event before its work starts. After a stop, the event does not come again." },
      { id: "effectively-once", text: "The work and the record of the work are one transaction. A second delivery does nothing." },
    ],
  },
  {
    name: "order",
    text: "Which events come in the order of the log",
    values: [
      { id: "workspace", text: "The events of one workspace come in order." },
      { id: "none", text: "The events come in any order, so a slow event stops no other event." },
      { id: "key", text: "The events of one subject come in order." },
      { id: "total", text: "Each event comes after the event before it in the log." },
    ],
  },
  {
    name: "durability",
    text: "What an append holds before its answer",
    values: [
      { id: "sync", text: "The disk has the event. It stays after a power cut." },
      { id: "memory", text: "The memory has the event. It goes when the process stops." },
      { id: "file", text: "The file has the event. It stays when the process stops, and a power cut can lose it." },
      { id: "replica", text: "The disk of a second host has the event too. It stays when one host goes." },
    ],
  },
  {
    name: "receive",
    text: "How a consumer finds a new event",
    values: [
      { id: "doorbell", text: "A ring tells the consumer to read. A read with no ring is the backstop.", params: [whole("backstopMs", 100, 600_000, 5_000)] },
      { id: "poll", text: "The consumer reads the log at an interval.", params: [whole("intervalMs", 100, 3_600_000, 5_000)] },
      { id: "long-poll", text: "A read with no event waits at the log for the next event.", params: [whole("holdMs", 100, 600_000, 30_000)] },
      { id: "stream", text: "The log sends each new event on an open stream." },
    ],
  },
  {
    name: "backpressure",
    text: "What a slow consumer does to the events that wait",
    values: [
      { id: "credit", text: "The consumer reads no more events than its credit. The log keeps the others.", params: [whole("items", 1, 10_000, 64)] },
      { id: "drop-oldest", text: "Above the limit, the oldest event that waits goes.", params: [whole("items", 1, 10_000, 64)] },
      { id: "drop-newest", text: "Above the limit, a new event goes.", params: [whole("items", 1, 10_000, 64)] },
      { id: "spill", text: "Each event goes to the disk of the consumer, with no limit." },
    ],
  },
  {
    name: "retention",
    text: "How long the log keeps an event",
    values: [
      { id: "keep", text: "The log keeps each event." },
      { id: "age", text: "The log removes an event after an age.", params: [whole("days", 1, 36_500, 90)] },
      { id: "count", text: "The log keeps the newest events of the type.", params: [whole("events", 1, 10_000_000, 1_000)] },
      { id: "latest", text: "The log keeps the latest event of each subject." },
      { id: "archive", text: "After an age, the event moves to the backup store.", params: [whole("days", 1, 36_500, 90)] },
    ],
  },
  {
    name: "fanout",
    text: "Who gets an event",
    values: [
      { id: "broadcast", text: "Each consumer gets each event." },
      { id: "queue", text: "The workers of a consumer share the events. One worker has an event for the time of its lease.", params: [whole("leaseMs", 100, 86_400_000, 30_000)] },
    ],
  },
  {
    name: "retry",
    text: "What the consumer does after a failure",
    values: [
      { id: "backoff", text: "The consumer tries again after a wait that doubles.", params: [whole("tries", 2, 100, 5), whole("baseMs", 1, 3_600_000, 100), whole("capMs", 1, 86_400_000, 5_000)] },
      { id: "none", text: "The consumer tries one time." },
    ],
  },
  {
    name: "failure",
    text: "What the consumer does after the last try",
    values: [
      { id: "dead-letter", text: "The event becomes a dead letter, and the consumer goes on." },
      { id: "stop", text: "The consumer stops at the event until a person lets it go on." },
      { id: "skip", text: "The consumer leaves the event out, and goes on." },
    ],
  },
  {
    name: "delay",
    text: "When an event can come",
    values: [
      { id: "none", text: "The event can come at once." },
      { id: "after", text: "The event comes after a time from its append.", params: [whole("ms", 1, MONTH_MS, 60_000)] },
    ],
  },
  {
    name: "expiry",
    text: "When an event is too old to come",
    values: [
      { id: "none", text: "An event is not too old at any time." },
      { id: "after", text: "A consumer leaves out an event after a time from its append.", params: [whole("ms", 1, MONTH_MS, 3_600_000)] },
    ],
  },
  {
    name: "priority",
    text: "Which type goes first",
    values: [
      { id: "single", text: "The type shares the middle lane." },
      { id: "lane", text: "The type has a lane. Lane 0 goes first, and lane 9 goes last.", params: [whole("lane", 0, 9, 0, "linear")] },
    ],
  },
  {
    name: "batch",
    text: "How many events one call of the work gets",
    values: [
      { id: "single", text: "One call gets one event." },
      { id: "group", text: "One call gets a group of events. A group that is not full waits for a time.", params: [whole("events", 2, 1_000, 100), whole("waitMs", 1, 3_600_000, 1_000)] },
    ],
  },
  {
    name: "versions",
    text: "How a consumer reads an older version of the data",
    values: [
      { id: "accepts", text: "The consumer names the versions that it can read." },
      { id: "upcast", text: "A function for each version changes the data into the next version." },
    ],
  },
];

/** The names of the switches, in their order. */
export const SWITCH_NAMES: readonly SwitchName[] = SWITCHES.map((one) => one.name);

/** One rule of the space: the pair of values that it refuses, and the reason. */
export interface SwitchRule {
  readonly constraint: SpaceConstraint;
  readonly reason: string;
}

/** This function makes a rule: a config with `a` does not have `b`. */
const not = (a: readonly [SwitchName, string], b: readonly [SwitchName, string], reason: string): SwitchRule => ({
  constraint: { if: { stage: a[0], option: a[1] }, then: { not: { stage: b[0], option: b[1] } } },
  reason,
});

/** The rules of a delivery that loses no event by itself. */
const lossless = (delivery: "at-least-once" | "effectively-once"): SwitchRule[] => [
  not(["delivery", delivery], ["failure", "skip"], "A skip loses the event, so use a dead letter or a stop."),
  not(["delivery", delivery], ["backpressure", "drop-oldest"], "A drop loses the event, so use credit or spill."),
  not(["delivery", delivery], ["backpressure", "drop-newest"], "A drop loses the event, so use credit or spill."),
  not(["delivery", delivery], ["durability", "memory"], "A stop of the process loses the event, so use file, sync or replica."),
];

/** The rules that refuse a contradiction. */
export const SWITCH_RULES: readonly SwitchRule[] = [
  not(["delivery", "at-most-once"], ["failure", "dead-letter"], "A dead letter asks for one more delivery, and the event comes at most one time."),
  not(["delivery", "at-most-once"], ["failure", "stop"], "A stop keeps the event for one more delivery, and the event comes at most one time."),
  not(["delivery", "at-most-once"], ["retry", "backoff"], "A second try is a second delivery, and the event comes at most one time."),
  ...lossless("at-least-once"),
  ...lossless("effectively-once"),
  not(["fanout", "queue"], ["order", "total"], "One order of all events lets one worker operate, so the other workers of the queue do nothing."),
  not(["fanout", "queue"], ["retention", "latest"], "A queue holds work, and the log removes an earlier event of a subject before a worker does it."),
  not(["priority", "lane"], ["order", "total"], "A lane lets an event go before an earlier one, so there is not one order of all events."),
  not(["durability", "memory"], ["retention", "archive"], "The backup store keeps an event that the log can lose at each stop."),
  not(["durability", "memory"], ["backpressure", "spill"], "The disk of the consumer keeps an event that the log can lose at each stop."),
];

/** The strategy space of the switches. */
export const OPTIONS_SPACE: StrategySpace = {
  schema: "strategy-space/1",
  engine: OPTIONS_SPACE_NAME,
  version: "1",
  stages: SWITCHES.map((one) => ({ name: one.name, options: one.values.map((value): StageOption => ({ id: value.id, params: value.params ?? [] })) })),
  constraints: SWITCH_RULES.map((rule) => rule.constraint),
};

/** The switches that a catalog entry sets. An absent switch has its default. */
export type EventOptions = { readonly [N in SwitchName]?: StageChoice };

/** This function gives the config of the space with the default of each switch that `options` does not set. */
export function optionsConfig(options: EventOptions = {}): StrategyConfig {
  return { space: OPTIONS_SPACE_NAME, stages: Object.fromEntries(SWITCHES.map((one) => [one.name, options[one.name] ?? { option: one.values[0]!.id }])) };
}

/** One problem of a set of switches: the switches of the problem, and the reason. */
export interface OptionsProblem {
  readonly switches: readonly SwitchName[];
  readonly text: string;
}

/** This function gives the problems of the times of a set: a cap below its base, and an expiry before the first delivery. */
function timeProblems({ retry, delayMs, expiryMs }: EventSettings): readonly OptionsProblem[] {
  return [
    ...(retry.capMs < retry.baseMs ? [{ switches: ["retry"] as const, text: "retry backoff: capMs is less than baseMs." }] : []),
    ...(expiryMs !== undefined && expiryMs <= delayMs ? [{ switches: ["expiry", "delay"] as const, text: "expiry after with delay after: the event is too old before it can come." }] : []),
  ];
}

/** This function gives each problem of a set of switches. An empty list tells that the set is good. */
export function optionsProblems(options: EventOptions): readonly OptionsProblem[] {
  const unknown = Object.keys(options).filter((name) => !(SWITCH_NAMES as readonly string[]).includes(name));
  if (unknown.length > 0) return [{ switches: [], text: `There is no switch ${unknown.join(", ")}.` }];
  const config = optionsConfig(options);
  const chosen = (name: string): string | undefined => config.stages[name]?.option;
  const broken = SWITCH_RULES.filter(({ constraint }) => {
    const { not: other } = constraint.then as { readonly not: { readonly stage: string; readonly option: string } };
    return chosen(constraint.if.stage) === constraint.if.option && chosen(other.stage) === other.option;
  }).map(({ constraint, reason }): OptionsProblem => {
    const { not: other } = constraint.then as { readonly not: { readonly stage: string; readonly option: string } };
    return { switches: [constraint.if.stage as SwitchName, other.stage as SwitchName], text: `${constraint.if.stage} ${String(constraint.if.option)} with ${other.stage} ${other.option}: ${reason}` };
  });
  const others = checkConfig(OPTIONS_SPACE, config)
    .filter((one) => one.claim !== "constraint")
    .map((one): OptionsProblem => ({ switches: SWITCH_NAMES.filter((name) => one.detail.includes(name)), text: one.detail }));
  return [...others, ...broken, ...(others.length === 0 ? timeProblems(settingsFrom(config)) : [])];
}

/** This function gives the id of a set of switches. Two spellings of one set give one id. It throws for a set with a problem. */
export function optionsId(options: EventOptions = {}): string {
  const [first] = optionsProblems(options);
  if (first !== undefined) throw new RangeError(first.text);
  return configId(OPTIONS_SPACE, optionsConfig(options));
}

/** This function gives the switches that differ from their defaults, in one spelling. It throws for a set with a problem. */
export function compactOptions(options: EventOptions): EventOptions {
  const [first] = optionsProblems(options);
  if (first !== undefined) throw new RangeError(first.text);
  const stages = canonicalConfig(OPTIONS_SPACE, optionsConfig(options)).stages;
  const defaults = canonicalConfig(OPTIONS_SPACE, optionsConfig()).stages;
  return Object.fromEntries(
    SWITCH_NAMES.filter((name) => JSON.stringify(stages[name]) !== JSON.stringify(defaults[name])).map((name) => [name, stages[name]!]),
  ) as EventOptions;
}

/** The switches as typed values, with each default. */
export interface EventSettings {
  readonly delivery: SwitchValueId<"delivery">;
  readonly order: SwitchValueId<"order">;
  readonly durability: SwitchValueId<"durability">;
  /** The mode, and its time: the backstop, the interval or the hold. A stream has the time of the default backstop. */
  readonly receive: { readonly mode: SwitchValueId<"receive">; readonly ms: number };
  /** The mode, and the highest count of events that wait. It is `Infinity` for `spill`. */
  readonly backpressure: { readonly mode: SwitchValueId<"backpressure">; readonly items: number };
  readonly retention: { readonly mode: "keep" } | { readonly mode: "latest" } | { readonly mode: "age" | "archive"; readonly days: number } | { readonly mode: "count"; readonly events: number };
  /** The lease of a worker of a queue, in ms, or `undefined` for a broadcast. */
  readonly leaseMs: number | undefined;
  /** The tries of one event, and the waits between them. One try is no retry. */
  readonly retry: { readonly tries: number; readonly baseMs: number; readonly capMs: number };
  readonly failure: SwitchValueId<"failure">;
  /** The time from the append to the first delivery, in ms. */
  readonly delayMs: number;
  /** The time from the append after which the event does not come, in ms, or `undefined`. */
  readonly expiryMs: number | undefined;
  /** The lane from 0 to 9. A type with no lane has the lane 5. */
  readonly lane: number;
  /** The highest count of events of one call, and the wait of a group that is not full, in ms. */
  readonly batch: { readonly events: number; readonly waitMs: number };
  readonly versions: SwitchValueId<"versions">;
}

/** The lane of a type with no lane. */
export const DEFAULT_LANE: number = 5;

/** This function reads a config. A param with no value has the default of the space. */
function settingsFrom(config: StrategyConfig): EventSettings {
  const id = <N extends SwitchName>(name: N): SwitchValueId<N> => config.stages[name]!.option as SwitchValueId<N>;
  const param = (name: SwitchName, key: string): number => {
    const declared = SWITCHES.find((one) => one.name === name)!.values.find((value) => value.id === id(name))?.params?.find((one) => one.name === key);
    return (config.stages[name]!.params?.[key] ?? declared?.default) as number;
  };
  const receive = id("receive");
  const backpressure = id("backpressure");
  const retention = id("retention");
  return {
    delivery: id("delivery"),
    order: id("order"),
    durability: id("durability"),
    receive: { mode: receive, ms: receive === "stream" ? 5_000 : param("receive", { doorbell: "backstopMs", poll: "intervalMs", "long-poll": "holdMs" }[receive]) },
    backpressure: { mode: backpressure, items: backpressure === "spill" ? Number.POSITIVE_INFINITY : param("backpressure", "items") },
    retention:
      retention === "keep" || retention === "latest" ? { mode: retention } : retention === "count" ? { mode: retention, events: param("retention", "events") } : { mode: retention, days: param("retention", "days") },
    leaseMs: id("fanout") === "queue" ? param("fanout", "leaseMs") : undefined,
    retry: id("retry") === "none" ? { tries: 1, baseMs: 0, capMs: 0 } : { tries: param("retry", "tries"), baseMs: param("retry", "baseMs"), capMs: param("retry", "capMs") },
    failure: id("failure"),
    delayMs: id("delay") === "none" ? 0 : param("delay", "ms"),
    expiryMs: id("expiry") === "none" ? undefined : param("expiry", "ms"),
    lane: id("priority") === "single" ? DEFAULT_LANE : param("priority", "lane"),
    batch: id("batch") === "single" ? { events: 1, waitMs: 0 } : { events: param("batch", "events"), waitMs: param("batch", "waitMs") },
    versions: id("versions"),
  };
}

/** This function gives the switches as typed values. It throws a `RangeError` for a set with a problem. */
export function optionsSettings(options: EventOptions = {}): EventSettings {
  const [first] = optionsProblems(options);
  if (first !== undefined) throw new RangeError(first.text);
  return settingsFrom(optionsConfig(options));
}

/** The parts of a catalog entry that the switches read. */
export interface EntryOptions {
  readonly retention: "keep" | { readonly maxAgeDays: number };
  readonly options?: EventOptions | undefined;
}

/** This function gives the switches of a catalog entry. The field `retention` of the entry is a short form of its switch. */
export function entryOptions(entry: EntryOptions): EventOptions {
  const { retention, options = {} } = entry;
  return retention === "keep" ? options : { retention: { option: "age", params: { days: retention.maxAgeDays } }, ...options };
}

/** This function gives the settings of a catalog entry. */
export function settingsOf(entry: EntryOptions): EventSettings {
  return optionsSettings(entryOptions(entry));
}

/**
 * This decoder gives the switches of a catalog file. Each switch is the id of a value, or a record with `option` and
 * `params`. It refuses an unknown switch, a bad value and a contradiction, and it names the switch and the reason.
 */
export const decodeEventOptions: Decoder<EventOptions> = (value) => {
  if (!isRecord(value)) return err(problem([], "a record of switches", value));
  const options: Partial<Record<SwitchName, StageChoice>> = {};
  for (const [name, given] of Object.entries(value)) {
    const known = SWITCHES.find((one) => one.name === name);
    if (known === undefined) return err(problem([name], `a switch: ${SWITCH_NAMES.join(", ")}`, given));
    const option = isRecord(given) ? given["option"] : given;
    const { values } = known;
    const chosen = values.find((one) => one.id === option);
    if (chosen === undefined) return err(problem([name], `one of ${values.map((one) => one.id).join(", ")}`, given));
    const params = isRecord(given) ? given["params"] : undefined;
    if (params !== undefined && !isRecord(params)) return err(problem([name, "params"], "a record of numbers", params));
    options[known.name] = params === undefined ? { option: chosen.id } : { option: chosen.id, params: params as Record<string, number> };
  }
  const [first] = optionsProblems(options);
  if (first === undefined) return ok(options);
  // The defaults have no problem, so the input sets one of the switches of the problem.
  const at = first.switches.find((name) => options[name] !== undefined)!;
  return err(problem([at], first.text, value[at]));
};

/** The causes of the loss of an event. */
export type LossCause = "process-stop" | "power-cut" | "host-loss" | "consumer-stop" | "failure" | "overflow" | "expiry" | "retention";

/** What a set of switches holds. */
export interface EventPromises {
  /** The causes that can lose an event, or its delivery. An empty list is no loss, also when one host goes. */
  readonly loss: readonly LossCause[];
  /**
   * The duplicates of a consumer. `none`: the work starts at most one time. `delivery`: the work can start again after a
   * stop or a failure. `no-effect`: the work can start again, and its writes stay one time.
   */
  readonly duplicates: "none" | "delivery" | "no-effect";
  /** The events that come in the order of the log. */
  readonly order: SwitchValueId<"order">;
  /** The earliest time of a delivery after the append, in ms. */
  readonly notBeforeMs: number;
  /** The latest start of a delivery after the append, in ms, or `undefined`. */
  readonly notAfterMs: number | undefined;
  /** The longest time from an append to its read by a consumer with no work, when no ring comes, in ms. */
  readonly findMs: number;
}

/** This function gives the promises of a set of settings. The conformance suite holds each of them. */
export function promisesOf(settings: EventSettings): EventPromises {
  const { delivery, durability, failure, backpressure, retention, expiryMs } = settings;
  const loss: LossCause[] = [];
  if (durability === "memory") loss.push("process-stop");
  if (durability === "memory" || durability === "file") loss.push("power-cut");
  if (durability !== "replica") loss.push("host-loss");
  if (delivery === "at-most-once") loss.push("consumer-stop");
  if (failure === "skip") loss.push("failure");
  if (backpressure.mode === "drop-oldest" || backpressure.mode === "drop-newest") loss.push("overflow");
  if (expiryMs !== undefined) loss.push("expiry");
  if (retention.mode === "age" || retention.mode === "count" || retention.mode === "latest") loss.push("retention");
  return {
    loss,
    duplicates: delivery === "at-most-once" ? "none" : delivery === "effectively-once" ? "no-effect" : "delivery",
    order: settings.order,
    notBeforeMs: settings.delayMs,
    notAfterMs: expiryMs,
    findMs: settings.receive.ms,
  };
}

/** The text of each cause of a loss. */
const LOSS_TEXT: Readonly<Record<LossCause, string>> = {
  "process-stop": "a stop of the process of the log",
  "power-cut": "a power cut",
  "host-loss": "the loss of the host",
  "consumer-stop": "a stop of the consumer during the work",
  failure: "a failure of the last try",
  overflow: "a slow consumer above its limit",
  expiry: "a delivery after the expiry",
  retention: "a read after the retention",
};

/** The text of each kind of duplicates. */
const DUPLICATE_TEXT: Readonly<Record<EventPromises["duplicates"], string>> = {
  none: "The work of an event starts at most one time.",
  delivery: "The work of an event can start again after a stop or a failure, so make the work idempotent.",
  "no-effect": "The writes of the work stay one time, also when the event comes again.",
};

/** The text of each order. */
const ORDER_TEXT: Readonly<Record<EventPromises["order"], string>> = {
  none: "The events can come in any order.",
  key: "The events of one subject come in the order of the log.",
  workspace: "The events of one workspace come in the order of the log.",
  total: "All events come in the order of the log.",
};

/** This function gives the promises as sentences, for the preview of an editor. */
export function promiseText(promises: EventPromises): readonly string[] {
  const { loss, notBeforeMs, notAfterMs } = promises;
  return [
    loss.length === 0 ? "No one fault loses an event." : `These causes can lose an event: ${loss.map((cause) => LOSS_TEXT[cause]).join(", ")}.`,
    DUPLICATE_TEXT[promises.duplicates],
    ORDER_TEXT[promises.order],
    ...(notBeforeMs === 0 ? [] : [`An event comes ${String(notBeforeMs)} ms or more after its append.`]),
    ...(notAfterMs === undefined ? [] : [`No work starts ${String(notAfterMs)} ms or more after the append.`]),
    `With no ring, a consumer finds a new event in ${String(promises.findMs)} ms.`,
  ];
}

/** The preview of a set of switches: its problems, or its id, its switches in one spelling and its promises. */
export type OptionsPreview =
  | { readonly kind: "refused"; readonly problems: readonly OptionsProblem[] }
  | { readonly kind: "good"; readonly id: string; readonly options: EventOptions; readonly promises: EventPromises; readonly text: readonly string[] };

/** This function gives the preview of a set of switches. An editor shows it at each change. */
export function previewOptions(options: EventOptions): OptionsPreview {
  const problems = optionsProblems(options);
  if (problems.length > 0) return { kind: "refused", problems };
  const promises = promisesOf(optionsSettings(options));
  return { kind: "good", id: optionsId(options), options: compactOptions(options), promises, text: promiseText(promises) };
}
