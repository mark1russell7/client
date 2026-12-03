/**
 * Email for `@procedures/notify`: the text of a message (RFC 5322) and its send through a transport.
 *
 * The builder is pure. The transport is a parameter, as the fetch is for the other services. `smtpTransport` of
 * `./email-smtp` sends through an SMTP server, and a test gives a fake. A failure is a value with `ok: false`.
 */

import { utcText } from "@mark1russell7/algebra/clock";

/** An address and its display name. */
export interface EmailAddress {
  readonly address: string;
  readonly name?: string | undefined;
}

/** A plain text message. */
export interface EmailMessage {
  readonly from: EmailAddress;
  readonly to: readonly EmailAddress[];
  readonly subject: string;
  readonly text: string;
  readonly replyTo?: EmailAddress | undefined;
  /** Extra headers, for example `X-Alert-Id`. A header of the builder (`From`, `Date` and the others) is refused. */
  readonly headers?: Readonly<Record<string, string>> | undefined;
}

/** The addresses of the SMTP transaction (`MAIL FROM` and `RCPT TO`). */
export interface EmailEnvelope {
  readonly from: string;
  readonly to: readonly string[];
}

/** A message ready to send: its envelope, its `Message-ID` and its text with CRLF line ends. */
export interface EmailRaw {
  readonly envelope: EmailEnvelope;
  readonly id: string;
  readonly text: string;
}

/** The answer of a transport: the recipients that the server accepted and refused. */
export interface EmailTransportReply {
  readonly accepted: readonly string[];
  readonly rejected: readonly string[];
  readonly response?: string | undefined;
}

/** A transport sends one raw message. It throws when the send fails (`emailFailure` sorts the error). */
export type EmailTransport = (
  raw: EmailRaw,
  options: { readonly timeoutMs: number; readonly signal?: AbortSignal | undefined },
) => Promise<EmailTransportReply>;

/** A send that the server accepted for one or more recipients. */
export interface EmailSent {
  readonly ok: true;
  readonly id: string;
  readonly accepted: readonly string[];
  readonly rejected: readonly string[];
}

/**
 * The kinds of failure. `connection`, `timeout` and `throttled` are temporary: a later send can pass. `auth`,
 * `refused` and `invalid` need a change of the keys, the addresses or the message.
 */
export type EmailFailureKind = "invalid" | "auth" | "connection" | "timeout" | "throttled" | "refused";

/** A send that failed. */
export interface EmailFailure {
  readonly ok: false;
  readonly kind: EmailFailureKind;
  /** The SMTP reply code, when the server gave one */
  readonly status?: number | undefined;
  readonly error: string;
}

/** The time limit of one send, in milliseconds. */
export const EMAIL_TIMEOUT_MS = 30_000;

/** The maximum number of recipients of one message. */
export const EMAIL_MAX_RECIPIENTS = 50;

/** The headers that the builder writes. An extra header with one of these names is refused. */
export const EMAIL_BUILDER_HEADERS: readonly string[] = [
  "from",
  "to",
  "cc",
  "bcc",
  "reply-to",
  "sender",
  "subject",
  "date",
  "message-id",
  "mime-version",
  "content-type",
  "content-transfer-encoding",
];

// The characters that RFC 5321 does not let into an address without quotes, and white space.
const ADDRESS = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:".]+(?:\.[^\s@<>()[\]\\,;:".]+)+$/;
const HEADER_NAME = /^[A-Za-z][A-Za-z0-9-]{0,76}$/;
// CR, LF and NUL let a value start a new header or end the headers.
const LINE_BREAK = /[\r\n\0]/;
const PRINTABLE = /^[\x20-\x7e]*$/;

