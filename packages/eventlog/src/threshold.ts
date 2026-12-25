/**
 * The event type `telemetry.threshold.crossed`: a burn alert of an SLO started or stopped, with its evidence.
 *
 * Telemetry is not copied into the event log. A program reads a saved query of the telemetry, and only a crossing of a threshold
 * becomes an event:
 *
 * 1. `sloCrossings` of `@mark1russell7/otel-sink` gives the crossings of one pass over the error budget of each SLO.
 * 2. `crossingLine` gives the line of a crossing for a log of JSON lines. The line holds the query, the two windows with their burn
 *    rates, the value, the threshold and the budget. Thus the event keeps its meaning after a prune of the telemetry.
 * 3. `alertState` folds the lines to the alerts that are on. The next pass starts from this state, so there is no second state file.
 * 4. `thresholdCrossedFact` gives the fact of a line for `buildEvent`. The trace of the pass goes to the envelope of the event.
 *
 * `parseThresholdRule` reads the rule of such a program: the hysteresis, and the workspace of the events of each service. This module
 * has no Node import and does no input or output.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { JSON_SCHEMA_DRAFT, type EventTypeEntry, type Producer, type Retention, type ScopeRule } from "./catalog.js";
import { ENVELOPE_PATTERNS, type JsonValue } from "./envelope.js";
import { type EventFact } from "./identity.js";

/** The name of the event type. */
export const THRESHOLD_CROSSED: string = "telemetry.threshold.crossed";

/** The version of the schema of the data of `thresholdCrossedFact`. */
export const THRESHOLD_CROSSED_VERSION: number = 1;

/** The key fields of the type. The time is part of the key, so an alert that starts two times gives two events. */
export const THRESHOLD_CROSSED_KEY: readonly string[] = ["data.query", "data.alert", "data.state", "time"];

/** The procedure of the telemetry that a rule names: the error budget of each SLO. */
export const THRESHOLD_PROCEDURE: "sink.slo" = "sink.slo";

/** The start of the query id of an SLO in a line and in an event. */
export const SLO_QUERY_PREFIX: string = "slo-";

/** The states of an alert after a crossing. */
export const CROSSING_STATES = ["firing", "resolved"] as const;

/** One state of an alert. */
export type CrossingState = (typeof CROSSING_STATES)[number];

const RATE: JsonValue = { type: "number", minimum: 0 };
const WINDOW: JsonValue = { type: "string", pattern: "^[0-9]{1,4}(ms|s|m|h|d)$", maxLength: 8 };

/** The JSON Schema of the data, draft 2020-12. */
export const THRESHOLD_CROSSED_SCHEMA: Readonly<Record<string, JsonValue>> = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: ["query", "service", "alert", "state", "value", "threshold", "clearBelow", "window", "windowBurn", "shortWindow", "shortBurn", "objective", "spent"],
  properties: {
    query: { type: "string", pattern: `^${SLO_QUERY_PREFIX}[A-Za-z0-9][A-Za-z0-9._-]{0,119}$`, maxLength: 124 },
    service: { type: "string", pattern: "^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$", maxLength: 120 },
    alert: { type: "string", enum: ["fast", "slow"] },
    state: { type: "string", enum: [...CROSSING_STATES] },
    value: RATE,
    threshold: RATE,
    clearBelow: RATE,
    window: WINDOW,
    windowBurn: RATE,
    shortWindow: WINDOW,
    shortBurn: RATE,
    objective: { type: "number", minimum: 0, maximum: 1 },
    spent: { type: ["number", "null"] },
  },
};

/** The rule of a program that makes events from crossings. */
export interface ThresholdRule {
  /** False stops the program: a pass reads nothing and writes nothing. */
  readonly enabled: boolean;
  readonly procedure: typeof THRESHOLD_PROCEDURE;
  /** The share of the threshold under it that stops an alert, from 0 to less than 1. */
  readonly hysteresis: number;
  /** The workspace of the events of a service that `workspaces` does not name. */
  readonly workspace: string;
  /** The workspace of the events of each service, by the name of the service. */
  readonly workspaces: Readonly<Record<string, string>>;
}

/** The result of the check of a rule. A document with a problem gives no rule. */
export interface ThresholdRuleCheck {
  readonly value: ThresholdRule | null;
  readonly problems: readonly string[];
}

