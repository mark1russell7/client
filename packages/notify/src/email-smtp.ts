/**
 * The SMTP transport of `@procedures/notify`: it sends a raw message of `emailRaw` through an SMTP server with
 * nodemailer. This entry operates on Node only (nodemailer opens sockets).
 */

import type { EmailRaw, EmailTransport, EmailTransportReply } from "./email.js";

/** The connection of an SMTP server. */
export interface SmtpConnection {
  readonly host: string;
  readonly port: number;
  /** TLS from the start (port 465). When false, STARTTLS is necessary. */
  readonly secure: boolean;
  readonly user: string;
  readonly password: string;
}

/** The part of an SMTP client that this module uses (the shape of a nodemailer transport). */
export interface SmtpClientLike {
  sendMail(mail: { envelope: { from: string; to: string[] }; raw: string }): Promise<{
    accepted?: unknown[] | undefined;
    rejected?: unknown[] | undefined;
    response?: string | undefined;
  }>;
  close(): void;
}

/** A factory of SMTP clients. Tests give a fake. */
export type SmtpClientFactory = (connection: SmtpConnection, timeoutMs: number) => Promise<SmtpClientLike>;

const nodemailerClient: SmtpClientFactory = async (connection, timeoutMs) => {
  const loaded = (await import("nodemailer")) as unknown as { default?: unknown; createTransport?: unknown };
  const mailer = (loaded.createTransport ? loaded : loaded.default) as { createTransport(options: object): unknown };
  return mailer.createTransport({
    host: connection.host,
    port: connection.port,
    secure: connection.secure,
    requireTLS: !connection.secure,
    auth: { user: connection.user, pass: connection.password },
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
    logger: false,
  }) as SmtpClientLike;
};

const addresses = (list: unknown[] | undefined): string[] =>
  (list ?? []).flatMap((entry) => {
    if (typeof entry === "string") return [entry];
    const address = typeof entry === "object" && entry !== null ? (entry as { address?: unknown }).address : undefined;
    return typeof address === "string" ? [address] : [];
  });

/**
 * This function gives a transport that opens one SMTP connection for each message and closes it after the send. An
 * abort of the signal closes the connection.
 */
export function smtpTransport(connection: SmtpConnection, factory?: SmtpClientFactory | undefined): EmailTransport {
  return async (raw: EmailRaw, options): Promise<EmailTransportReply> => {
    const client = await (factory ?? nodemailerClient)(connection, options.timeoutMs);
    const close = (): void => client.close();
    options.signal?.addEventListener("abort", close, { once: true });
    try {
      const info = await client.sendMail({ envelope: { from: raw.envelope.from, to: [...raw.envelope.to] }, raw: raw.text });
      return { accepted: addresses(info.accepted), rejected: addresses(info.rejected), response: info.response };
    } finally {
      options.signal?.removeEventListener("abort", close);
      client.close();
    }
  };
}
