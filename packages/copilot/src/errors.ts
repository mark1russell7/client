/**
 * The errors of the copilot, with the codes that a host sends to a caller.
 *
 * - `CopilotRefusal` is the answer of a rule, not a fault. Examples are a wrong input, an absent record, and a right that the caller does not have.
 *   The telemetry counts it as `refused`, and it makes no error record.
 * - `CopilotStopped` tells that the host stopped in the middle of an answer. A caller can ask again.
 */

/** The codes of a refusal. `VALIDATION_ERROR`: a rule of the input. `UNPROCESSABLE_ENTITY`: the record is not there. `FORBIDDEN`: the caller has no right. */
export type CopilotRefusalCode = "VALIDATION_ERROR" | "UNPROCESSABLE_ENTITY" | "FORBIDDEN";

/** The answer of a rule of the copilot. Its message is for the person. */
export class CopilotRefusal extends Error {
  override readonly name = "CopilotRefusal";
  readonly code: CopilotRefusalCode;
  /** The same call gets the same answer, so a client does not send it again by itself. */
  readonly retryable = false;

  constructor(message: string, code: CopilotRefusalCode = "VALIDATION_ERROR") {
    super(message);
    this.code = code;
  }
}

/** The end of an answer because its host stopped. It is an expected reason, so a host opens no fault for it. */
export class CopilotStopped extends Error {
  override readonly name = "CopilotStopped";
  readonly code = "UNAVAILABLE";
  readonly retryable = true;
}
