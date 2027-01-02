/**
 * `@procedures/gh/run-change`: the change that a run of GitHub Actions examines. It is the pull request and the start of its diff to `HEAD`.
 *
 * - A run of the event `pull_request`: the event file has the pull request. The checkout is the merge commit, so the change is
 *   `HEAD^1` to `HEAD`.
 * - A dispatched run on the branch of a pull request: the event has no pull request. Two variables of the step give it.
 *   `CONVENTIONS_PULL_REQUEST` is the path of a JSON file with the number and the body. `CONVENTIONS_BASE` is the tip of the base branch.
 *   The checkout is the head of the branch, so the change starts at the merge base of that tip and `HEAD`.
 *   An option gives other names of the two variables.
 * - Each other run, for example a schedule, has no change to `HEAD`, and the answer is `null`. `noChangeReason` tells why.
 *
 * The reader fails closed. When a variable is there and the read fails, it throws. A gate is then red, and it does not pass a change
 * that it did not examine.
 *
 * The event file holds the body of the start of the run. `liveBodyOf` reads the body of now from the GitHub API, with a second try
 * after a fault of GitHub or of the link to it.
 *
 * Each decision (which change, and which body) is one log record and one count by its outcome, with the scope `@procedures/gh`.
 */

import { errorMessage } from "@mark1russell7/text";
import { readFileSync } from "node:fs";
import { isRecord } from "@mark1russell7/optional/read";
import { logs, metrics, SeverityNumber, trace, type Counter, type MeterProvider } from "@opentelemetry/api";
import { Client, ClientError, createRegistry, LocalTransport } from "@procedures/client";
import { createHttpModule, type HostPolicyOptions, type HttpRequestInput, type HttpRequestOutput } from "@procedures/http";
import { execProgramSync } from "@procedures/shell/command";
import { answerFault, commandFault, type ReadFault } from "./read-fault.js";
import { RETRY_DEFAULTS, retryRead } from "./retry.js";

/** The scope of the records and the counts of this entry. */
const SCOPE = "@procedures/gh";

/** The names of the telemetry of this entry. */
export const RUN_CHANGE_TELEMETRY = {
  /** The counter of the decisions, by `read` and `outcome`. */
  counter: "gh.run.change.decisions",
  /** The attribute of the part of the decision: `change` or `body`. */
  read: "gh.run.change.read",
  /** The attribute of the outcome: `merge`, `dispatched`, `none`, `live`, `event` or `read_failed`. */
  outcome: "gh.run.change.outcome",
  /** The attribute of the number of the pull request. It is on the log record only, because a metric with it has too many series. */
  pull: "gh.pull_request.number",
} as const;

/** The outcome of one decision. */
type Outcome = "merge" | "dispatched" | "none" | "live" | "event" | "read_failed";

let made: { readonly provider: MeterProvider; readonly counter: Counter } | undefined;

/** This function records one decision: a log record with the trace of the caller, a count, and an event of the active span. */
function record(read: "change" | "body", outcome: Outcome, reason: string, pull?: number): void {
  const provider = metrics.getMeterProvider();
  if (made?.provider !== provider) made = { provider, counter: provider.getMeter(SCOPE).createCounter(RUN_CHANGE_TELEMETRY.counter, { description: "The decisions of the change that a run examines, by the read and the outcome", unit: "{decision}" }) };
  const attributes = { [RUN_CHANGE_TELEMETRY.read]: read, [RUN_CHANGE_TELEMETRY.outcome]: outcome };
  made.counter.add(1, attributes);
  const all = { ...attributes, ...(pull === undefined ? {} : { [RUN_CHANGE_TELEMETRY.pull]: pull }) };
  const failed = outcome === "read_failed";
  trace.getActiveSpan()?.addEvent("gh.run.change", all);
  logs.getLogger(SCOPE).emit({ severityNumber: failed ? SeverityNumber.ERROR : SeverityNumber.INFO, severityText: failed ? "ERROR" : "INFO", body: `the ${read} of the run: ${outcome}: ${reason}`, attributes: all });
}

