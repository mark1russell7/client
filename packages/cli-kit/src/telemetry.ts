/**
 * The telemetry of one run of a program: the root span, a duration point, and a log record of a failure.
 *
 * - The span has the name of the program and the kind INTERNAL, as the semantic conventions of CLI programs tell.
 * - The span has the path of the command and the exit code. No signal has an argument, an input or the text of an error.
 * - An exit code that is not 0 sets the status ERROR and `error.type`, and gives one log record with the trace link.
 */

import { createProcedureTelemetry, errorTypeOf, OTHER_ERROR_TYPE } from "@procedures/client/observed";
import { thrownErrorOf } from "./error-text.js";

/** The name of the tracer, the meter and the logger of this package. */
export const CLI_KIT_SCOPE = "@procedures/cli-kit";

/** The histogram of the duration of each run, in seconds. */
export const CLI_RUN_DURATION = "cli.run.duration";

/** The event name of the log record of a failed run. */
export const CLI_RUN_FAILED = "cli.run.failed";

/** The attributes of the span of a run. */
export const CLI_RUN_ATTRIBUTES = {
  /** The name of the program. */
  program: "process.executable.name",
  /** The path of the command with dots, for example `job.status`. Only a command that exists gives it. */
  command: "cli.command",
  /** The exit code of the run. */
  exitCode: "process.exit.code",
} as const;

/** The value of `error.type` for a wrong command line. */
export const USAGE_ERROR_TYPE = "USAGE";

/** The value of `error.type` for a command whose result tells of a failure. */
export const FAILED_RESULT_TYPE = "FAILED_RESULT";

/** The facts of one run. The run fills them, and the telemetry reads them. */
export interface RunFacts {
  /** The path of the command with dots. */
  command?: string | undefined;
  /** The class of the failure: the code or the class of an error, `USAGE` or `FAILED_RESULT`. */
  errorType?: string | undefined;
}

const { observedPart } = createProcedureTelemetry({
  scope: CLI_KIT_SCOPE,
  durationMetric: CLI_RUN_DURATION,
  durationDescription: "The duration of each run of a program. The count gives the rate, and the points with error.type give the errors.",
  failureEvent: CLI_RUN_FAILED,
  failureBody: (program, errorType) => `The program ${program} failed: ${errorType}`,
});

/** A run with an exit code that is not 0. The telemetry wrapper reads its code, and the caller of the run does not get it. */
class RunFailure extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

/** This function gives the `error.type` of a thrown value: its code, or the name of its class. */
export const typeOfError = (error: unknown): string => errorTypeOf(thrownErrorOf(error));

/** This function starts a run in its root span, and gives the exit code of the run. */
export async function observedRun(program: string, facts: RunFacts, run: () => Promise<number>): Promise<number> {
  let exitCode: number | undefined;
  try {
    await observedPart(
      { name: program, attributes: { [CLI_RUN_ATTRIBUTES.program]: program }, words: `The program ${program} failed`, histogram: CLI_RUN_DURATION },
      async (span) => {
        exitCode = await run();
        span.setAttributes({ [CLI_RUN_ATTRIBUTES.exitCode]: exitCode, ...(facts.command === undefined ? {} : { [CLI_RUN_ATTRIBUTES.command]: facts.command }) });
        if (exitCode !== 0) throw new RunFailure(facts.errorType ?? OTHER_ERROR_TYPE);
      },
    );
  } catch (error) {
    if (!(error instanceof RunFailure) || exitCode === undefined) throw error;
  }
  return exitCode ?? 0;
}
