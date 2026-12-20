/**
 * claude.run and claude.stream procedures
 *
 * These procedures run the Claude Code CLI and wait for its end. `claude.run` gives the record of
 * the run. `claude.stream` gives each event while the run goes on, then the record. When the caller
 * stops reading, or its signal aborts, the process tree stops.
 */

import { runClaude, runClaudeToEnd, type RunClaudeOptions } from "../../run.js";
import type { ClaudeRunInput, ClaudeRunOutput, ClaudeStreamOutput } from "../../types.js";

/** The context that the run uses: the abort signal of the call. */
export interface ClaudeRunContext {
  signal?: AbortSignal | undefined;
}

function optionsOf(input: ClaudeRunInput, ctx: ClaudeRunContext | undefined): RunClaudeOptions {
  return { ...input, signal: ctx?.signal };
}

/** This function runs the CLI to its end and gives the record. */
export async function claudeRun(input: ClaudeRunInput, ctx?: ClaudeRunContext): Promise<ClaudeRunOutput> {
  return (await runClaudeToEnd(optionsOf(input, ctx))).record;
}

/** This function gives each event of the run, then the record. */
export async function* claudeStream(input: ClaudeRunInput, ctx?: ClaudeRunContext): AsyncGenerator<ClaudeStreamOutput, void, undefined> {
  yield* runClaude(optionsOf(input, ctx));
}