/** The pull request of a run: its number and its body. */
export interface RunPullRequest {
  readonly number: number;
  /** The body. A pull request with no body gives an empty text. */
  readonly body: string;
}

/** The change that a run examines. It ends at `HEAD`. */
export interface RunChange extends RunPullRequest {
  /** The commit where the diff to `HEAD` starts. */
  readonly from: string;
  /** True for a dispatched run, whose checkout is the head of the branch and not a merge commit. */
  readonly dispatched: boolean;
}

/** The variables of the environment of a step. */
export type StepEnv = Readonly<Record<string, string | undefined>>;

/** The names of the two variables that give the pull request to a dispatched run. */
export interface RunChangeVariables {
  /** The variable with the path of a JSON file that has the number and the body. */
  readonly pullRequest: string;
  /** The variable with the tip of the base branch. */
  readonly base: string;
}

/** The names of the variables when the caller gives no other names. */
export const RUN_CHANGE_VARIABLES: RunChangeVariables = { pullRequest: "CONVENTIONS_PULL_REQUEST", base: "CONVENTIONS_BASE" };

/** The reads of `changeOfRun`: the environment, a file and git. A test gives its own. */
export interface RunChangeReads {
  readonly env: StepEnv;
  /** The names of the two variables of a dispatched run. The default is `RUN_CHANGE_VARIABLES`. */
  readonly variables?: RunChangeVariables | undefined;
  readonly readFile: (path: string) => string;
  readonly git: (args: readonly string[]) => string;
}

/** This function gives the real reads of a run, with git in the folder `cwd` and the names of the two variables of a dispatched run. */
export function runChangeReads(cwd: string = process.cwd(), variables: RunChangeVariables = RUN_CHANGE_VARIABLES): RunChangeReads {
  return {
    env: process.env,
    variables,
    readFile: (path) => readFileSync(path, "utf8"),
    git: (args) => execProgramSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }),
  };
}

/** This function gives the number and the body of a pull request object of GitHub, or `null` when the value has no number. */
export function runPullOf(value: unknown): RunPullRequest | null {
  if (!isRecord(value) || typeof value["number"] !== "number") return null;
  return { number: value["number"], body: typeof value["body"] === "string" ? value["body"] : "" };
}

/** This function reads the pull request from the text of the event file of a run. Another event gives `null`. */
export function readEvent(text: string): RunPullRequest | null {
  const event: unknown = JSON.parse(text);
  return isRecord(event) ? runPullOf(event["pull_request"]) : null;
}

/** This function starts a read of the pull request of the run. Its error tells which read failed. */
function need<T>(what: string, read: () => T | null): T {
  let value: T | null;
  try {
    value = read();
  } catch (error) {
    throw new Error(`the pull request of the run cannot be read: ${what}: ${errorMessage(error)}`, { cause: error });
  }
  if (value === null) throw new Error(`the pull request of the run cannot be read: ${what}`);
  return value;
}

/**
 * The reason that a run has no change to `HEAD`:
 *
 * - `no-run`: the program does not run in GitHub Actions.
 * - `base-checkout`: the event `pull_request_target` has a pull request, and its checkout is the base branch.
 * - `merge-queue`: the event `merge_group` examines a group of pull requests, and not one.
 * - `other-event`: the event has no pull request.
 */
export type NoChangeReason = "no-run" | "base-checkout" | "merge-queue" | "other-event";

/** The events that are for a pull request and have no change that ends at `HEAD`. */
const NO_CHANGE_EVENTS: ReadonlyMap<string, NoChangeReason> = new Map([["pull_request_target", "base-checkout"], ["merge_group", "merge-queue"]]);

/** The text of each reason in the record of the decision. */
const NO_CHANGE_TEXT: Readonly<Record<NoChangeReason, string>> = {
  "no-run": "is no run",
  "base-checkout": "has the base branch as its checkout",
  "merge-queue": "examines a group of pull requests",
  "other-event": "has no pull request",
};

