import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { notifyModule } from "./module.js";
import { WEB_PUSH_KEY_ENV } from "./web-push-procedures.js";
import { newPushKeys, PUSH_PLAINTEXT_MAX } from "./web-push.js";

const registry = createRegistry(notifyModule);
const sender = newPushKeys();
const receiver = newPushKeys();
const input = {
  endpoint: "https://push.example/a-secret-path",
  p256dh: receiver.publicKey,
  auth: Buffer.alloc(16, 7).toString("base64url"),
  data: JSON.stringify({ title: "Build done" }),
  subject: "mailto:operator@example.com",
};

interface Sent {
  readonly url: string;
  readonly init: RequestInit & { readonly headers: Record<string, string> };
}
const sent: Sent[] = [];
let status = 201;

beforeEach(() => {
  sent.length = 0;
  status = 201;
  vi.stubEnv("WEB_PUSH_PRIVATE_KEY", sender.privateKey);
  vi.stubGlobal("fetch", async (url: string, init: Sent["init"]) => {
    sent.push({ url, init });
    return new Response(null, { status });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const send = async (extra: Record<string, unknown> = {}): Promise<unknown> => outputValue(await invokePath(["notify", "web-push", "send"], { ...input, ...extra }, { registry }));

describe("notify.web-push.send", () => {
  it("sends one encrypted message that the key of the variable signed", async () => {
    expect(await send({ urgency: "high", topic: "build" })).toEqual({ ok: true, status: 201 });
    expect(sent).toHaveLength(1);
    const { url, init } = sent[0]!;
    expect([url, init.method, init.redirect]).toEqual([input.endpoint, "POST", "manual"]);
    expect(init.headers).toMatchObject({ ttl: "86400", urgency: "high", topic: "build", "content-encoding": "aes128gcm" });
    // The public key of the header is the one of the private key, so the browser that subscribed with it takes the message.
    expect(init.headers["authorization"]).toMatch(new RegExp(`^vapid t=.+, k=${sender.publicKey}$`));
    expect(Buffer.from(init.body as Uint8Array).includes("Build done")).toBe(false);
  });

  it("gives a refusal of the push service as a value: a dead subscription is gone", async () => {
    status = 410;
    expect(await send()).toEqual({ ok: false, kind: "gone", status: 410 });
  });

  it("asks for the variable when it has no key, and does not print its value", async () => {
    vi.stubEnv("WEB_PUSH_PRIVATE_KEY", "not-a-key-value");
    const error = await send().catch((reason: unknown) => reason as Error);
    expect(String(error)).toMatch(/Set the environment variable WEB_PUSH_PRIVATE_KEY/);
    expect(String(error)).not.toContain("not-a-key-value");
    vi.stubEnv("VAPID_KEY_2", sender.privateKey);
    expect(await send({ privateKeyEnv: "VAPID_KEY_2" })).toEqual({ ok: true, status: 201 });
    expect(sent).toHaveLength(1);
  });

  it("refuses each wrong input before a send, and no variable of another service", async () => {
    const wrong = [
      { endpoint: "http://push.example/a" },
      { endpoint: "push" },
      { p256dh: "AAAA" },
      { auth: "AAAA" },
      { data: "é".repeat(PUSH_PLAINTEXT_MAX / 2 + 1) },
      { subject: "operator" },
      { topic: "a b" },
      { ttlMs: -1 },
      { privateKeyEnv: "GITHUB_TOKEN" },
    ];
    for (const extra of wrong) await expect(send(extra), JSON.stringify(extra).slice(0, 60)).rejects.toThrow();
    expect(sent).toEqual([]);
    expect(["WEB_PUSH_PRIVATE_KEY", "VAPID_KEY", "GITHUB_TOKEN", "MY_VAPID_KEY"].map((name) => WEB_PUSH_KEY_ENV.test(name))).toEqual([true, true, false, false]);
  });
});
