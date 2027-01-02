/**
 * `@procedures/shell/command`: the helpers that start programs (roadmap 2.2).
 *
 * Each wrapper package starts its program through these helpers:
 * - an argument list, never a shell string;
 * - `ctx.signal` and a timeout end the whole process tree, and the result tells which one did it;
 * - each output stream has a limit;
 * - a long-running process has a record in `processes`, and ends with the host.
 *
 * This entry point has no side effects: unlike the package root, it registers no procedures.
 */

export { answerCode, didNotStart, endWords, NO_END_CODE, outcomeOf, stopWords, type CommandOutcome, type ProgramResult } from "./outcome.js";
export { runCommand, type CommandOptions, type CommandResult } from "./run.js";
export { streamCommand, type StreamCommandOptions, type CommandExitItem, type CommandStreamItem } from "./stream.js";
export { createLineSplitter, DEFAULT_MAX_LINE_LENGTH, type LineSplitter, type LineSplitterOptions } from "./lines.js";
export {
  ProcessRegistry,
  processes,
  FOLLOW_BUFFER_BYTES,
  type ManagedProcessInfo,
  type ProcessRegistryOptions,
  type StartProcessOptions,
  type StopResult,
  type ProcessOutputChunk,
  type ProcessOutputListener,
  type ProcessFollowItem,
  type FollowOptions,
} from "./processes.js";
export { stripAnsi } from "./ansi.js";
export { COMMAND_LINE_REASONS, readCommandLine, type CommandLineRead, type CommandLineReason } from "./parse.js";
export { endCommand, END_GRACE_MS, killTree, type EndCommandOptions } from "./tree-kill.js";
export type { SpawnOptions } from "./spawn.js";
export { spawnProgram, spawnProgramSync, type ProgramSpanOption, type ProgramSpawnOptions, type ProgramSpawnSyncOptions } from "./spawn.js";
export { isProgram, pathFolders, whichProgram, type WhichOptions } from "./program.js";
export { DEFAULT_MAX_OUTPUT_BYTES } from "./output.js";
export { lastWords, type CommandSecrets } from "./failure-words.js";
export { timeLimitFault } from "./time-limit.js";
export { SHELL_TRACER_NAME, COMMAND_DURATION, COMMAND_SPAN_ATTRIBUTES, TRACE_ENV, startCommandSpan, type CommandEnd, type CommandSpan } from "./trace.js";
export {
  execProgram,
  execProgramSync,
  programError,
  EXEC_MAX_BUFFER,
  type ExecProgramOptions,
  type ExecProgramError,
  type ExecProgramSyncOptions,
  type ProgramError,
} from "./exec.js";
export { limitError, OutputLimitError, readWithin, withinLimit } from "./limit.js";
