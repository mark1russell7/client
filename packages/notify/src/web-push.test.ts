import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from "node:crypto";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  encryptPush,
  extractWebPushSent,
  fullPrivateKey,
  isAuthSecret,
  isPublicKey,
  newPushKeys,
  PUSH_PLAINTEXT_MAX,
  pushKeysOf,
  sendWebPush,
  vapidAuthorization,
  WEB_PUSH_MIN_WAIT_MS,
  webPushRequest,
  type PushKeys,
  type WebPushFetch,
  type WebPushMessage,
} from "./web-push.js";

const bytes = (text: string): Buffer => Buffer.from(text, "base64url");

// The values of RFC 8291, Appendix A.
const RFC = {
  plaintext: "V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  body: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

/** This function decrypts a body as a receiver does, from the keys of the subscription only. */
function receive(body: Buffer, uaPrivate: string, uaPublic: string, auth: string): Buffer {
  const salt = body.subarray(0, 16);
  const size = body.readUInt32BE(16);
  const idlen = body[20]!;
  const asPublic = body.subarray(21, 21 + idlen);
  const record = body.subarray(21 + idlen);
  expect(size).toBe(4096);
  expect(idlen).toBe(65);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(bytes(uaPrivate));
  const shared = ecdh.computeSecret(asPublic);
  const ikm = Buffer.from(hkdfSync("sha256", shared, bytes(auth), Buffer.concat([Buffer.from("WebPush: info\0"), bytes(uaPublic), asPublic]), 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const decipher = createDecipheriv("aes-128-gcm", key, nonce);
  decipher.setAuthTag(record.subarray(record.length - 16));
  const padded = Buffer.concat([decipher.update(record.subarray(0, record.length - 16)), decipher.final()]);
  expect(padded[padded.length - 1]).toBe(2);
  return padded.subarray(0, padded.length - 1);
}

describe("the forms of the keys", () => {
  it("tells the auth secret of a subscription from a text of another size or alphabet", () => {
    expect(isAuthSecret(RFC.auth)).toBe(true);
    for (const wrong of ["", RFC.salt.slice(2), RFC.uaPublic, `${RFC.auth.slice(0, -1)}!`]) expect(isAuthSecret(wrong), wrong).toBe(false);
  });

  it("gives the pair of a private key of RFC 8291, and nothing for a text that is not a key", () => {
    expect(pushKeysOf(RFC.asPrivate)).toEqual({ publicKey: RFC.asPublic, privateKey: RFC.asPrivate });
    const zero = Buffer.alloc(32).toString("base64url");
    const large = Buffer.alloc(32, 255).toString("base64url");
    for (const wrong of ["", "a key", RFC.auth, RFC.asPublic, zero, large]) expect(pushKeysOf(wrong), wrong).toBeUndefined();
  });
});

describe("encryptPush", () => {
  it("gives the body of RFC 8291, Appendix A", () => {
    const body = encryptPush(bytes(RFC.plaintext), { p256dh: RFC.uaPublic, auth: RFC.auth }, { salt: bytes(RFC.salt), sender: { publicKey: RFC.asPublic, privateKey: RFC.asPrivate } });
    expect(body.toString("base64url")).toBe(RFC.body);
  });

  it("gives a body that a receiver decrypts, with a new salt and sender key for each message", () => {
    const ua = newPushKeys();
    const auth = Buffer.alloc(16, 7).toString("base64url");
    const text = Buffer.from(JSON.stringify({ id: "m1", title: "A title", body: "a text" }));
    const one = encryptPush(text, { p256dh: ua.publicKey, auth });
    const two = encryptPush(text, { p256dh: ua.publicKey, auth });
    expect(receive(one, ua.privateKey, ua.publicKey, auth)).toEqual(text);
    expect(receive(two, ua.privateKey, ua.publicKey, auth)).toEqual(text);
    expect(one.subarray(0, 16).equals(two.subarray(0, 16))).toBe(false);
    expect(one.subarray(21, 86).equals(two.subarray(21, 86))).toBe(false);
  });

  it("refuses a body that does not fit the record, and bad keys of a subscription", () => {
    const ua = newPushKeys();
    const auth = Buffer.alloc(16, 7).toString("base64url");
    expect(() => encryptPush(Buffer.alloc(PUSH_PLAINTEXT_MAX + 1), { p256dh: ua.publicKey, auth })).toThrow(/at most 3993/);
    expect(encryptPush(Buffer.alloc(PUSH_PLAINTEXT_MAX), { p256dh: ua.publicKey, auth }).length).toBe(4096);
    expect(() => encryptPush(Buffer.alloc(1), { p256dh: "AAAA", auth })).toThrow(/not a P-256/);
    expect(() => encryptPush(Buffer.alloc(1), { p256dh: ua.publicKey, auth: "AAAA" })).toThrow(/16 bytes/);
  });
});

describe("vapidAuthorization", () => {
  const keys: PushKeys = newPushKeys();
  const NOW = 1_800_000_000_000;

  it("gives a token that the public key verifies, with the raw 64 byte signature of ES256", () => {
    const header = vapidAuthorization("https://web.push.apple.com/QHa1-secret-path?x=1", keys, "https://example.com/operator", NOW);
    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, head, claims, signature, k] = match!;
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(bytes(head!).toString())).toEqual({ typ: "JWT", alg: "ES256" });
    expect(JSON.parse(bytes(claims!).toString())).toEqual({ aud: "https://web.push.apple.com", exp: NOW / 1000 + 12 * 3600, sub: "https://example.com/operator" });
    expect(bytes(signature!).length).toBe(64);
    const raw = bytes(keys.publicKey);
    const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33, 65).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" }, bytes(signature!))).toBe(true);
  });

  it("gives a token whose audience has no path of the endpoint", () => {
    const header = vapidAuthorization("https://push.example/secret-path", keys, "https://example.com/operator", NOW);
    const claims = header.split(".")[1]!;
    expect(bytes(claims).toString()).not.toContain("secret-path");
  });
});

