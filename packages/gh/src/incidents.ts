/**
 * The incidents of GitHub, from its status page. A fact that does not come in an incident is not a no.
 *
 * - `incidentsRequest` and `extractIncidents` are the request and the answer. `readIncidents` is the read, with the send as a parameter.
 * - A failed read gives `undefined`, which is not an empty list. It counts in a metric, and it writes a WARN record.
 * - `incidentAt` tells if a time is in the window of an incident. GitHub opens an incident some minutes after its start, and it
 *   starts the held runs some minutes after the end. So the window is longer than the incident.
 *
 * The status page needs no token. This module gives the send no token.
 */

import { fieldOf, isRecord, textOf } from "@mark1russell7/optional/read";
import { logs, metrics, SeverityNumber } from "@opentelemetry/api";

/** The scope name of the metric and the records of `readIncidents`. */
export const INCIDENTS_SCOPE = "@procedures/gh";
/** The name of the metric of `readIncidents`: the count of the reads by their outcome. */
export const INCIDENTS_METRIC = "gh.incidents.reads";
/** The page of an incident that has no link of its own. */
const STATUS_PAGE = "https://www.githubstatus.com/";
/** The time limit of the default send, in milliseconds. */
const SEND_LIMIT_MS = 8_000;

/** One incident of GitHub. Each time is an instant in milliseconds from the epoch. */
export interface Incident {
  readonly name: string;
  readonly start: number;
  /** This time is the end. For an open incident it is the time of the read. */
  readonly end: number;
  /** This text is the page of the incident. */
  readonly url: string;
  readonly open: boolean;
}

/** The incidents that count, and their window. */
export interface IncidentRule {
  /** An incident counts when its name or one of its parts has one of these words. The case has no effect. */
  readonly services: readonly string[];
  /** This time is the start of the window before the start of the incident, in milliseconds. */
  readonly beforeMs: number;
  /** This time is the end of the window after the end of the incident, in milliseconds. */
  readonly afterMs: number;
}

/** The incidents of the runs of a workflow: GitHub Actions and Pages, from 30 minutes before the start to 15 minutes after the end. */
export const INCIDENT_RULE: IncidentRule = { services: ["Actions", "Pages"], beforeMs: 30 * 60_000, afterMs: 15 * 60_000 };

/** The incidents that can hold a late fact: also of the pull requests, the webhooks and the API. */
export const LATE_FACT_INCIDENT_RULE: IncidentRule = { ...INCIDENT_RULE, services: [...INCIDENT_RULE.services, "Pull Requests", "Webhooks", "API Requests"] };

/** The request of the recent incidents. */
export interface IncidentsRequest {
  readonly method: "GET";
  readonly url: string;
}

/** This function sends one request, and gives the status and the parsed JSON body. */
export type IncidentsSend = (request: IncidentsRequest, signal?: AbortSignal) => Promise<{ readonly status: number; readonly body: unknown }>;

/** The options of a read of the incidents. */
export interface IncidentsOptions {
  /** The default is `INCIDENT_RULE`. */
  readonly rule?: IncidentRule | undefined;
  /** This function gives the instant of now. The default is `Date.now`. */
  readonly now?: (() => number) | undefined;
  readonly signal?: AbortSignal | undefined;
}

/** This function gives the request of the recent incidents, open and resolved. */
export function incidentsRequest(): IncidentsRequest {
  return { method: "GET", url: `${STATUS_PAGE}api/v2/incidents.json` };
}

/** This function gives the words of a text in lower case, with one space around each word. */
const wordsOf = (text: string): string => ` ${text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(" ")} `;

/** This function gives the texts that name the services of an incident: its name and its parts. */
function subjectsOf(entry: unknown, name: string): string[] {
  const parts = fieldOf(entry, "components");
  return [name, ...(Array.isArray(parts) ? parts.map((part) => textOf(part, "name") ?? "") : [])].map(wordsOf);
}

/**
 * This function gives the incidents of the services of a rule, in the order of the page. It gives `undefined` for a body with no list.
 * An entry with no name or no start is not an incident.
 *
 * @param body - The answer to `incidentsRequest`
 * @param now - The instant of the read
 * @param rule - The services
 */
