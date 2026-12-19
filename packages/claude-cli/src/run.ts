/**
 * One run of the Claude Code CLI that the host waits for: the events while it runs, then its record.
 *
 * The run starts the CLI through `streamCommand` of `@procedures/shell`, with an argument list and no
 * shell. The prompt goes to stdin. A time limit and an abort signal stop the process tree. The
 * command is a span with the process attributes of the OpenTelemetry semantic conventions.
 * A turn that must outlive its host uses `startTurn` in its place.
 */

import { streamCommand, type CommandStreamItem, type StreamCommandOptions } from "@procedures/shell/command";
import { buildClaudeCommand, type ClaudeArgsOptions } from "./argv.js";
import { normalizeLine, type ClaudeEvent } from "./events.js";
import { CLAUDE_ENV, findClaude, isBatchFile } from "./executable.js";
import { createRunRecorder, type ClaudeRunRecord } from "./record.js";
import { CLAUDE_MAX_LINE_LENGTH } from "./stream.js";

/** One item of a run: an event while the run goes on, then the record (the last item). */
export type ClaudeRunItem = { readonly type: "event"; readonly event: ClaudeEvent } | { readonly type: "record"; readonly record: ClaudeRunRecord };

/** The function that runs a program and gives its lines. The default is `streamCommand` of `@procedures/shell`. */
export type CommandStreamer = (command: string, options: StreamCommandOptions) => AsyncIterable<CommandStreamItem>;

/** The options of `runClaude`: the flags of the CLI, and the process. */
export interface RunClaudeOptions extends ClaudeArgsOptions {
  /** The prompt. The process reads it on stdin. */
  readonly prompt: string;
  /** The working folder of the run (default: the current folder). */
  readonly cwd?: string | undefined;
  /** The `claude` program (default: `CLAUDE_BIN` of the host, then a search). */
  readonly executable?: string | undefined;
  /** The arguments before the flags, for example the path of `cli.js` when `executable` is `node`. */
  readonly executableArgs?: readonly string[] | undefined;
  /** After this many milliseconds, the process tree stops. */
  readonly timeoutMs?: number | undefined;
  /** When the signal aborts, the process tree stops. */
  readonly signal?: AbortSignal | undefined;
  /** The longest line of stdout (default: 64 MiB). */
  readonly maxLineLength?: number | undefined;
  /** The function that runs the program (default: `streamCommand`). The tests give their own. */
  readonly streamer?: CommandStreamer | undefined;
}

/**
 * This function gives the program and the argument list of a run. It refuses a run that does not
 * write `stream-json` in print mode, because the parser reads only that format.
 */
export function claudeRunCommand(options: Omit<RunClaudeOptions, "prompt" | "streamer" | "signal">): { command: string; args: string[]; env: Record<string, string> } {
  if (options.print === false) throw new Error("claude.run needs print mode");
  if (options.outputFormat !== undefined && options.outputFormat !== "stream-json") throw new Error("claude.run reads only the output format stream-json");
  if (options.verbose === false) throw new Error("claude.run needs --verbose, because the CLI writes stream-json in print mode only with it");
  const command = findClaude({ executable: options.executable });
  if (command === undefined) throw new Error(`The claude program was not found. Install Claude Code, or set ${CLAUDE_ENV} to the program.`);
  if (process.platform === "win32" && isBatchFile(command)) {
    throw new Error(`${command} is a batch file, which does not start without a shell. Give the native claude.exe, or node and the path of cli.js.`);
  }
  const built = buildClaudeCommand(options);
  return { command, args: [...(options.executableArgs ?? []), ...built.args], env: built.env };
}

/**
 * This function runs the CLI and gives each event while it runs, then the record. A line of
 * stderr is a `log` event. When the reader stops early, the process tree stops.
 */
export async function* runClaude(options: RunClaudeOptions): AsyncGenerator<ClaudeRunItem, void, undefined> {
  if (options.prompt.trim().length === 0) throw new Error("claude.run needs a prompt that is not empty");
  const { command, args, env } = claudeRunCommand(options);
  const streamer = options.streamer ?? streamCommand;
  const recorder = createRunRecorder();
  const lines = streamer(command, {
    args,
    env,
    cwd: options.cwd,
    input: options.prompt,
    timeout: options.timeoutMs,
    signal: options.signal,
    maxLineLength: options.maxLineLength ?? CLAUDE_MAX_LINE_LENGTH,
  });
  for await (const item of lines) {
    if (item.type === "exit") {
      yield {
        type: "record",
        record: recorder.finish({ exitCode: item.exitCode, signal: item.signal, timedOut: item.timedOut, aborted: item.aborted, durationMs: item.duration }),
      };
      return;
    }
    const events: ClaudeEvent[] = item.type === "stdout" ? normalizeLine(item.line) : item.line.trim().length > 0 ? [{ type: "log", text: item.line.trim() }] : [];
    for (const event of events) {
      recorder.add(event);
      yield { type: "event", event };
    }
  }
  // A streamer that ends with no exit item: the process end is not known
  yield { type: "record", record: recorder.finish({ exitCode: 1 }) };
}

/** The result of `runClaudeToEnd`: the record and each event. */
export interface ClaudeRunResult {
  readonly record: ClaudeRunRecord;
  readonly events: readonly ClaudeEvent[];
}

/** This function runs the CLI to its end, and gives the record and the events. */
export async function runClaudeToEnd(options: RunClaudeOptions): Promise<ClaudeRunResult> {
  const events: ClaudeEvent[] = [];
  for await (const item of runClaude(options)) {
    if (item.type === "record") return { record: item.record, events };
    events.push(item.event);
  }
  throw new Error("claude.run ended with no record");
}
