/**
 * The record of one run of the CLI: the exit, the turns, the tokens by kind, the cost estimate and
 * the refusals. The recorder reads the normalised events one at a time, so a long run keeps only
 * the record in memory.
 */

import { preview, type ClaudeEvent, type ClaudeResultEvent } from "./events.js";

/** The tokens of a run, by kind. A kind that the result does not give is 0. */
export interface ClaudeTokens {
  /** The input tokens that no cache gave. */
  readonly input: number;
  readonly output: number;
  /** The input tokens that the prompt cache gave. */
  readonly cacheRead: number;
  /** The input tokens that the run wrote to the prompt cache. */
  readonly cacheCreation: number;
}

/** One tool call that the permission rules refused. */
export interface ClaudeRefusal {
  readonly toolName: string;
  readonly toolUseId?: string;
  /** The reason from the stream, for example the rule. It is absent when only the result names the refusal. */
  readonly reason?: string;
  /** The kind of the reason, for example `rule`. */
  readonly reasonType?: string;
  /** The input of the refused call. */
  readonly input?: unknown;
}

/** The end of the process of a run. */
export interface ClaudeRunEnd {
  /** The exit code. It is 1 when the process ended on a signal. */
  readonly exitCode: number;
  /** The signal that ended the process. */
  readonly signal?: string | undefined;
  /** True when the time limit stopped the process. */
  readonly timedOut?: boolean | undefined;
  /** True when the abort signal stopped the process. */
  readonly aborted?: boolean | undefined;
  /** The time of the process, in milliseconds. */
  readonly durationMs?: number | undefined;
}

/** The record of one run. */
export interface ClaudeRunRecord {
  readonly exitCode: number;
  readonly signal?: string;
  readonly timedOut: boolean;
  readonly aborted: boolean;
  /** True when the stream had a result line. */
  readonly finished: boolean;
  /** True when the run failed: no result, an error result, an exit code that is not 0, a time-out or an abort. */
  readonly isError: boolean;
  /** The subtype of the result, for example `success` or `error_max_turns`. */
  readonly subtype?: string;
  /** The session. Give it to `resume` for the next run. */
  readonly sessionId?: string;
  /** The model of the init line. */
  readonly model?: string;
  /** The number of agent turns. */
  readonly turns?: number;
  /** The time of the run, in milliseconds: the result, or else the process. */
  readonly durationMs?: number;
  /** The cost estimate of the CLI, in US dollars. A subscription login pays no such amount. */
  readonly costUsd?: number;
  readonly stopReason?: string;
  readonly tokens: ClaudeTokens;
  /** The number of tool calls of the assistant. */
  readonly toolCalls: number;
  readonly refusals: readonly ClaudeRefusal[];
  /** The final text of the assistant. */
  readonly text?: string;
  /** The errors of the result and of the stream. */
  readonly errors: readonly string[];
  /** The last lines that were not JSON, for example the errors of the CLI. Each line is at most 400 characters. */
  readonly logs: readonly string[];
}

/** The recorder of one run. */
export interface ClaudeRunRecorder {
  /** This method adds one event of the run. */
  add(event: ClaudeEvent): void;
  /** This method gives the record, at the end of the process. */
  finish(end: ClaudeRunEnd): ClaudeRunRecord;
}

/** The most log lines that a record keeps: the last ones. */
export const RUN_RECORD_LOG_LINES = 20;

function count(usage: Readonly<Record<string, unknown>> | undefined, key: string): number {
  const value = usage?.[key];
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

/** This function gives the tokens by kind of the `usage` of a result line. */
export function tokensOf(usage: Readonly<Record<string, unknown>> | undefined): ClaudeTokens {
  return {
    input: count(usage, "input_tokens"),
    output: count(usage, "output_tokens"),
    cacheRead: count(usage, "cache_read_input_tokens"),
    cacheCreation: count(usage, "cache_creation_input_tokens"),
  };
}

/** This function gives the fields whose value is not `undefined`, as the type `R` with its optional fields. */
function withoutUndefined<R extends object>(fields: { [K in keyof R]: R[K] | undefined }): R {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as R;
}

/**
 * This function makes a recorder. The refusals join the `permission_denied` lines, which give the
 * reason, with the list of the result, which gives the input. A refusal of only one side stays.
 */
export function createRunRecorder(): ClaudeRunRecorder {
  let result: ClaudeResultEvent | undefined;
  let sessionId: string | undefined;
  let model: string | undefined;
  let toolCalls = 0;
  const refusals: ClaudeRefusal[] = [];
  const refusalById = new Map<string, number>();
  const streamErrors: string[] = [];
  const logs: string[] = [];

  return {
    add(event) {
      switch (event.type) {
        case "meta":
          if (event.subtype === "init") {
            sessionId ??= event.sessionId;
            model ??= event.model;
          }
          if (event.subtype === "permission_denied") {
            if (event.toolUseId !== undefined) refusalById.set(event.toolUseId, refusals.length);
            refusals.push(withoutUndefined<ClaudeRefusal>({ toolName: event.toolName ?? "tool", toolUseId: event.toolUseId, reason: event.reason, reasonType: event.reasonType }));
          }
          break;
        case "tool-use":
          toolCalls += 1;
          break;
        case "result":
          result = event;
          break;
        case "error":
          streamErrors.push(event.message);
          break;
        case "log":
          logs.push(preview(event.text, 400));
          if (logs.length > RUN_RECORD_LOG_LINES) logs.shift();
          break;
        default:
          break;
      }
    },
    finish(end) {
      const all = [...refusals];
      for (const call of result?.refusals ?? []) {
        const at = call.toolUseId === undefined ? undefined : refusalById.get(call.toolUseId);
        if (at === undefined) all.push(withoutUndefined<ClaudeRefusal>({ toolName: call.toolName, toolUseId: call.toolUseId, input: call.input }));
        else all[at] = { ...all[at]!, input: call.input };
      }
      const timedOut = end.timedOut === true;
      const aborted = end.aborted === true;
      const finished = result !== undefined;
      return withoutUndefined<ClaudeRunRecord>({
        exitCode: end.exitCode,
        signal: end.signal,
        timedOut,
        aborted,
        finished,
        isError: !finished || result?.isError === true || end.exitCode !== 0 || timedOut || aborted,
        subtype: result?.subtype,
        sessionId: result?.sessionId ?? sessionId,
        model,
        turns: result?.turns,
        durationMs: result?.durationMs ?? end.durationMs,
        costUsd: result?.costUsd,
        stopReason: result?.stopReason,
        tokens: tokensOf(result?.usage),
        toolCalls,
        refusals: all,
        text: result?.text,
        errors: [...(result?.errors ?? []), ...streamErrors],
        logs: [...logs],
      });
    },
  };
}

/** This function gives the record of the events of a run and the end of its process. */
export function runRecord(events: Iterable<ClaudeEvent>, end: ClaudeRunEnd): ClaudeRunRecord {
  const recorder = createRunRecorder();
  for (const event of events) recorder.add(event);
  return recorder.finish(end);
}
