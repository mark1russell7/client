/**
 * Web push to a browser: the encryption, the signature, one request builder, one extractor and one send.
 *
 * - RFC 8291 with the content coding `aes128gcm` of RFC 8188: one record, with the padding delimiter 2.
 * - RFC 8292 (VAPID): a JWT with ES256. The signature is the 64 bytes `r || s`, not DER.
 * - RFC 8030: the headers `TTL`, `Urgency` and `Topic`, and the statuses of a push service.
 *
 * The browser makes a subscription (`@procedures/notify/web-push-page`), and the server keeps it. The caller gives the fetch.
 *
 * The endpoint of a subscription is a secret: each holder of it can call the push service. Thus no failure and no span holds its
 * path, a key or a message. Do not log a request.
 */

import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";
import { callApi, retryAfterMs, type ApiFetchOf, type ApiRequest, type ApiResponse } from "./call.js";

/** The time limit of one send, in milliseconds. */
export const WEB_PUSH_TIMEOUT_MS: number = 15_000;

/** The shortest wait before a send goes again after a failure that can pass, in milliseconds. */
export const WEB_PUSH_MIN_WAIT_MS: number = 5_000;

const CURVE = "prime256v1";
/** The size of a public key of P-256 in the uncompressed form. */
const P256_PUBLIC_BYTES = 65;
/** The size of a private key of P-256. */
const P256_PRIVATE_BYTES = 32;
/** The size of the `auth` secret of a subscription (RFC 8291, section 3.2). */
const AUTH_BYTES = 16;
const SALT_BYTES = 16;
/** The record size of the header. One record holds the whole message. */
const RECORD_SIZE = 4096;
/** The most bytes of a message in one record of 4096 bytes with the header of 86 bytes (RFC 8291, section 4). */
export const PUSH_PLAINTEXT_MAX: number = 3993;
/** The life of a VAPID token, in seconds. RFC 8292 permits 24 hours at most. */
const VAPID_SECONDS = 12 * 3600;

const BASE64URL = /^[\w-]+$/u;

const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url");

/** A key pair of P-256 in base64url: the public key in the uncompressed form, and the private value. */
export interface PushKeys {
  readonly publicKey: string;
  readonly privateKey: string;
}

/** The keys of the receiver of a subscription, in base64url. */
export interface PushReceiver {
  readonly p256dh: string;
  readonly auth: string;
}

/** The fixed values of a test: a salt and a sender key. A real send gives neither, so each message gets new ones. */
export interface EncryptFixture {
  readonly salt: Uint8Array;
  readonly sender: PushKeys;
}

/** This function gives a private key at its full size. Node removes the leading zero bytes, in approximately 1 key of 256. */
export function fullPrivateKey(key: Uint8Array): Buffer {
  const full = Buffer.alloc(P256_PRIVATE_BYTES);
  full.set(key, P256_PRIVATE_BYTES - key.length);
  return full;
}

/** This function makes a new key pair of P-256. */
export function newPushKeys(): PushKeys {
  const ecdh = createECDH(CURVE);
  ecdh.generateKeys();
  return { publicKey: b64(ecdh.getPublicKey()), privateKey: b64(fullPrivateKey(ecdh.getPrivateKey())) };
}

/** This function tells if a text is a public key of P-256 in the uncompressed form. */
export function isPublicKey(text: string): boolean {
  const key = Buffer.from(text, "base64url");
  return key.length === P256_PUBLIC_BYTES && key[0] === 4;
}

/** This function tells if a text is the `auth` secret of a subscription: 16 bytes in base64url. */
export function isAuthSecret(text: string): boolean {
  return BASE64URL.test(text) && Buffer.from(text, "base64url").length === AUTH_BYTES;
}

/**
 * This function gives the key pair of a private key in base64url. Thus a sender keeps one secret, and its public key cannot be the
 * key of a different pair. A text with a wrong form gives `undefined`, so a caller does not put the text in an error.
 */
export function pushKeysOf(privateKey: string): PushKeys | undefined {
  if (!BASE64URL.test(privateKey) || Buffer.from(privateKey, "base64url").length !== P256_PRIVATE_BYTES) return undefined;
  const ecdh = createECDH(CURVE);
  try {
    ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
  } catch {
    // The number is zero, or it is not smaller than the order of the curve.
    return undefined;
  }
  return { publicKey: b64(ecdh.getPublicKey()), privateKey };
}