/** This function gives the first problem of a message, or undefined when the builder can use it. */
export function emailProblem(message: EmailMessage): string | undefined {
  const people = [message.from, ...message.to, ...(message.replyTo ? [message.replyTo] : [])];
  for (const person of people) {
    if (!ADDRESS.test(person.address)) return `the address ${JSON.stringify(person.address)} is not valid`;
    if (person.name !== undefined && LINE_BREAK.test(person.name)) return "a display name has a line break";
  }
  if (message.to.length === 0) return "the message has no recipient";
  if (message.to.length > EMAIL_MAX_RECIPIENTS) return `the message has more than ${EMAIL_MAX_RECIPIENTS} recipients`;
  if (LINE_BREAK.test(message.subject)) return "the subject has a line break";
  if ([...message.subject].length > 300) return "the subject is longer than 300 characters";
  if (message.text.includes("\0")) return "the text has a NUL character";
  for (const [name, value] of Object.entries(message.headers ?? {})) {
    if (!HEADER_NAME.test(name)) return `the header name ${JSON.stringify(name)} is not valid`;
    if (EMAIL_BUILDER_HEADERS.includes(name.toLowerCase())) return `the builder writes the header ${name}`;
    if (LINE_BREAK.test(value) || !PRINTABLE.test(value) || value.length > 900) return `the value of the header ${name} is not valid`;
  }
  return undefined;
}

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

// A local codec until the entry /base64 of @mark1russell7/text ships: then this moves to it.
function base64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

// 45 bytes give 60 base64 characters, so each encoded word has 72 characters (RFC 2047 sets 75 as the limit).
const WORD_BYTES = 45;

/**
 * This function gives a header text: printable ASCII as it is, other text as encoded words (RFC 2047, UTF-8 and
 * base64). It cuts the text only between code points, and folds the words onto continuation lines.
 */
export function encodeHeaderText(text: string): string {
  if (PRINTABLE.test(text) && !text.includes("=?")) return text;
  const words: string[] = [];
  let chunk = "";
  for (const point of text) {
    if (chunk !== "" && utf8(chunk + point).length > WORD_BYTES) {
      words.push(chunk);
      chunk = point;
    } else {
      chunk += point;
    }
  }
  if (chunk !== "") words.push(chunk);
  return words.map((word) => `=?UTF-8?B?${base64(utf8(word))}?=`).join("\r\n ");
}

/** This function gives an address with its display name, quoted when the name has special characters. */
export function formatAddress(person: EmailAddress): string {
  if (person.name === undefined || person.name === "") return person.address;
  const name = PRINTABLE.test(person.name) && !person.name.includes("=?")
    ? /^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~ ]*$/.test(person.name)
      ? person.name
      : `"${person.name.replace(/(["\\])/g, "\\$1")}"`
    : encodeHeaderText(person.name);
  return `${name} <${person.address}>`;
}

/**
 * This function gives the date of a header (RFC 5322) in UTC, from `utcText` of `@mark1russell7/algebra/clock`. It throws
 * a `RangeError` for an instant with no such date: an instant that is not finite, or not in the years 1900 to 9999.
 */
export function emailDate(ms: number): string {
  const text = utcText(ms, "rfc5322");
  if (text === undefined) throw new RangeError(`The instant ${String(ms)} has no date of a mail header (RFC 5322).`);
  return text;
}

/** This function gives the body: the text with CRLF line ends, as UTF-8 in base64 lines of 76 characters. */
function body(text: string): string {
  const encoded = base64(utf8(text.replace(/\r\n|\r|\n/g, "\r\n")));
  const lines: string[] = [];
  for (let at = 0; at < encoded.length; at += 76) lines.push(encoded.slice(at, at + 76));
  return lines.join("\r\n");
}

/** The options of `emailRaw`. */
export interface EmailRawOptions {
  /** The time of the `Date` header (default: the current time) */
  readonly nowMs?: number | undefined;
  /** The local part of the `Message-ID` (default: a random UUID) */
  readonly id?: string | undefined;
}

/**
 * This function gives the raw message (RFC 5322, MIME 1.0, plain text in UTF-8) and its envelope. The envelope has
 * no `Bcc`, so the header `To` names each recipient. It throws when `emailProblem` finds a problem.
 */