/** One crossing, in the form of `ThresholdCrossing` of `@mark1russell7/otel-sink`. */
export interface AlertCrossing {
  readonly query: { readonly slo: string; readonly service: string; readonly alert: string };
  readonly direction: "up" | "down";
  readonly timeMs: number;
  readonly value: number;
  readonly threshold: number;
  readonly clearBelow: number;
  readonly long: { readonly name: string; readonly burn: number };
  readonly short: { readonly name: string; readonly burn: number };
  readonly sample: { readonly objective: number; readonly spent: number | null };
}

/** One line of a log of crossings: plain values only. */
export interface CrossingLine {
  /** The time of the pass, RFC 3339 in UTC with milliseconds. */
  readonly at: string;
  /** `slo-<id of the SLO>`. */
  readonly query: string;
  readonly service: string;
  /** The burn alert of the SLO: `fast` or `slow`. */
  readonly alert: string;
  readonly state: CrossingState;
  /** The smaller burn rate of the two windows: the value that the alert compares. */
  readonly value: number;
  readonly threshold: number;
  /** The value under it that stops the alert. */
  readonly clearBelow: number;
  /** The name of the long window, for example `1h`. */
  readonly window: string;
  readonly windowBurn: number;
  readonly shortWindow: string;
  readonly shortBurn: number;
  /** The target share of the SLO. */
  readonly objective: number;
  /** The share of the budget that is spent, or null with no read. */
  readonly spent: number | null;
  readonly workspace: string;
  /** The W3C trace context of the pass, or null with no trace. */
  readonly traceparent: string | null;
}

/** The state of the alerts after the lines of a log. */
export interface AlertState {
  /** True for an alert that is on. The key is `<SLO id>/<alert>`, as `crossingKey` of `@mark1russell7/otel-sink` makes it. */
  readonly state: Readonly<Record<string, boolean>>;
  /** The number of lines that are not crossings. */
  readonly bad: number;
}

const RULE_FIELDS = ["$comment", "enabled", "procedure", "hysteresis", "workspace", "workspaces"];
const WORKSPACE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const isWorkspace = (value: unknown): value is string => typeof value === "string" && WORKSPACE.test(value);

/** This function examines the document of a rule, and gives each problem. */
export function parseThresholdRule(document: unknown): ThresholdRuleCheck {
  if (!isRecord(document) || Array.isArray(document)) return { value: null, problems: ["the rule is not a record"] };
  const problems = Object.keys(document)
    .filter((name) => !RULE_FIELDS.includes(name))
    .map((name) => `the field ${name} is unknown`);
  const { enabled, procedure, hysteresis, workspace, workspaces } = document;
  if (typeof enabled !== "boolean") problems.push("enabled is not true or false");
  if (procedure !== THRESHOLD_PROCEDURE) problems.push(`procedure is not ${THRESHOLD_PROCEDURE}`);
  if (typeof hysteresis !== "number" || !(hysteresis >= 0 && hysteresis < 1)) problems.push("hysteresis is not a number from 0 to less than 1");
  if (!isWorkspace(workspace)) problems.push("workspace is not the id of a workspace");
  if (!isRecord(workspaces) || Array.isArray(workspaces) || !Object.values(workspaces).every(isWorkspace)) problems.push("workspaces does not give the id of a workspace for each service");
  return problems.length > 0 ? { value: null, problems } : { value: { enabled, procedure, hysteresis, workspace, workspaces } as ThresholdRule, problems };
}

/** This function gives the line of one crossing. `traceparent` is the trace context of the pass. */
export function crossingLine(crossing: AlertCrossing, rule: Pick<ThresholdRule, "workspace" | "workspaces">, traceparent: string | null): CrossingLine {
  const { query, long, short, sample } = crossing;
  return {
    at: new Date(crossing.timeMs).toISOString(),
    query: `${SLO_QUERY_PREFIX}${query.slo}`,
    service: query.service,
    alert: query.alert,
    state: crossing.direction === "up" ? "firing" : "resolved",
    value: crossing.value,
    threshold: crossing.threshold,
    clearBelow: crossing.clearBelow,
    window: long.name,
    windowBurn: long.burn,
    shortWindow: short.name,
    shortBurn: short.burn,
    objective: sample.objective,
    spent: sample.spent,
    workspace: Object.hasOwn(rule.workspaces, query.service) ? rule.workspaces[query.service]! : rule.workspace,
    traceparent,
  };
}