const hkdf = (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Buffer => Buffer.from(hkdfSync("sha256", ikm, salt, info, length));

/** This function gives the key and the nonce of a message (RFC 8291, section 3.4). */
function secrets(sender: PushKeys, uaPublic: Buffer, auth: Buffer, salt: Uint8Array): { readonly key: Buffer; readonly nonce: Buffer; readonly asPublic: Buffer } {
  const ecdh = createECDH(CURVE);
  ecdh.setPrivateKey(Buffer.from(sender.privateKey, "base64url"));
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hkdf(auth, shared, keyInfo, 32);
  return {
    key: hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16),
    nonce: hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12),
    asPublic,
  };
}

/**
 * This function encrypts one message for one receiver. It gives the body of the request: the header of RFC 8188, then one record.
 * A message of more than `PUSH_PLAINTEXT_MAX` bytes gives an error, because a push service can refuse it.
 */
export function encryptPush(plaintext: Uint8Array, receiver: PushReceiver, fixture?: EncryptFixture): Buffer<ArrayBuffer> {
  if (plaintext.length > PUSH_PLAINTEXT_MAX) throw new Error(`A push message has at most ${PUSH_PLAINTEXT_MAX} bytes.`);
  const uaPublic = Buffer.from(receiver.p256dh, "base64url");
  const auth = Buffer.from(receiver.auth, "base64url");
  if (uaPublic.length !== P256_PUBLIC_BYTES || uaPublic[0] !== 4) throw new Error("The key of the subscription is not a P-256 public key.");
  if (auth.length !== AUTH_BYTES) throw new Error("The auth secret of the subscription does not have 16 bytes.");
  const salt = fixture?.salt ?? randomBytes(SALT_BYTES);
  const { key, nonce, asPublic } = secrets(fixture?.sender ?? newPushKeys(), uaPublic, auth, salt);
  const cipher = createCipheriv("aes-128-gcm", key, nonce);
  const record = Buffer.concat([cipher.update(plaintext), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(RECORD_SIZE);
  return Buffer.concat([salt, size, Buffer.from([P256_PUBLIC_BYTES]), asPublic, record]);
}

/** This function gives the private key object of a key pair. */
function privateKeyOf(keys: PushKeys): ReturnType<typeof createPrivateKey> {
  const raw = Buffer.from(keys.publicKey, "base64url");
  return createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64(raw.subarray(1, 33)), y: b64(raw.subarray(33, 65)), d: keys.privateKey } });
}