export function emailRaw(message: EmailMessage, options: EmailRawOptions = {}): EmailRaw {
  const problem = emailProblem(message);
  if (problem !== undefined) throw new Error(`The message is not valid: ${problem}`);
  const domain = message.from.address.slice(message.from.address.lastIndexOf("@") + 1);
  const local = options.id ?? globalThis.crypto.randomUUID();
  if (!/^[A-Za-z0-9.!#$%&'*+\-/=?^_`{|}~]+$/.test(local)) throw new Error("The id of the message is not valid");
  const id = `<${local}@${domain}>`;
  const headers = [
    `From: ${formatAddress(message.from)}`,
    `To: ${message.to.map(formatAddress).join(",\r\n ")}`,
    ...(message.replyTo ? [`Reply-To: ${formatAddress(message.replyTo)}`] : []),
    `Subject: ${encodeHeaderText(message.subject)}`,
    `Date: ${emailDate(options.nowMs ?? Date.now())}`,
    `Message-ID: ${id}`,
    ...Object.entries(message.headers ?? {}).map(([name, value]) => `${name}: ${value}`),
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
  ];
  return {
    envelope: { from: message.from.address, to: message.to.map((person) => person.address) },
    id,
    text: `${headers.join("\r\n")}\r\n\r\n${body(message.text)}\r\n`,
  };
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;

/**
 * This function sorts an error of a transport. It reads the `code` and the `responseCode` that nodemailer gives:
 * a 4xx reply is temporary, a 5xx reply is final.
 */
export function emailFailure(error: unknown): EmailFailure {
  const fields = record(error);
  const code = typeof fields?.["code"] === "string" ? fields["code"] : undefined;
  const status = typeof fields?.["responseCode"] === "number" ? fields["responseCode"] : undefined;
  const text = error instanceof Error ? error.message : String(error);
  const failure = (kind: EmailFailureKind): EmailFailure => ({ ok: false, kind, ...(status !== undefined ? { status } : {}), error: text });
  if (code === "EAUTH" || status === 530 || status === 534 || status === 535) return failure("auth");
  if (code === "ETIMEDOUT") return failure("timeout");
  if (status !== undefined && status >= 400 && status < 500) return failure("throttled");
  if (status !== undefined && status >= 500) return failure("refused");
  if (code === "EENVELOPE" || code === "EMESSAGE") return failure("refused");
  return failure("connection");
}

/**
 * This function builds a message and sends it once through the transport. When the server accepts no recipient,
 * the result is a failure of the kind `refused`. It throws only the reason of `signal`.
 */
export async function sendEmail(
  transport: EmailTransport,
  message: EmailMessage,
  options: EmailRawOptions & { readonly timeoutMs?: number | undefined; readonly signal?: AbortSignal | undefined } = {},
): Promise<EmailSent | EmailFailure> {
  const problem = emailProblem(message);
  if (problem !== undefined) return { ok: false, kind: "invalid", error: problem };
  if (options.nowMs !== undefined && utcText(options.nowMs, "rfc5322") === undefined) {
    return { ok: false, kind: "invalid", error: `The instant ${String(options.nowMs)} has no date of a mail header (RFC 5322).` };
  }
  const raw = emailRaw(message, options);
  const timeoutMs = options.timeoutMs ?? EMAIL_TIMEOUT_MS;
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(new Error(`no answer in ${timeoutMs} ms`)), timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, limit.signal]) : limit.signal;
  try {
    const stopped = new Promise<never>((_, reject) => {
      if (signal.aborted) reject(signal.reason);
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    // An abort after the reply rejects this promise with no reader: this handler keeps that rejection quiet.
    stopped.catch(() => undefined);
    const reply = await Promise.race([transport(raw, { timeoutMs, signal }), stopped]);
    if (reply.accepted.length === 0) {
      return { ok: false, kind: "refused", error: reply.response ?? "the server accepted no recipient" };
    }
    return { ok: true, id: raw.id, accepted: reply.accepted, rejected: reply.rejected };
  } catch (error) {
    if (options.signal?.aborted) throw options.signal.reason;
    if (limit.signal.aborted) return { ok: false, kind: "timeout", error: `no answer in ${timeoutMs} ms` };
    return emailFailure(error);
  } finally {
    clearTimeout(timer);
  }
}
