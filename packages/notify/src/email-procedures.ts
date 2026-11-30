/**
 * The email procedure of `@procedures/notify`: `notify.email.send`. It sends a plain text message through an SMTP
 * server. The password comes from an environment variable, not from the input, so no log of a call records it.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import * as z from "zod";
import { EMAIL_MAX_RECIPIENTS, EMAIL_TIMEOUT_MS, sendEmail } from "./email.js";
import { smtpTransport, type SmtpClientFactory } from "./email-smtp.js";

/**
 * The names of the variables that `passwordEnv` can name: `SMTP_` or `MAIL_`, then capital letters, digits and
 * underscores. The caller chooses the server, so a free name lets it send any secret of the host to its own server.
 */
export const SMTP_PASSWORD_ENV: RegExp = /^(?:SMTP|MAIL)_[A-Z0-9_]+$/;

const person = z.object({
  address: z.string().min(3).max(254).describe("The address"),
  name: z.string().max(200).optional().describe("The display name"),
});

const SendInputSchema = z.object({
  host: z.string().min(1).describe("The SMTP server, for example smtp.gmail.com"),
  port: z.number().int().min(1).max(65_535).default(465).describe("The port (default: 465)"),
  secure: z.boolean().default(true).describe("TLS from the start (default: true). When false, the server must give STARTTLS."),
  user: z.string().min(1).describe("The user name of the account"),
  passwordEnv: z
    .string()
    .regex(SMTP_PASSWORD_ENV, "passwordEnv names a variable that starts with SMTP_ or MAIL_, for example SMTP_PASSWORD")
    .default("SMTP_PASSWORD")
    .describe("The name of the environment variable with the password (default: SMTP_PASSWORD). The password is never an input."),
  from: person.describe("The sender"),
  to: z.array(person).min(1).max(EMAIL_MAX_RECIPIENTS).describe("The recipients. Each one sees the others in the header To."),
  replyTo: person.optional().describe("The address of the replies"),
  subject: z.string().max(300).describe("The subject, 300 characters at most"),
  text: z.string().max(100_000).describe("The plain text of the message"),
  headers: z.record(z.string(), z.string()).optional().describe("Extra headers, for example X-Alert-Id"),
  timeoutMs: z.number().int().positive().max(120_000).default(EMAIL_TIMEOUT_MS).describe("The time limit, in milliseconds (default: 30000)"),
});
type SendInput = z.infer<typeof SendInputSchema>;

/** The result: `ok`, and the fields of the success or of the failure. */
const ResultSchema = z.looseObject({ ok: z.boolean() });
type Result = z.infer<typeof ResultSchema>;

/** Tests replace the SMTP client. */
let clientFactory: SmtpClientFactory | undefined;

/** This function replaces the SMTP client of `notify.email.send` (for tests). Undefined restores nodemailer. */
export function setSmtpClientFactory(factory: SmtpClientFactory | undefined): void {
  clientFactory = factory;
}

export const emailSendProcedure: AnyProcedure = createProcedure()
  .path(["notify", "email", "send"])
  .input(SendInputSchema)
  .output(ResultSchema)
  .meta({
    description: "Send a plain text email through an SMTP server",
    args: ["host", "user"],
    output: "json",
    // It adds a message and deletes nothing. A second call sends a second message.
    effects: { reads: [], writes: ["network"], destructive: false },
  })
  .handler(async (input: SendInput, ctx?: ProcedureContext): Promise<Result> => {
    const password = process.env[input.passwordEnv];
    if (!password) throw new Error(`Set the environment variable ${input.passwordEnv} to the password of the account`);
    const transport = smtpTransport(
      { host: input.host, port: input.port, secure: input.secure, user: input.user, password },
      clientFactory,
    );
    const result = await sendEmail(
      transport,
      { from: input.from, to: input.to, replyTo: input.replyTo, subject: input.subject, text: input.text, headers: input.headers },
      { timeoutMs: input.timeoutMs, signal: ctx?.signal },
    );
    return result as unknown as Result;
  })
  .build();

/** The email procedures of the package. */
export const emailProcedures: AnyProcedure[] = [emailSendProcedure];