/** This function gives the reason that `changeOfRun` gives `null` for the environment of a step. */
export function noChangeReason(env: StepEnv): NoChangeReason {
  const event = env["GITHUB_EVENT_NAME"];
  return event === undefined ? "no-run" : (NO_CHANGE_EVENTS.get(event) ?? "other-event");
}

/** This function reads the change of a run from its environment. */
function readRunChange(reads: RunChangeReads): RunChange | null {
  const names = reads.variables ?? RUN_CHANGE_VARIABLES;
  const file = reads.env[names.pullRequest] ?? "";
  const base = reads.env[names.base] ?? "";
  if (file !== "" || base !== "") {
    const pull = need(`the file of ${names.pullRequest} has no pull request`, () => (file === "" ? null : runPullOf(JSON.parse(reads.readFile(file)))));
    const from = need(`git gives no merge base of ${names.base} and HEAD`, () => (base === "" ? null : reads.git(["merge-base", base, "HEAD"]).trim() || null));
    return { ...pull, from, dispatched: true };
  }
  if (reads.env["GITHUB_EVENT_NAME"] !== "pull_request") return null;
  const eventPath = reads.env["GITHUB_EVENT_PATH"] ?? "";
  const pull = need("the event file has no pull request", () => (eventPath === "" ? null : readEvent(reads.readFile(eventPath))));
  return { ...pull, from: "HEAD^1", dispatched: false };
}

/**
 * This function gives the change that a run examines, or `null` for a run with no change to `HEAD` (`noChangeReason`). It throws when a read fails.
 * A run on a computer, with no `GITHUB_EVENT_NAME`, decides nothing and has no record.
 */
export function changeOfRun(reads: RunChangeReads = runChangeReads()): RunChange | null {
  let change: RunChange | null;
  try {
    change = readRunChange(reads);
  } catch (error) {
    record("change", "read_failed", errorMessage(error));
    throw error;
  }
  const event = reads.env["GITHUB_EVENT_NAME"];
  if (change !== null) record("change", change.dispatched ? "dispatched" : "merge", change.dispatched ? "the change starts at the merge base of the branch" : "the change is the merge commit", change.number);
  else if (event !== undefined) record("change", "none", `the event ${event} ${NO_CHANGE_TEXT[noChangeReason(reads.env)]}`);
  return change;
}

/** The reads of `liveBodyOf`: the environment, and the GET of the GitHub API that gives the JSON of a path. A test gives its own. */
export interface LiveBodyReads {
  readonly env: StepEnv;
  readonly get: (path: string) => Promise<unknown>;
}

/** The body of a change, and its source: the live pull request, or the event of the start of the run. */
export interface BodyRead {
  readonly body: string;
  readonly source: "live" | "event";
  /** The reason that the body is the one of the event. It is empty for a live body. */
  readonly note: string;
}

/** The time limit of one read of the live body, in milliseconds. */
const LIVE_READ_MS = 30_000;

/** This function gives the token of the step: `GH_TOKEN`, else `GITHUB_TOKEN`. */
function tokenOf(env: StepEnv): string {
  return env["GH_TOKEN"] || env["GITHUB_TOKEN"] || "";
}

/** The procedure that sends the GET. */
const REQUEST = { service: "http", operation: "request" } as const;

/** The tries of the GET of the live body. A gate that is red for one answer 502 costs a new run. */
const LIVE_READ_TRIES = 3;

/** This error is an answer of GitHub that is not 2xx. */
class AnswerError extends Error {
  override readonly name = "AnswerError";
  readonly status: number;
  constructor(path: string, status: number) {
    super(`GitHub answered ${path} with HTTP ${status}`);
    this.status = status;
  }
}

/** The codes of a `ClientError` for a fault of the link: no connection, and no answer before the time limit. */
const LINK_CODES: ReadonlySet<string> = new Set(["CONNECTION", "TIMEOUT"]);

