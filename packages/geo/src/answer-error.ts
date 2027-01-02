/** The error of an answer that is a failure, with the reason of the server. */

import { truncate } from "@mark1russell7/text/length";
import { plainText } from "@mark1russell7/text/plain-text";
import { redactSecrets } from "@mark1russell7/text/redact";
import { foldSpace } from "@mark1russell7/text/space";
import { withPrivateMessage } from "@procedures/client/browser";
import type { Reply } from "polite-crawler/api";

/** The largest number of characters of a server in an error. */
export const MAX_REASON = 300;

/** The part of a body that the function reads to find the reason. A server can send a large page with an error. */
const MAX_READ = 20_000;

/** The error of an answer with a status that is a failure. Its message can have the words of the server, so no telemetry gets it. */
export class GeoAnswerError extends Error {
  override readonly name = "GeoAnswerError";
  /** The code of the error in the telemetry, for example `HTTP_400`. */
  readonly code: string;
  /** The HTTP status. */
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.code = `HTTP_${status}`;
  }
}

/** This function gives the reason in the body of a failure: at most `MAX_REASON` characters in one line, or an empty text. */
export function reasonOf(reply: Reply, secrets: readonly string[] = []): string {
  const head = reply.body.slice(0, MAX_READ);
  const text = /<[a-z!/]/i.test(head) ? (plainText(head) ?? "") : head;
  return truncate(redactSecrets(foldSpace(text), secrets), MAX_REASON);
}

/**
 * This function gives the error of an answer that is a failure: the lead, the reason of the server and its `Retry-After`.
 *
 * @param lead - The start of the message, for example `Overpass API gave 400 Bad Request`.
 * @param secrets - The texts of the caller that the message must not have, for example an address.
 */
export function answerError(reply: Reply, lead: string, secrets: readonly string[] = []): GeoAnswerError {
  const reason = reasonOf(reply, secrets);
  const retry = reply.headers["retry-after"];
  const next = retry === undefined ? "" : ` (the server asks to wait: Retry-After ${truncate(foldSpace(retry), 40)})`;
  return withPrivateMessage(new GeoAnswerError(`${lead}${reason === "" ? "" : `: ${reason}`}${next}`, reply.status));
}
