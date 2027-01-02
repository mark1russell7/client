/**
 * An error whose message holds data of the caller, for example the path of a file or a part of its content.
 *
 * The caller needs that message, and the telemetry must not have it. A procedure marks the error with
 * `withPrivateMessage()`. The mark changes nothing for the caller: the message stays on the error and on the wire.
 * Each span and each log record of this package gets the code of the error in place of its message.
 *
 * The mark goes over each transport as the metadata key `private-message`, so the span of a remote caller has no
 * message too. An error that has a marked error as its `cause` counts as marked, because its message often repeats it.
 */

import { errorMessage } from "@mark1russell7/text";

/** The key of the mark on an error object. `Symbol.for` gives one key for each copy of this package. */
const MARK: unique symbol = Symbol.for("@procedures/client private message") as never;

/** The metadata key of an error response whose message holds data of the caller. Its value is `true`. */
export const PRIVATE_MESSAGE_METADATA_KEY = "private-message";

/** The longest chain of causes that `hasPrivateMessage` reads. A chain can have a cycle. */
const MAX_CAUSES = 8;

/** The value of `error.type` for an error with no code and no name: `_OTHER` of the semantic conventions. */
const OTHER_ERROR = "_OTHER";

/** The metadata of an error that has the mark, and no key for each other error. */
export function privateMessageMetadata(error: unknown): { [PRIVATE_MESSAGE_METADATA_KEY]?: true } {
  return hasPrivateMessage(error) ? { [PRIVATE_MESSAGE_METADATA_KEY]: true } : {};
}

/**
 * This function marks `error`: its message holds data of the caller, so no span and no log record gets it. It gives
 * the same error. A frozen error gives a copy with the same class and fields, and a value that is no object gives an
 * `Error` with its text.
 */
export function withPrivateMessage<E extends Error>(error: E): E;
export function withPrivateMessage(error: unknown): unknown;
export function withPrivateMessage(error: unknown): unknown {
  if (hasPrivateMessage(error)) return error;
  const mark = { value: true };
  if (typeof error !== "object" || error === null) return Object.defineProperty(new Error(errorMessage(error)), MARK, mark);
  if (Object.isExtensible(error)) return Object.defineProperty(error, MARK, mark);
  return Object.defineProperty(Object.create(Object.getPrototypeOf(error) as object, Object.getOwnPropertyDescriptors(error)) as object, MARK, mark);
}

/**
 * This function tells if the message of `error` holds data of the caller. The error has the mark, its metadata has
 * the key `private-message` (an error of a remote call), or one of its causes has one of them.
 */
export function hasPrivateMessage(error: unknown): boolean {
  let current = error;
  for (let step = 0; step < MAX_CAUSES && typeof current === "object" && current !== null; step++) {
    const fields = current as { [MARK]?: unknown; metadata?: Record<string, unknown> | null; cause?: unknown };
    if (fields[MARK] === true || fields.metadata?.[PRIVATE_MESSAGE_METADATA_KEY] === true) return true;
    current = fields.cause;
  }
  return false;
}

/** The lines of the calls in a stack, without the message. A stack with another line after the message gives no lines. */
function framesOf({ stack, message }: Error): string {
  const at = message === "" ? -1 : (stack ?? "").indexOf(message);
  if (stack === undefined || at < 0) return "";
  const rest = stack.slice(at + message.length);
  return /^(?:\n {4}at [^\n]*)*$/.test(rest) ? rest : "";
}

/**
 * This function gives the error that the telemetry can have. An error with no mark gives itself. A marked error
 * gives a new error: the name and the code stay, the message is the code (or the name), and the stack has no message.
 */
export function telemetryErrorOf(error: unknown): unknown {
  if (!hasPrivateMessage(error)) return error;
  const { code } = error as { code?: unknown };
  const name = error instanceof Error && error.name !== "" ? error.name : "Error";
  const text = typeof code === "string" && code !== "" ? code : error instanceof Error ? name : OTHER_ERROR;
  const shown = new Error(text);
  shown.name = name;
  shown.stack = `${name}: ${text}${error instanceof Error ? framesOf(error) : ""}`;
  return typeof code === "string" ? Object.assign(shown, { code }) : shown;
}
