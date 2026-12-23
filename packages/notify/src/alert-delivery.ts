/**
 * The delivery of the alert notices of an OpenTelemetry sink. The command `otel-sink` reads the variable
 * `SINK_ALERT_DELIVERY`, and calls the default export of the module that it names. With the value
 * `@procedures/notify/alert-delivery`, each notice goes to its contact point through the procedures of this package.
 *
 * `alertCallsOf` is pure: it maps a notice and a contact point to procedure calls. `deliverAlert` makes the calls
 * in process. Thus the checks of the inputs, the rules for the names of the variables and the spans are those of
 * the procedures. A contact point holds only the names of variables, not a secret.
 *
 * The types here describe the fields that the delivery reads. Thus the package does not depend on the sink.
 */

import { createHash } from "node:crypto";
import { Client, LocalTransport, createRegistry, pathToMethod } from "@procedures/client";
import { errorMessage } from "@mark1russell7/text";
import { truncate } from "@mark1russell7/text/length";
import { notifyModule } from "./module.js";
import { PUSHOVER_LIMITS, type PushoverPriority } from "./pushover.js";

/** The severity of a notice, from CAP 1.2 in lower case. */
export type AlertNoticeSeverity = "extreme" | "severe" | "moderate" | "minor" | "unknown";

/** A notice of an alert instance: the fields that the delivery reads. */
export interface AlertNotice {
  /** The time of the notice, in milliseconds since the epoch. */
  readonly atMs: number;
  /** The id of the rule. */
  readonly rule: string;
  /** The id of the instance of the rule. */
  readonly instance: string;
  readonly labels: { readonly [name: string]: string };
  readonly cap: {
    /** `alert` for a new firing instance, `update` for a repeat, `cancel` for its end. */
    readonly msgType: "alert" | "update" | "cancel";
    readonly severity: AlertNoticeSeverity;
    readonly headline: string;
  };
}

/** The target of a notice: a kind of service, and its settings as text. */
export interface AlertContactPoint {
  readonly name: string;
  /** `ntfy`, `pushover` or `email`. */
  readonly kind: string;
  readonly settings?: { readonly [key: string]: string } | undefined;
}

/** What the sink gives with a notice. */
export interface AlertDeliveryContext {
  readonly contactPoint: AlertContactPoint;
  /** This signal stops the calls, for example at the time limit of the sink. */
  readonly signal?: AbortSignal | undefined;
}

/** One procedure call of a delivery. */
export interface AlertCall {
  readonly path: readonly string[];
  readonly input: { readonly [field: string]: unknown };
}

/** The settings that each kind of contact point accepts. The value `true` marks a setting that the kind must have. */
const SETTINGS: ReadonlyMap<string, Readonly<Record<string, boolean>>> = new Map([
  ["ntfy", { topic: true, server: false, tokenEnv: false }],
  ["pushover", { userEnv: false, tokenEnv: false, sound: false, devices: false }],
  ["email", { host: true, user: true, from: true, to: true, passwordEnv: false }],
]);

/** The time between two repeats of an emergency message, and the time after which the repeats stop. */
const EMERGENCY = { retryMs: 60_000, expireMs: 3_600_000 } as const;

/** The priority of a firing notice in each push service. */
const PRIORITIES: Readonly<Record<AlertNoticeSeverity, { readonly ntfy: string; readonly pushover: PushoverPriority }>> = {
  extreme: { ntfy: "max", pushover: 2 },
  severe: { ntfy: "high", pushover: 1 },
  moderate: { ntfy: "default", pushover: 0 },
  minor: { ntfy: "low", pushover: -1 },
  unknown: { ntfy: "default", pushover: 0 },
};

const CODE_POINTS = { unit: "code-point" } as const;

/** The settings of a contact point, after a check of their names. An unknown or a missing setting throws an error. */
function settingsOf(point: AlertContactPoint): Readonly<Record<string, string>> {
  const known = SETTINGS.get(point.kind);
  if (known === undefined) {
    throw new Error(`The contact point "${point.name}" has the kind "${point.kind}". The kinds are ${[...SETTINGS.keys()].join(", ")}.`);
  }
  const settings = point.settings ?? {};
  const unknown = Object.keys(settings).filter((key) => !Object.hasOwn(known, key));
  if (unknown.length > 0) throw new Error(`The contact point "${point.name}" has the unknown settings ${unknown.join(", ")}.`);
  const missing = Object.keys(known).filter((key) => known[key] === true && !settings[key]?.trim());
  if (missing.length > 0) throw new Error(`The contact point "${point.name}" needs the settings ${missing.join(", ")}.`);
  return settings;
}

const listOf = (text: string): string[] => text.split(",").flatMap((part) => (part.trim() === "" ? [] : [part.trim()]));

/** The text of a notice: one line for each label, then the rule and the time. */
function noticeText(notice: AlertNotice): string {
  const labels = Object.entries(notice.labels).map(([name, value]) => `${name}: ${value}`);
  return [...labels, `rule: ${notice.rule}`, `time: ${new Date(notice.atMs).toISOString()}`].join("\n");
}

/**
 * This function gives the tag of the emergency messages of an instance. A cancel by this tag stops only the repeats
 * of that instance. The tag is a hash, because Pushover accepts no comma in a tag and an instance id can have one.
 */