/** This function gives the value of the `Authorization` header of a push to an endpoint (RFC 8292, section 3). */
export function vapidAuthorization(endpoint: string, keys: PushKeys, subject: string, nowMs: number): string {
  const part = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + VAPID_SECONDS, sub: subject })}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key: privateKeyOf(keys), dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${b64(signature)}, k=${keys.publicKey}`;
}

/** The urgency of a message (RFC 8030, section 5.3). A device with a low battery can take only the urgent messages. */
export type WebPushUrgency = "very-low" | "low" | "normal" | "high";

/** A subscription of a browser: the address at its push service and its keys. */
export interface WebPushSubscription extends PushReceiver {
  readonly endpoint: string;
}

/** One message to one subscription. */
export interface WebPushMessage {
  readonly subscription: WebPushSubscription;
  /** The message. The service worker of the page reads it. A text goes as UTF-8. */
  readonly data: string | Uint8Array;
  /** The time that the push service keeps the message for a device that is off, in milliseconds. */
  readonly ttlMs: number;
  /** The urgency. Without it, the push service takes `normal`. */
  readonly urgency?: WebPushUrgency | undefined;
  /** A name of 32 characters at most. A new message replaces a waiting message with the same name. */
  readonly topic?: string | undefined;
}

/** The sender: its VAPID keys, and a `mailto:` or `https:` address for the operator of the push service. */
export interface WebPushSender {
  readonly keys: PushKeys;
  readonly subject: string;
}

/** The POST of one message. Its fields fit the `init` of `fetch`. */
export type WebPushRequest = ApiRequest<Uint8Array<ArrayBuffer>> & { readonly method: "POST"; readonly body: Uint8Array<ArrayBuffer>; readonly redirect: "manual" };

/** The part of `fetch` that a send uses. `globalThis.fetch` fits this type. */
export type WebPushFetch = ApiFetchOf<Uint8Array<ArrayBuffer>>;

/** A message that the push service took. The device can get it later. */
export interface WebPushSent {
  readonly ok: true;
  readonly status: number;
}

/**
 * The kind of a failure.
 * - `network`: the request did not reach the push service, or no answer came.
 * - `timeout`: no answer came in the time limit.
 * - `gone`: the subscription does not exist (404 or 410). Delete it.
 * - `auth`: the push service refused the signature or its key (401 or 403).
 * - `too-large`: the message is too large for the push service (413).
 * - `throttled`: too many messages (429). Send again after `retryAfterMs`.
 * - `server`: the push service had an error (5xx). The same message can go again after `retryAfterMs`.
 * - `refused`: a different status. The same message fails again.
 */
export type WebPushFailureKind = "network" | "timeout" | "gone" | "auth" | "too-large" | "throttled" | "server" | "refused";

/** A send that failed. */
export interface WebPushFailure {
  readonly ok: false;
  readonly kind: WebPushFailureKind;
  /** The HTTP status. A failure with no answer has no status. */
  readonly status?: number;
  /** The wait before the next send of the same message. Only the kinds that can pass have a wait. */
  readonly retryAfterMs?: number;
}

/**
 * This function gives the POST of one message: the encrypted body, the signature and the headers of RFC 8030.
 *
 * @throws RangeError when the endpoint has no `https`, or when the topic or the time to live has a wrong form.
 */
export function webPushRequest(message: WebPushMessage, sender: WebPushSender, nowMs: number = Date.now()): WebPushRequest {
  const { subscription, data, ttlMs, urgency, topic } = message;
  if (!URL.canParse(subscription.endpoint) || new URL(subscription.endpoint).protocol !== "https:") throw new RangeError("The endpoint of the subscription is not an https address.");
  if (!Number.isFinite(ttlMs) || ttlMs < 0) throw new RangeError("The time to live of a push message is zero or more.");
  if (topic !== undefined && !/^[\w-]{1,32}$/u.test(topic)) throw new RangeError("The topic has 1 to 32 characters of base64url.");
  return {
    url: subscription.endpoint,
    method: "POST",
    headers: {
      authorization: vapidAuthorization(subscription.endpoint, sender.keys, sender.subject, nowMs),
      "content-type": "application/octet-stream",
      "content-encoding": "aes128gcm",
      ttl: String(Math.floor(ttlMs / 1000)),
      ...(urgency === undefined ? {} : { urgency }),
      ...(topic === undefined ? {} : { topic }),
    },
    body: encryptPush(typeof data === "string" ? Buffer.from(data) : data, subscription),
    redirect: "manual",
  };
}

/** This function sorts the response of a push service. `nowMs` reads a `Retry-After` header that is a date. */
export function extractWebPushSent(response: ApiResponse, nowMs: number = Date.now()): WebPushSent | WebPushFailure {
  const { status } = response;
  if (status >= 200 && status < 300) return { ok: true, status };
  if (status === 404 || status === 410) return { ok: false, kind: "gone", status };
  if (status === 401 || status === 403) return { ok: false, kind: "auth", status };
  if (status === 413) return { ok: false, kind: "too-large", status };
  if (status !== 429 && status < 500) return { ok: false, kind: "refused", status };
  const wait = Math.max(retryAfterMs(response.headers?.get("retry-after"), nowMs) ?? 0, WEB_PUSH_MIN_WAIT_MS);
  return { ok: false, kind: status === 429 ? "throttled" : "server", status, retryAfterMs: wait };
}

/** The options of `sendWebPush`. */
export interface SendWebPushOptions {
  /** The time limit, in milliseconds. The default is `WEB_PUSH_TIMEOUT_MS`. */
  readonly timeoutMs?: number | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly now?: (() => number) | undefined;
}

/**
 * This function sends one message one time through the fetch, and sorts the response. The send is a client span with the host of
 * the push service and the status. It throws the error of `webPushRequest` for a wrong input, and the reason of `signal`.
 */
export async function sendWebPush(fetch: WebPushFetch, message: WebPushMessage, sender: WebPushSender, options: SendWebPushOptions = {}): Promise<WebPushSent | WebPushFailure> {
  const { timeoutMs = WEB_PUSH_TIMEOUT_MS, signal, now = Date.now } = options;
  const request = webPushRequest(message, sender, now());
  const attributes = { "http.request.method": "POST", "server.address": new URL(request.url).hostname };
  return trace.getTracer("@procedures/notify").startActiveSpan("web push send", { kind: SpanKind.CLIENT, attributes }, async (span) => {
    try {
      const result = await callApi<WebPushSent, WebPushFailure, Uint8Array<ArrayBuffer>>(
        fetch,
        request,
        (response) => extractWebPushSent(response, now()),
        { timeoutMs, signal },
        (kind) => ({ ok: false, kind, retryAfterMs: WEB_PUSH_MIN_WAIT_MS }),
      );
      if (result.status !== undefined) span.setAttribute("http.response.status_code", result.status);
      if (!result.ok) {
        span.setAttribute("error.type", result.kind);
        span.setStatus({ code: SpanStatusCode.ERROR });
      }
      return result;
    } catch (error) {
      span.setAttribute("error.type", "aborted");
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