/** This function gives the fault of an error of the GET, or null for an error that is not of GitHub, for example a refused address. */
function faultOfGet(error: unknown): ReadFault | null {
  if (error instanceof AnswerError) return commandFault({ code: 1, stdout: "", stderr: error.message });
  if (!(error instanceof ClientError)) return null;
  const { code } = error;
  if (code === "BAD_JSON") return { ...answerFault(error), away: true };
  return LINK_CODES.has(code) ? { kind: code === "TIMEOUT" ? "timeout" : "no-link", text: errorMessage(error), away: true } : null;
}

/** The options of `githubGet`: more hosts, the resolver of host names, and the clock and the random part of the waits. */
export type GithubGetOptions = Pick<HostPolicyOptions, "allow" | "resolve" | "clock" | "random">;

/**
 * This function gives the GET of the GitHub API with the token of the step. An answer that is not 2xx throws. A 5xx status, no link
 * and a time limit start the GET again (`retryRead`), to 3 tries.
 * The request reaches the host of `GITHUB_API_URL` only, so a redirect does not take it to another host.
 *
 * The GET is a call of the procedure `http.request`, so it has a span. On some machines, the name of the API resolves to a loopback
 * address for a time. The GET does not connect to that address: `http.request` looks the name up again, and each lookup is an event
 * of the span. A name with no dot, for example `localhost`, and an IP address keep their address.
 */
export function githubGet(env: StepEnv = process.env, options: GithubGetOptions = {}): LiveBodyReads["get"] {
  const api = env["GITHUB_API_URL"] || "https://api.github.com";
  return async (path) => {
    const registry = createRegistry(createHttpModule({ ...options, allow: [new URL(api).host, ...(options.allow ?? [])], publicHosts: false, loopbackNames: false }));
    const input: HttpRequestInput = { url: `${api}/${path}`, headers: { accept: "application/vnd.github+json", authorization: `Bearer ${tokenOf(env)}` }, responseType: "json", timeoutMs: LIVE_READ_MS };
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const read = async (): Promise<unknown> => {
      const answer = await client.call<HttpRequestInput, HttpRequestOutput>(REQUEST, input);
      if (!answer.ok) throw new AnswerError(path, answer.status);
      return answer.body;
    };
    return retryRead(["api", path], read, { policy: { ...RETRY_DEFAULTS, tries: LIVE_READ_TRIES }, faultOf: faultOfGet, clock: options.clock, random: options.random });
  };
}

/** This function gives the live body when the step can read it, else the body of the event. */
async function readBody(change: RunPullRequest, reads: LiveBodyReads): Promise<BodyRead> {
  const repo = reads.env["GITHUB_REPOSITORY"] ?? "";
  if (tokenOf(reads.env) === "") return { body: change.body, source: "event", note: "the step has no GH_TOKEN, so the body is the one of the start of the run" };
  if (repo === "") return { body: change.body, source: "event", note: "GITHUB_REPOSITORY has no value, so the body is the one of the start of the run" };
  let pull: RunPullRequest | null;
  try {
    pull = runPullOf(await reads.get(`repos/${repo}/pulls/${change.number}`));
  } catch (error) {
    throw new Error(`the pull request of the run cannot be read: the live body: ${errorMessage(error)}`, { cause: error });
  }
  if (pull?.number !== change.number) throw new Error(`the pull request of the run cannot be read: the live body: GitHub gave no pull request #${change.number}`);
  return { body: pull.body, source: "live", note: "" };
}

/**
 * This function gives the live body of the pull request of a change. An edit after the start of a run, and a re-run, still have the old
 * text in the event file.
 *
 * With no token or no repository in the environment, the body of the event stays, and the note tells the reason. With a token, a read
 * that fails throws. A gate is then red, and it does not pass a body that it did not read.
 */
export async function liveBodyOf(change: RunPullRequest, reads: LiveBodyReads = { env: process.env, get: githubGet() }): Promise<BodyRead> {
  try {
    const read = await readBody(change, reads);
    record("body", read.source, read.note || "the live pull request gives the body", change.number);
    return read;
  } catch (error) {
    record("body", "read_failed", errorMessage(error), change.number);
    throw error;
  }
}
