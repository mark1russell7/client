/**
 * The size limit of the output of a program that the caller reads into one buffer.
 *
 * Past `maxBuffer`, Node.js stops the program, cuts its output and gives the error ENOBUFS with an empty standard error.
 * A caller that looks only at the status then has no cause to tell. A caller that reads the cut text can accept a wrong
 * result. Thus these functions throw an error that names the program and the limit.
 */

/** The error of an output that passes its limit. Its text names the program and the limit. */
export class OutputLimitError extends Error {
  /** The limit, in bytes. */
  readonly maxBuffer: number;

  constructor(command: string, maxBuffer: number) {
    super(`the output of ${command} passes the limit of ${maxBuffer} bytes, so it is cut and nothing reads it. Make the limit larger, or read the output in chunks`);
    this.name = "OutputLimitError";
    this.maxBuffer = maxBuffer;
  }
}

/** The error codes of Node.js for an output past its limit. The second code is of a start that does not block. */
const LIMIT_CODES: readonly unknown[] = ["ENOBUFS", "ERR_CHILD_PROCESS_STDIO_MAXBUFFER"];

/** This function gives the named error of the error of a program, or undefined when the output did not pass its limit. */
export function limitError(error: unknown, command: string, maxBuffer: number): OutputLimitError | undefined {
  const code = (error as { readonly code?: unknown } | null | undefined)?.code;
  return LIMIT_CODES.includes(code) ? new OutputLimitError(command, maxBuffer) : undefined;
}

/**
 * This function gives the result `run` of `spawnProgramSync` back. It throws an `OutputLimitError` when the output passed
 * `maxBuffer` bytes.
 */
export function withinLimit<Run extends { readonly error?: unknown }>(run: Run, command: string, maxBuffer: number): Run {
  const past = limitError(run.error, command, maxBuffer);
  if (past !== undefined) throw past;
  return run;
}

/**
 * This function gives the value of `read`, a call of `execProgramSync` or `execProgram`. When the output passed the limit,
 * the fault is an `OutputLimitError`. Each other fault stays as it is.
 */
export function readWithin<Value>(command: string, maxBuffer: number, read: () => Value): Value {
  const named = (error: unknown): unknown => limitError(error, command, maxBuffer) ?? error;
  let value: Value;
  try {
    value = read();
  } catch (error) {
    throw named(error);
  }
  if (!(value instanceof Promise)) return value;
  return value.catch((error: unknown) => {
    throw named(error);
  }) as Value;
}
