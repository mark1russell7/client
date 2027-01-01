/**
 * shell.run procedure
 *
 * Run a command with arguments and return output.
 */

import { outcomeOf } from "../../command/outcome.js";
import { runCommand } from "../../command/run.js";
import type { ShellRunInput, ShellRunOutput } from "../../types.js";

/**
 * Most output kept per stream. Output beyond it is dropped (and reported), so a command
 * that prints without end cannot exhaust memory. The process is not killed.
 */
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/** This function tells if the output in this encoding is a text for a person, and not the bytes of the program. */
const isText = (encoding: string): boolean => /^(?:utf-?8|utf-?16-?le|ucs-?2)$/i.test(encoding);

/**
 * Run a command with its arguments and no shell. The timeout and `ctx.signal` kill the whole
 * process tree (deep dive WRP-10).
 */
export async function shellRun(
  input: ShellRunInput,
  ctx?: { signal?: AbortSignal | undefined }
): Promise<ShellRunOutput> {
  const result = await runCommand(input.command, {
    args: input.args,
    cwd: input.cwd,
    env: input.env,
    timeout: input.timeout,
    input: input.stdin,
    inheritEnv: input.inheritEnv,
    operation: input.operation,
    answerExitCodes: input.answerExitCodes,
    signal: ctx?.signal,
    maxOutputBytes: MAX_OUTPUT_BYTES,
    encoding: input.encoding as BufferEncoding,
  });

  // The field `truncated` tells of a cut in each encoding. Base64 and hex are data, so a note in them makes them wrong
  const note = isText(input.encoding) ? `\n[output truncated at ${MAX_OUTPUT_BYTES} bytes]` : "";
  return {
    exitCode: result.exitCode,
    stdout: result.truncated?.stdout ? result.stdout + note : result.stdout,
    stderr: result.truncated?.stderr ? result.stderr + note : result.stderr,
    success: result.success,
    duration: result.duration,
    ...outcomeOf(result),
  };
}
