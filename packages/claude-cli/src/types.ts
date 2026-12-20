/**
 * The input and the output of the procedures of this package.
 */

import * as z from "zod";
import { CLAUDE_EFFORTS, CLAUDE_PERMISSION_MODES, type ClaudeEffort, type ClaudePermissionMode } from "./argv.js";
import type { ClaudeRunRecord } from "./record.js";
import type { ClaudeRunItem } from "./run.js";
import type { TurnEvent } from "./turn.js";

/** The schema of one event. It keeps each field of the event. */
const ClaudeEventSchema = z.looseObject({
  type: z.string().describe("meta, text, text-delta, thinking, tool-use, tool-result, result, log or error"),
});

/** The schema of one event of a turn, with the byte offset after its line. */
export const TurnEventSchema: z.ZodType<TurnEvent> = z.object({
  offset: z.number().describe("The byte offset after the line of the event"),
  event: ClaudeEventSchema,
}) as unknown as z.ZodType<TurnEvent>;

const pidSchema = z.number().int().min(2).describe("The process id of the turn");
const offsetSchema = z.number().int().min(0).describe("The byte offset to start from (default: 0)");

// =============================================================================
// claude.start: start one turn as a detached process that writes to a file
// =============================================================================

export interface ClaudeStartInput {
  prompt: string;
  cwd?: string | undefined;
  args?: string[] | undefined;
  outputFile?: string | undefined;
  promptFile?: string | undefined;
  executable?: string | undefined;
  executableArgs?: string[] | undefined;
  env?: Record<string, string> | undefined;
}

export const ClaudeStartInputSchema: z.ZodType<ClaudeStartInput> = z.object({
  prompt: z.string().min(1).describe("The prompt of the turn"),
  cwd: z.string().min(1).optional().describe("The working folder of the turn"),
  args: z.array(z.string()).optional().describe('More arguments, for example ["--resume", "<session>"] or ["--model", "<name>"]'),
  outputFile: z.string().min(1).optional().describe("The file that gets the output (default: a file in a new temporary folder)"),
  promptFile: z.string().min(1).optional().describe("The file that holds the prompt (default: <outputFile>.prompt.txt)"),
  executable: z.string().min(1).optional().describe("The claude program (default: CLAUDE_BIN, then a search)"),
  executableArgs: z.array(z.string()).optional().describe("The arguments before the flags, for example the path of cli.js"),
  env: z.record(z.string(), z.string()).optional().describe("Environment variables to add to the environment of the host"),
});

export interface ClaudeStartOutput {
  pid: number;
  outputFile: string;
  promptFile: string;
  offset: number;
  command: string;
  args: readonly string[];
  startedAt: string;
}

export const ClaudeStartOutputSchema: z.ZodType<ClaudeStartOutput> = z.object({
  pid: z.number().describe("The process id of the turn"),
  outputFile: z.string().describe("The absolute path of the output file"),
  promptFile: z.string().describe("The absolute path of the prompt file"),
  offset: z.number().describe("The byte offset where the output of this turn starts"),
  command: z.string().describe("The program"),
  args: z.array(z.string()).describe("The arguments of the program"),
  startedAt: z.string().describe("The start time (ISO 8601)"),
});

// =============================================================================
// claude.read: read the new events of a turn from its output file
// =============================================================================

export interface ClaudeReadInput {
  outputFile: string;
  offset?: number | undefined;
  pid?: number | undefined;
}

export const ClaudeReadInputSchema: z.ZodType<ClaudeReadInput> = z.object({
  outputFile: z.string().min(1).describe("The output file of the turn"),
  offset: offsetSchema.optional(),
  pid: pidSchema.optional(),
});

export interface ClaudeReadOutput {
  events: TurnEvent[];
  offset: number;
  finished: boolean;
  running?: boolean | undefined;
  newBytes: number;
}

export const ClaudeReadOutputSchema: z.ZodType<ClaudeReadOutput> = z.object({
  events: z.array(TurnEventSchema).describe("The new events"),
  offset: z.number().describe("The byte offset for the next read"),
  finished: z.boolean().describe("True when the events include the result of the turn"),
  running: z.boolean().optional().describe("True when the process runs (only with pid)"),
  newBytes: z.number().describe("The number of new bytes in the file"),
});