describe("fullPrivateKey", () => {
  it("puts back the leading zero bytes that Node removes", () => {
    const full = fullPrivateKey(Buffer.alloc(31, 7));
    expect(full.length).toBe(32);
    expect(full[0]).toBe(0);
    expect(full[1]).toBe(7);
  });

  it("does not change a key at the full size", () => {
    const key = Buffer.alloc(32, 9);
    expect(fullPrivateKey(key).equals(key)).toBe(true);
  });
});

describe("isPublicKey", () => {
  it("accepts only an uncompressed P-256 key", () => {
    expect(isPublicKey(newPushKeys().publicKey)).toBe(true);
    expect(isPublicKey(Buffer.alloc(65, 2).toString("base64url"))).toBe(false);
    expect(isPublicKey("AAAA")).toBe(false);
  });
});

describe("the request and the send", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    unregister = capture.register();
  });
  beforeEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  const NOW = 1_800_000_000_000;
  const ua = newPushKeys();
  const auth = Buffer.alloc(16, 7).toString("base64url");
  const sender = { keys: newPushKeys(), subject: "mailto:operator@example.com" };
  const message = (extra: Partial<WebPushMessage> = {}): WebPushMessage => ({ subscription: { endpoint: "https://push.example/secret-path", p256dh: ua.publicKey, auth }, data: "héllo", ttlMs: 90_500, ...extra });
  const answer = (status: number, headers: Readonly<Record<string, string>> = {}): Awaited<ReturnType<WebPushFetch>> => ({ status, text: async () => "", headers: { get: (name) => headers[name] ?? null } });

  it("posts the encrypted text with the headers of RFC 8030", () => {
    const request = webPushRequest(message({ urgency: "high", topic: "news_1" }), sender, NOW);
    expect(request).toMatchObject({ url: "https://push.example/secret-path", method: "POST", redirect: "manual" });
    expect(request.headers).toEqual({
      authorization: expect.stringMatching(/^vapid t=.+, k=.+$/) as unknown,
      "content-type": "application/octet-stream",
      "content-encoding": "aes128gcm",
      ttl: "90",
      urgency: "high",
      topic: "news_1",
    });
    expect(receive(Buffer.from(request.body), ua.privateKey, ua.publicKey, auth).toString("utf8")).toBe("héllo");
    expect(Object.keys(webPushRequest(message(), sender, NOW).headers)).not.toContain("topic");
  });

  it("refuses an endpoint with no https, a wrong topic and a wrong time to live, with no part of the endpoint in the error", () => {
    for (const endpoint of ["http://push.example/secret-path", "secret-path"]) {
      expect(() => webPushRequest(message({ subscription: { endpoint, p256dh: ua.publicKey, auth } }), sender)).toThrow(/^The endpoint of the subscription is not an https address\.$/);
    }
    for (const topic of ["", "a b", "x".repeat(33)]) expect(() => webPushRequest(message({ topic }), sender)).toThrow(RangeError);
    for (const ttlMs of [-1, Number.NaN]) expect(() => webPushRequest(message({ ttlMs }), sender)).toThrow(RangeError);
  });

  it("sorts each status of a push service", () => {
    const kinds = [201, 404, 410, 401, 403, 413, 400, 302].map((status) => extractWebPushSent({ status, text: "" }));
    expect(kinds.map((result) => (result.ok ? "ok" : result.kind))).toEqual(["ok", "gone", "gone", "auth", "auth", "too-large", "refused", "refused"]);
    const headers = { get: () => "60" };
    expect(extractWebPushSent({ status: 429, text: "", headers })).toEqual({ ok: false, kind: "throttled", status: 429, retryAfterMs: 60_000 });
    expect(extractWebPushSent({ status: 503, text: "" })).toEqual({ ok: false, kind: "server", status: 503, retryAfterMs: WEB_PUSH_MIN_WAIT_MS });
  });

  it("sends one time, and its span has the host and the status but no secret", async () => {
    const calls: string[] = [];
    const take = (status: number): WebPushFetch => async (url) => {
      calls.push(url);
      return answer(status);
    };
    expect(await sendWebPush(take(201), message(), sender)).toEqual({ ok: true, status: 201 });
    expect(await sendWebPush(take(410), message(), sender)).toEqual({ ok: false, kind: "gone", status: 410 });
    expect(calls).toHaveLength(2);
    const spans = await capture.spans();
    expect(spans.map(({ name, attributes, status }) => [name, attributes, status.code])).toEqual([
      ["web push send", { "http.request.method": "POST", "server.address": "push.example", "http.response.status_code": 201 }, 0],
      ["web push send", { "http.request.method": "POST", "server.address": "push.example", "http.response.status_code": 410, "error.type": "gone" }, 2],
    ]);
    const text = JSON.stringify(spans.map(({ attributes, events, status }) => [attributes, events, status]));
    for (const secret of ["secret-path", auth, ua.publicKey, sender.keys.privateKey]) expect(text).not.toContain(secret);
  });

  it("gives a failure with a wait when no answer comes, and throws the reason of the abort", async () => {
    const closed: WebPushFetch = async () => Promise.reject(new TypeError("fetch failed"));
    expect(await sendWebPush(closed, message(), sender)).toEqual({ ok: false, kind: "network", retryAfterMs: WEB_PUSH_MIN_WAIT_MS });
    const silent: WebPushFetch = (_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error)));
    expect(await sendWebPush(silent, message(), sender, { timeoutMs: 5 })).toEqual({ ok: false, kind: "timeout", retryAfterMs: WEB_PUSH_MIN_WAIT_MS });
    const stop = new AbortController();
    const sent = sendWebPush(silent, message(), sender, { signal: stop.signal });
    stop.abort(new Error("stop"));
    await expect(sent).rejects.toThrow("stop");
    expect((await capture.spans()).map(({ attributes }) => attributes["error.type"])).toEqual(["network", "timeout", "aborted"]);
  });
});