const TEXT_FIELDS = ["at", "query", "service", "alert", "window", "shortWindow", "workspace"];
const NUMBER_FIELDS = ["value", "threshold", "clearBelow", "windowBurn", "shortBurn", "objective"];

/** This function reads one line of a log of crossings. It gives null for a value that is not a crossing. */
export function crossingLineOf(value: unknown): CrossingLine | null {
  if (!isRecord(value)) return null;
  const good =
    TEXT_FIELDS.every((field) => typeof value[field] === "string" && value[field] !== "") &&
    NUMBER_FIELDS.every((field) => Number.isFinite(value[field])) &&
    (value["spent"] === null || Number.isFinite(value["spent"])) &&
    (CROSSING_STATES as readonly unknown[]).includes(value["state"]) &&
    String(value["query"]).startsWith(SLO_QUERY_PREFIX);
  return good ? (value as unknown as CrossingLine) : null;
}

/** This function parses one line of a log. It gives undefined for a text that is not JSON, for example a line that a stop cut. */
function parsed(row: string): unknown {
  try {
    return JSON.parse(row);
  } catch {
    return undefined;
  }
}

/** This function folds the text of a log of crossings to the state of each alert after its last line. */
export function alertState(text: string): AlertState {
  const state = new Map<string, boolean>();
  let bad = 0;
  for (const row of text.split("\n")) {
    if (row.trim() === "") continue;
    const line = crossingLineOf(parsed(row));
    if (line === null) bad += 1;
    else state.set(`${line.query.slice(SLO_QUERY_PREFIX.length)}/${line.alert}`, line.state === "firing");
  }
  return { state: Object.fromEntries(state), bad };
}

const TIME = new RegExp(ENVELOPE_PATTERNS.time, "u");
const TRACEPARENT = new RegExp(ENVELOPE_PATTERNS.traceparent, "u");

/**
 * This function gives the fact of the event of one line, or null for a value that is not a crossing with a time. The trace context goes
 * to the envelope, not to the data. A context with a wrong form gives a fact with no trace.
 */
export function thresholdCrossedFact(value: unknown, options: { readonly source: string }): EventFact | null {
  const line = crossingLineOf(value);
  if (line === null || !TIME.test(line.at)) return null;
  const { query, service, alert, state, value: burn, threshold, clearBelow, window, windowBurn, shortWindow, shortBurn, objective, spent } = line;
  const fact: EventFact = {
    source: options.source,
    schemaversion: THRESHOLD_CROSSED_VERSION,
    time: line.at,
    workspace: line.workspace,
    subject: `telemetry/${query}/${alert}`,
    data: { query, service, alert, state, value: burn, threshold, clearBelow, window, windowBurn, shortWindow, shortBurn, objective, spent },
  };
  return typeof line.traceparent === "string" && TRACEPARENT.test(line.traceparent) ? { ...fact, traceparent: line.traceparent } : fact;
}

/** The options of `thresholdCrossedEntry`. */
export interface ThresholdCrossedEntryOptions {
  /** The producers that append the type. */
  readonly producers: readonly Producer[];
  /** The owner of the type. The default is `observability`. */
  readonly owner?: string | undefined;
  /** The scope rule. The default is the rule `workspace`. */
  readonly scope?: ScopeRule | undefined;
  /** The retention. The default is `keep`: the events are few. */
  readonly retention?: Retention | undefined;
  /** The day of version 1 of the schema, for example `2026-12-25`. */
  readonly started: string;
}

/** This function gives the catalog entry of `telemetry.threshold.crossed` for the producers of a host. */
export function thresholdCrossedEntry(options: ThresholdCrossedEntryOptions): EventTypeEntry {
  return {
    type: THRESHOLD_CROSSED,
    title: "A saved query of the telemetry crossed its threshold",
    description: "A burn alert of an SLO started or stopped. The event holds the query, the windows with their burn rates, the value, the threshold and the budget.",
    owner: options.owner ?? "observability",
    key: THRESHOLD_CROSSED_KEY,
    versions: [{ version: THRESHOLD_CROSSED_VERSION, schema: THRESHOLD_CROSSED_SCHEMA, started: options.started }],
    scope: options.scope ?? { rule: "workspace" },
    retention: options.retention ?? "keep",
    values: [],
    starts: true,
    producers: options.producers,
  };
}
