/**
 * The web push procedure of `@procedures/notify`: `notify.web-push.send`. It sends one message to one subscription of a browser.
 *
 * The private key of the sender comes from an environment variable, not from the input, so no log of a call records it. The public key
 * comes from the private key. A failure is a value with `ok: false`, and its `kind` tells what to do next.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import * as z from "zod";
import { PUSH_PLAINTEXT_MAX, WEB_PUSH_TIMEOUT_MS, isAuthSecret, isPublicKey, pushKeysOf, sendWebPush } from "./web-push.js";

/**
 * The names of the variables that `privateKeyEnv` can name: `WEB_PUSH_` or `VAPID_`, then capital letters, digits and underscores.
 * Thus a caller cannot sign with another secret of the host.
 */
export const WEB_PUSH_KEY_ENV: RegExp = /^(?:WEB_PUSH|VAPID)_[A-Z0-9_]+$/;

const isHttps = (text: string): boolean => URL.canParse(text) && new URL(text).protocol === "https:";

const SendInputSchema = z.object({
  endpoint: z.string().max(2048).refine(isHttps, "The endpoint is an https address").describe("The address of the subscription at its push service. It is a secret."),
  p256dh: z.string().refine(isPublicKey, "p256dh is a P-256 public key in base64url").describe("The public key of the subscription, in base64url"),
  auth: z.string().refine(isAuthSecret, "auth has 16 bytes in base64url").describe("The auth secret of the subscription, in base64url"),
  data: z
    .string()
    .refine((text) => Buffer.byteLength(text) <= PUSH_PLAINTEXT_MAX, `The message has ${PUSH_PLAINTEXT_MAX} bytes at most`)
    .describe(`The message for the service worker of the page, ${PUSH_PLAINTEXT_MAX} bytes at most`),
  subject: z
    .string()
    .regex(/^(?:mailto:|https:\/\/)\S+$/, "The subject is a mailto: or an https: address")
    .describe("The address of the sender for the operator of the push service: mailto: or https:"),
  ttlMs: z.number().int().nonnegative().default(86_400_000).describe("The time that the push service keeps the message for a device that is off, in milliseconds (default: one day)"),
  urgency: z.enum(["very-low", "low", "normal", "high"]).optional().describe("The urgency. A device with a low battery can take only the urgent messages."),
  topic: z
    .string()
    .regex(/^[\w-]{1,32}$/, "The topic has 1 to 32 characters of base64url")
    .optional()
    .describe("A name. A new message replaces a waiting message with the same name."),
  privateKeyEnv: z
    .string()
    .regex(WEB_PUSH_KEY_ENV, "privateKeyEnv names a variable that starts with WEB_PUSH_ or VAPID_, for example WEB_PUSH_PRIVATE_KEY")
    .default("WEB_PUSH_PRIVATE_KEY")
    .describe("The name of the environment variable with the private key of the sender, in base64url (default: WEB_PUSH_PRIVATE_KEY). The key is never an input."),
  timeoutMs: z.number().int().positive().max(120_000).default(WEB_PUSH_TIMEOUT_MS).describe("The time limit, in milliseconds (default: 15000)"),
});
type SendInput = z.infer<typeof SendInputSchema>;

/** The result: `ok`, and the fields of the success or of the failure. */
const ResultSchema = z.looseObject({ ok: z.boolean() });
type Result = z.infer<typeof ResultSchema>;

export const webPushSendProcedure: AnyProcedure = createProcedure()
  .path(["notify", "web-push", "send"])
  .input(SendInputSchema)
  .output(ResultSchema)
  .meta({
    description: "Send an encrypted web push to one subscription of a browser. The kind gone tells to delete the subscription.",
    args: [],
    output: "json",
    // It adds a message and deletes nothing. A second call sends a second message.
    effects: { reads: [], writes: ["network"], destructive: false },
  })
  .handler(async (input: SendInput, ctx?: ProcedureContext): Promise<Result> => {
    const keys = pushKeysOf(process.env[input.privateKeyEnv]?.trim() ?? "");
    if (keys === undefined) throw new Error(`Set the environment variable ${input.privateKeyEnv} to a P-256 private key in base64url`);
    const { endpoint, p256dh, auth, data, ttlMs, urgency, topic, subject, timeoutMs } = input;
    const result = await sendWebPush(fetch, { subscription: { endpoint, p256dh, auth }, data, ttlMs, urgency, topic }, { keys, subject }, { timeoutMs, signal: ctx?.signal });
    return result as unknown as Result;
  })
  .build();

/** The web push procedures of the package. */
export const webPushProcedures: AnyProcedure[] = [webPushSendProcedure];