export function alertTagOf(notice: Pick<AlertNotice, "rule" | "instance">): string {
  return `alert-${createHash("sha256").update(JSON.stringify([notice.rule, notice.instance])).digest("hex").slice(0, 32)}`;
}

function pushoverCalls(notice: AlertNotice, settings: Readonly<Record<string, string>>): AlertCall[] {
  const { userEnv, tokenEnv, sound, devices } = settings;
  const ended = notice.cap.msgType === "cancel";
  const priority = ended ? 0 : PRIORITIES[notice.cap.severity].pushover;
  const token = tokenEnv === undefined ? {} : { tokenEnv };
  const tag = alertTagOf(notice);
  const send: AlertCall = {
    path: ["notify", "pushover", "send"],
    input: {
      title: truncate(notice.cap.headline, PUSHOVER_LIMITS.title, CODE_POINTS),
      message: truncate(noticeText(notice), PUSHOVER_LIMITS.message, CODE_POINTS),
      priority,
      ...(priority === 2 ? { ...EMERGENCY, tags: [tag] } : {}),
      ...(userEnv === undefined ? {} : { userEnv }),
      ...(sound === undefined ? {} : { sound }),
      ...(devices === undefined ? {} : { devices: listOf(devices) }),
      ...token,
    },
  };
  // An instance that ended must not repeat its emergency message, so the cancel goes first.
  const repeats = ended && PRIORITIES[notice.cap.severity].pushover === 2;
  return repeats ? [{ path: ["notify", "pushover", "cancel"], input: { tag, ...token } }, send] : [send];
}

/**
 * This function gives the procedure calls that deliver a notice to a contact point, in their order. It is pure.
 *
 * - `ntfy`: one `notify.send`. The settings are `topic`, `server` and `tokenEnv`.
 * - `pushover`: one `notify.pushover.send`. An `extreme` notice is an emergency message, and it repeats each minute
 *   for an hour. The end of its instance first stops the repeats. The settings are `userEnv`, `tokenEnv`, `sound`
 *   and `devices` (names with commas between them).
 * - `email`: one `notify.email.send`. The settings are `host`, `user`, `from`, `to` (addresses with commas between
 *   them) and `passwordEnv`.
 *
 * Another kind, an unknown setting and a missing setting throw an error, so a wrong config does not lose a notice
 * without a record.
 */
export function alertCallsOf(notice: AlertNotice, contactPoint: AlertContactPoint): AlertCall[] {
  const settings = settingsOf(contactPoint);
  if (contactPoint.kind === "pushover") return pushoverCalls(notice, settings);
  if (contactPoint.kind === "email") {
    const { host, user, from = "", to = "", passwordEnv } = settings;
    const input = {
      host,
      user,
      from: { address: from.trim() },
      to: listOf(to).map((address) => ({ address })),
      subject: truncate(notice.cap.headline, 300),
      text: noticeText(notice),
      ...(passwordEnv === undefined ? {} : { passwordEnv }),
    };
    return [{ path: ["notify", "email", "send"], input }];
  }
  const { topic, server, tokenEnv } = settings;
  const ended = notice.cap.msgType === "cancel";
  const input = {
    topic,
    title: truncate(notice.cap.headline, 250),
    message: truncate(noticeText(notice), 4096),
    priority: ended ? "default" : PRIORITIES[notice.cap.severity].ntfy,
    tags: [ended ? "white_check_mark" : "warning"],
    ...(server === undefined ? {} : { server }),
    ...(tokenEnv === undefined ? {} : { tokenEnv }),
  };
  return [{ path: ["notify", "send"], input }];
}

let local: Client | undefined;

/** The Pushover and the email procedures give a failure as a value. This function gives its reason, or undefined for a success. */
function failureOf(output: unknown): string | undefined {
  const { ok, kind, errors, error } = output as { ok?: unknown; kind?: unknown; errors?: unknown; error?: unknown };
  if (ok !== false) return undefined;
  const reasons = Array.isArray(errors) ? errors.join(" ") : error;
  return [kind, reasons].filter((part) => typeof part === "string" && part !== "").join(": ") || "no reason";
}

/**
 * This function delivers a notice to its contact point. It makes the calls of `alertCallsOf` one after the other,
 * and each call runs also when an earlier one failed. Then it throws an error that names each failure. Thus the sink
 * records a failed delivery.
 */
export async function deliverAlert(notice: AlertNotice, { contactPoint, signal }: AlertDeliveryContext): Promise<void> {
  local ??= new Client({ transport: new LocalTransport({ registry: createRegistry(notifyModule) }) });
  const failures: string[] = [];
  const causes: unknown[] = [];
  for (const { path, input } of alertCallsOf(notice, contactPoint)) {
    signal?.throwIfAborted();
    try {
      const failure = failureOf(await local.call<unknown, unknown>(pathToMethod([...path]), input, signal === undefined ? {} : { signal }));
      if (failure !== undefined) failures.push(`${path.join(".")}: ${failure}`);
    } catch (thrown) {
      failures.push(`${path.join(".")}: ${errorMessage(thrown)}`);
      causes.push(thrown);
    }
  }
  if (failures.length > 0) throw new Error(`The delivery to the contact point "${contactPoint.name}" failed. ${failures.join(" ")}`, { cause: causes[0] });
}

export default deliverAlert;
