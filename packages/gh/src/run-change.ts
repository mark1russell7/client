/**
 * `@procedures/gh/run-change`: the change that a run of GitHub Actions examines. It is the pull request and the start of its diff to `HEAD`.
 *
 * - A run of the event `pull_request`: the event file has the pull request. The checkout is the merge commit, so the change is
 *   `HEAD^1` to `HEAD`.
 * - A dispatched run on the branch of a pull request: the event has no pull request. Two variables of the step give it.
 *   `CONVENTIONS_PULL_REQUEST` is the path of a JSON file with the number and the body. `CONVENTIONS_BASE` is the tip of the base branch.
 *   The checkout is the head of the branch, so the change starts at the merge base of that tip and `HEAD`.
 * - Each other run, for example a schedule, has no pull request, and the answer is `null`.
 *
 * The reader fails closed. When a variable is there and the read fails, it throws. A gate is then red, and it does not pass a change
 * that it did not examine.
 *
 * The event file holds the body of the start of the run. `liveBodyOf` reads the body of now from the GitHub API.
 *
 * Each decision (which change, and which body) is one log record and one count by its outcome, with the scope `@procedures/gh`.
 */

import { errorMessage } from "@mark1russell7/text";
import { readFileSync } from "node:fs";
import { isRecord } from "@mark1russell7/optional/read";
import { logs, metrics, SeverityNumber, trace, type Counter, type MeterProvider } from "@opentelemetry/api";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { createHttpModule, type HostPolicyOptions, type HttpRequestInput, type HttpRequestOutput } from "@procedures/http";
import { execProgramSync } from "@procedures/shell/command";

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

/** The reads of `changeOfRun`: the environment, a file and git. A test gives its own. */
export interface RunChangeReads {
  readonly env: StepEnv;
  readonly readFile: (path: string) => string;
  readonly git: (args: readonly string[]) => string;
}

/** This function gives the real reads of a run, with git in the folder `cwd`. */
export function runChangeReads(cwd: string = process.cwd()): RunChangeReads {
  return {
    env: process.env,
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

/** This function reads the change of a run from its environment. */
function readRunChange(reads: RunChangeReads): RunChange | null {
  const file = reads.env["CONVENTIONS_PULL_REQUEST"] ?? "";
  const base = reads.env["CONVENTIONS_BASE"] ?? "";
  if (file !== "" || base !== "") {
    const pull = need("the file of CONVENTIONS_PULL_REQUEST has no pull request", () => (file === "" ? null : runPullOf(JSON.parse(reads.readFile(file)))));
    const from = need("git gives no merge base of CONVENTIONS_BASE and HEAD", () => (base === "" ? null : reads.git(["merge-base", base, "HEAD"]).trim() || null));
    return { ...pull, from, dispatched: true };
  }
  if (reads.env["GITHUB_EVENT_NAME"] !== "pull_request") return null;
  const eventPath = reads.env["GITHUB_EVENT_PATH"] ?? "";
  const pull = need("the event file has no pull request", () => (eventPath === "" ? null : readEvent(reads.readFile(eventPath))));
  return { ...pull, from: "HEAD^1", dispatched: false };
}

/**
 * This function gives the change that a run examines, or `null` for a run that is not for a pull request. It throws when a read fails.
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
  else if (event !== undefined) record("change", "none", `the event ${event} has no pull request`);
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

/** The options of `githubGet`: more hosts, the resolver of host names, and the clock and the random part of the waits. */
export type GithubGetOptions = Pick<HostPolicyOptions, "allow" | "resolve" | "clock" | "random">;

/**
 * This function gives the GET of the GitHub API with the token of the step. An answer that is not 2xx throws.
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
    const answer = await new Client({ transport: new LocalTransport({ registry }) }).call<HttpRequestInput, HttpRequestOutput>(REQUEST, input);
    if (!answer.ok) throw new Error(`GitHub answered ${path} with HTTP ${answer.status}`);
    return answer.body;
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