// =============================================================================
// claude.follow: stream the events of a turn until the turn ends
// =============================================================================

export interface ClaudeFollowInput {
  outputFile: string;
  offset?: number | undefined;
  pid?: number | undefined;
  pollMs?: number | undefined;
}

export const ClaudeFollowInputSchema: z.ZodType<ClaudeFollowInput> = z.object({
  outputFile: z.string().min(1).describe("The output file of the turn"),
  offset: offsetSchema.optional(),
  pid: pidSchema.optional().describe("The process id of the turn. Without it, only the result stops the follow."),
  pollMs: z.number().int().min(10).max(60_000).optional().describe("The time between two reads, in milliseconds (default: 250)"),
});

export type ClaudeFollowOutput = TurnEvent;

export const ClaudeFollowOutputSchema: z.ZodType<ClaudeFollowOutput> = TurnEventSchema;

// =============================================================================
// claude.cancel: stop a turn and the processes that it started
// =============================================================================

export interface ClaudeCancelInput {
  pid: number;
}

export const ClaudeCancelInputSchema: z.ZodType<ClaudeCancelInput> = z.object({
  pid: pidSchema,
});

export interface ClaudeCancelOutput {
  stopped: boolean;
  reason?: string | undefined;
}

export const ClaudeCancelOutputSchema: z.ZodType<ClaudeCancelOutput> = z.object({
  stopped: z.boolean().describe("True when the stop reached the process"),
  reason: z.string().optional().describe("Why the stop did not occur"),
});

// =============================================================================
// claude.run and claude.stream: one run that the host waits for
// =============================================================================

export interface ClaudeRunInput {
  prompt: string;
  cwd?: string | undefined;
  sessionId?: string | undefined;
  resume?: string | undefined;
  forkSession?: boolean | undefined;
  model?: string | undefined;
  effort?: ClaudeEffort | undefined;
  name?: string | undefined;
  maxTurns?: number | undefined;
  maxBudgetUsd?: number | undefined;
  mcpConfig?: string[] | undefined;
  strictMcpConfig?: boolean | undefined;
  settings?: string | undefined;
  permissionMode?: ClaudePermissionMode | undefined;
  allowedTools?: string[] | undefined;
  disallowedTools?: string[] | undefined;
  addDirs?: string[] | undefined;
  appendSystemPrompt?: string | undefined;
  includePartialMessages?: boolean | undefined;
  includeHookEvents?: boolean | undefined;
  noSessionPersistence?: boolean | undefined;
  env?: Record<string, string> | undefined;
  executable?: string | undefined;
  executableArgs?: string[] | undefined;
  timeoutMs?: number | undefined;
}