export function extractIncidents(body: unknown, now: number, rule: IncidentRule = INCIDENT_RULE): readonly Incident[] | undefined {
  const list = isRecord(body) ? body["incidents"] : undefined;
  if (!Array.isArray(list)) return undefined;
  const services = rule.services.map(wordsOf);
  return list.flatMap((entry: unknown): Incident[] => {
    const name = textOf(entry, "name") ?? "";
    const start = Date.parse(textOf(entry, "created_at") ?? "");
    if (name === "" || !Number.isFinite(start)) return [];
    const subjects = subjectsOf(entry, name);
    if (!services.some((service) => subjects.some((subject) => subject.includes(service)))) return [];
    const end = Date.parse(textOf(entry, "resolved_at") ?? "");
    const open = !Number.isFinite(end);
    const link = textOf(entry, "shortlink") ?? "";
    return [{ name, start, end: open ? now : end, url: link.startsWith("https://") ? link : STATUS_PAGE, open }];
  });
}

/** This function gives the first incident whose window holds the instant `at`. */
export function incidentAt(incidents: readonly Incident[], at: number, rule: IncidentRule = INCIDENT_RULE): Incident | undefined {
  return incidents.find(({ start, end }) => at >= start - rule.beforeMs && at <= end + rule.afterMs);
}

/** The incidents as a list, or as a read that a caller starts only when it needs them. */
export type IncidentSource = readonly Incident[] | (() => Promise<readonly Incident[] | undefined>);

/**
 * This function gives a lookup that reads the incidents at most one time, at its first use. A failed read gives no incident. A source
 * that throws is a failed read too, and it gives a record.
 */
export function incidentLookup(source: IncidentSource, rule: IncidentRule = INCIDENT_RULE): (at: number) => Promise<Incident | undefined> {
  let known: Promise<readonly Incident[] | undefined> | undefined;
  return async (at) => {
    known ??= typeof source !== "function" ? Promise.resolve(source) : (async () => source())().catch((error: unknown) => {
      record(error instanceof Error ? error.name : "unknown");
      return undefined;
    });
    return incidentAt((await known) ?? [], at, rule);
  };
}

/**
 * The default send: `httpRequest` of `@procedures/http`, with its host policy, a limit of the size and a time limit of 8 seconds. The first
 * send loads that package, so the other functions of this module cost no load of it.
 */
export const httpIncidentsSend: IncidentsSend = async ({ method, url }, signal) => {
  const { httpRequest } = await import("@procedures/http");
  const { status, body } = await httpRequest({ method, url, responseType: "json", timeoutMs: SEND_LIMIT_MS }, { signal });
  return { status, body };
};

/** This function counts one read of the incidents. A read with a fault also gives a record. */
function record(fault: string | undefined): void {
  const outcome = fault === undefined ? "read" : "failed";
  metrics.getMeter(INCIDENTS_SCOPE).createCounter(INCIDENTS_METRIC, { unit: "{read}", description: "The reads of the incidents of GitHub." }).add(1, { "gh.outcome": outcome });
  if (fault === undefined) return;
  logs.getLogger(INCIDENTS_SCOPE).emit({
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `the incidents of GitHub have no read: ${fault}`,
    attributes: { "gh.outcome": outcome, "error.type": fault },
  });
}

/**
 * This function reads the recent incidents. It gives `undefined` when it cannot read them. It throws only the reason of the signal.
 *
 * @param send - The send of the request. `httpIncidentsSend` is the default of the procedures
 * @param options - The services, the instant of now and the signal
 */
export async function readIncidents(send: IncidentsSend, options: IncidentsOptions = {}): Promise<readonly Incident[] | undefined> {
  const { rule = INCIDENT_RULE, now = Date.now, signal } = options;
  signal?.throwIfAborted();
  let incidents: readonly Incident[] | undefined;
  let fault: string | undefined;
  try {
    const { status, body } = await send(incidentsRequest(), signal);
    incidents = status === 200 ? extractIncidents(body, now(), rule) : undefined;
    if (incidents === undefined) fault = status === 200 ? "no-list" : String(status);
  } catch (error) {
    signal?.throwIfAborted();
    fault = error instanceof Error ? error.name : "unknown";
  }
  record(fault);
  return incidents;
}

/** This function reads the incidents, and gives the one whose window holds the instant of now. It gives `undefined` with no such incident. */
export async function openIncident(send: IncidentsSend, options: IncidentsOptions = {}): Promise<Incident | undefined> {
  const incidents = await readIncidents(send, options);
  return incidentAt(incidents ?? [], (options.now ?? Date.now)(), options.rule);
}