export const ClaudeRunInputSchema: z.ZodType<ClaudeRunInput> = z.object({
  prompt: z.string().min(1).describe("The prompt of the run. The process reads it on stdin."),
  cwd: z.string().min(1).optional().describe("The working folder of the run"),
  sessionId: z.uuid().optional().describe("The id of a new session (--session-id)"),
  resume: z.string().min(1).optional().describe("The id or the name of a session to continue (--resume)"),
  forkSession: z.boolean().optional().describe("A resume gets a new session id (--fork-session)"),
  model: z.string().min(1).optional().describe("The model, an alias or a full name (--model)"),
  effort: z.enum(CLAUDE_EFFORTS).optional().describe("The effort level (--effort)"),
  name: z.string().min(1).optional().describe("The display name of the session (--name)"),
  maxTurns: z.number().int().min(1).optional().describe("The most agent turns (--max-turns)"),
  maxBudgetUsd: z.number().positive().optional().describe("The most US dollars that the run can spend (--max-budget-usd)"),
  mcpConfig: z.array(z.string().min(1)).optional().describe("The MCP configurations: JSON files or JSON texts (--mcp-config)"),
  strictMcpConfig: z.boolean().optional().describe("Only the MCP servers of mcpConfig (--strict-mcp-config)"),
  settings: z.string().min(1).optional().describe("A settings file or a JSON text (--settings)"),
  permissionMode: z.enum(CLAUDE_PERMISSION_MODES).optional().describe("The permission mode (--permission-mode)"),
  allowedTools: z.array(z.string().min(1)).optional().describe("The tools that need no permission (--allowedTools)"),
  disallowedTools: z.array(z.string().min(1)).optional().describe("The tools that the run cannot use (--disallowedTools)"),
  addDirs: z.array(z.string().min(1)).optional().describe("More folders that the agent can reach (--add-dir)"),
  appendSystemPrompt: z.string().min(1).optional().describe("A text after the default system prompt (--append-system-prompt)"),
  includePartialMessages: z.boolean().optional().describe("The stream gets the parts of each text block (--include-partial-messages)"),
  includeHookEvents: z.boolean().optional().describe("The stream gets the events of each hook (--include-hook-events)"),
  noSessionPersistence: z.boolean().optional().describe("The CLI does not save the session (--no-session-persistence)"),
  env: z.record(z.string(), z.string()).optional().describe("Environment variables to add to the environment of the host"),
  executable: z.string().min(1).optional().describe("The claude program (default: CLAUDE_BIN, then a search)"),
  executableArgs: z.array(z.string()).optional().describe("The arguments before the flags, for example the path of cli.js"),
  timeoutMs: z.number().int().min(1).optional().describe("After this many milliseconds, the process tree stops"),
});

const TokensSchema = z.object({
  input: z.number().describe("The input tokens that no cache gave"),
  output: z.number().describe("The output tokens"),
  cacheRead: z.number().describe("The input tokens that the prompt cache gave"),
  cacheCreation: z.number().describe("The input tokens that the run wrote to the prompt cache"),
});

const RefusalSchema = z.looseObject({
  toolName: z.string().describe("The refused tool"),
  toolUseId: z.string().optional().describe("The id of the refused call"),
  reason: z.string().optional().describe("The reason from the stream"),
  reasonType: z.string().optional().describe("The kind of the reason, for example rule"),
  input: z.unknown().optional().describe("The input of the refused call"),
});

export type ClaudeRunOutput = ClaudeRunRecord;

export const ClaudeRunOutputSchema: z.ZodType<ClaudeRunOutput> = z.looseObject({
  exitCode: z.number().describe("The exit code of the process"),
  signal: z.string().optional().describe("The signal that ended the process"),
  timedOut: z.boolean().describe("True when the time limit stopped the process"),
  aborted: z.boolean().describe("True when the abort signal stopped the process"),
  finished: z.boolean().describe("True when the stream had a result line"),
  isError: z.boolean().describe("True when the run failed"),
  subtype: z.string().optional().describe("The subtype of the result, for example success"),
  sessionId: z.string().optional().describe("The session, for the next resume"),
  model: z.string().optional().describe("The model of the init line"),
  turns: z.number().optional().describe("The number of agent turns"),
  durationMs: z.number().optional().describe("The time of the run, in milliseconds"),
  costUsd: z.number().optional().describe("The cost estimate of the CLI, in US dollars"),
  stopReason: z.string().optional().describe("The reason why the model stopped"),
  tokens: TokensSchema,
  toolCalls: z.number().describe("The number of tool calls"),
  refusals: z.array(RefusalSchema).describe("The tool calls that the permission rules refused"),
  text: z.string().optional().describe("The final text of the assistant"),
  errors: z.array(z.string()).describe("The errors of the result and of the stream"),
  logs: z.array(z.string()).describe("The last lines that were not JSON"),
}) as unknown as z.ZodType<ClaudeRunOutput>;

export type ClaudeStreamOutput = ClaudeRunItem;

export const ClaudeStreamOutputSchema: z.ZodType<ClaudeStreamOutput> = z.union([
  z.object({ type: z.literal("event").describe("An event of the run"), event: ClaudeEventSchema }),
  z.object({ type: z.literal("record").describe("The record of the run (the last item)"), record: ClaudeRunOutputSchema }),
]) as unknown as z.ZodType<ClaudeStreamOutput>;
