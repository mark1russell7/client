import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import * as fc from "fast-check";
import deliver, { alertCallsOf, alertTagOf, type AlertContactPoint, type AlertNotice } from "./alert-delivery.js";
import { setSmtpClientFactory } from "./email-procedures.js";

const USER = "u".repeat(30);
const TOKEN = "a".repeat(30);

const noticeOf = (msgType: AlertNotice["cap"]["msgType"], severity: AlertNotice["cap"]["severity"], more: Partial<AlertNotice> = {}): AlertNotice => ({
  atMs: Date.UTC(2026, 0, 2, 3, 4, 5),
  rule: "errors",
  instance: "service=shop,zone=a",
  labels: { service: "shop" },
  cap: { msgType, severity, headline: "Errors: firing, 12" },
  ...more,
});
const ntfy: AlertContactPoint = { name: "phone", kind: "ntfy", settings: { topic: "made-up-topic" } };
const pushover: AlertContactPoint = { name: "pager", kind: "pushover" };
const mail: AlertContactPoint = {
  name: "mail",
  kind: "email",
  settings: { host: "smtp.example.org", user: "me", from: "a@example.org", to: "b@example.org, c@example.org", passwordEnv: "SMTP_TEST" },
};

/** This function replaces the global fetch, and gives the requests that it got. */
function requests(reply: (url: string) => Response): { url: string; init: RequestInit }[] {
  const seen: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit = {}) => {
    seen.push({ url: String(url), init });
    return reply(String(url));
  });
  return seen;
}
const accepted = (): Response => Response.json({ status: 1, request: "r1", receipt: "r".repeat(30) });

beforeEach(() => {
  vi.stubEnv("PUSHOVER_USER_KEY", USER);
  vi.stubEnv("PUSHOVER_APP_TOKEN", TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  setSmtpClientFactory(undefined);
});

describe("alertCallsOf", () => {
  it("maps each severity to a priority of ntfy and of Pushover", () => {
    const rows = (["extreme", "severe", "moderate", "minor", "unknown"] as const).map((severity) => [
      severity,
      alertCallsOf(noticeOf("alert", severity), ntfy)[0]?.input["priority"],
      alertCallsOf(noticeOf("alert", severity), pushover)[0]?.input["priority"],
    ]);
    expect(rows).toEqual([
      ["extreme", "max", 2],
      ["severe", "high", 1],
      ["moderate", "default", 0],
      ["minor", "low", -1],
      ["unknown", "default", 0],
    ]);
  });

  it("puts the headline, the labels, the rule and the time in the message", () => {
    expect(alertCallsOf(noticeOf("alert", "severe"), ntfy)).toEqual([
      {
        path: ["notify", "send"],
        input: {
          topic: "made-up-topic",
          title: "Errors: firing, 12",
          message: "service: shop\nrule: errors\ntime: 2026-01-02T03:04:05.000Z",
          priority: "high",
          tags: ["warning"],
        },
      },
    ]);
  });

  it("stops the repeats of an extreme instance at its end, with the tag of its send", () => {
    const [start] = alertCallsOf(noticeOf("alert", "extreme"), pushover);
    const end = alertCallsOf(noticeOf("cancel", "extreme"), pushover);
    expect(start?.input).toMatchObject({ retryMs: 60_000, expireMs: 3_600_000, tags: [alertTagOf(noticeOf("alert", "extreme"))] });
    expect(end.map(({ path }) => path.join("."))).toEqual(["notify.pushover.cancel", "notify.pushover.send"]);
    expect(end[0]?.input["tag"]).toBe((start?.input["tags"] as string[])[0]);
    expect(end[1]?.input["priority"]).toBe(0);
    expect(alertCallsOf(noticeOf("cancel", "severe"), pushover)).toHaveLength(1);
  });

  it("gives each instance its own tag, with no comma", () => {
    expect(alertTagOf({ rule: "a", instance: "b,c" })).not.toBe(alertTagOf({ rule: "a,b", instance: "c" }));
    expect(alertTagOf({ rule: "a", instance: "b,c" })).toMatch(/^alert-[0-9a-f]{32}$/);
  });

  it("refuses an unknown kind, an unknown setting and a missing setting", () => {
    const notice = noticeOf("alert", "severe");
    expect(() => alertCallsOf(notice, { name: "x", kind: "pigeon" })).toThrow('has the kind "pigeon". The kinds are ntfy, pushover, email.');
    expect(() => alertCallsOf(notice, { ...pushover, settings: { token: "secret" } })).toThrow("the unknown settings token.");
    expect(() => alertCallsOf(notice, { ...ntfy, settings: { topic: " " } })).toThrow("needs the settings topic.");
  });

  it("keeps each text in the limit of its service", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 600 }), fc.string({ unit: "grapheme", maxLength: 6000 }), (headline, label) => {
        const notice = noticeOf("alert", "severe", { labels: { label }, cap: { msgType: "alert", severity: "severe", headline } });
        const [push] = alertCallsOf(notice, pushover);
        const [topic] = alertCallsOf(notice, ntfy);
        expect([...(push?.input["title"] as string)].length).toBeLessThanOrEqual(250);
        expect([...(push?.input["message"] as string)].length).toBeLessThanOrEqual(1024);
        expect((topic?.input["title"] as string).length).toBeLessThanOrEqual(250);
        expect((topic?.input["message"] as string).length).toBeLessThanOrEqual(4096);
      }),
      { seed: 1, numRuns: 100 },
    );
  });
});

describe("deliverAlert", () => {
  it("sends a notice to an ntfy topic, with the token of the named variable", async () => {
    vi.stubEnv("NTFY_TEST", "tk_madeup");
    const seen = requests(() => new Response("{}"));
    await deliver(noticeOf("alert", "extreme"), {
      contactPoint: { ...ntfy, settings: { topic: "t1", server: "https://ntfy.example.org", tokenEnv: "NTFY_TEST" } },
    });
    expect(seen.map(({ url }) => url)).toEqual(["https://ntfy.example.org/t1"]);
    expect(seen[0]?.init.headers).toMatchObject({ title: "Errors: firing, 12", priority: "max", authorization: "Bearer tk_madeup" });
  });

  it("sends an emergency message, then stops it and tells the end", async () => {
    const seen = requests(accepted);
    await deliver(noticeOf("alert", "extreme"), { contactPoint: pushover });
    await deliver(noticeOf("cancel", "extreme"), { contactPoint: pushover });
    const tag = alertTagOf(noticeOf("alert", "extreme"));
    expect(seen.map(({ url }) => new URL(url).pathname)).toEqual(["/1/messages.json", `/1/receipts/cancel_by_tag/${tag}.json`, "/1/messages.json"]);
  });

  it("tells the end also when the cancel fails, and then throws the reason", async () => {
    const seen = requests((url) => (url.includes("cancel_by_tag") ? Response.json({ status: 0, errors: ["no such tag"] }, { status: 400 }) : accepted()));
    await expect(deliver(noticeOf("cancel", "extreme"), { contactPoint: pushover })).rejects.toThrow(
      /contact point "pager" failed\. notify\.pushover\.cancel: refused: no such tag/,
    );
    expect(seen).toHaveLength(2);
  });

  it("throws the reason of an HTTP error, of an input that the procedure refuses, and of a missing variable", async () => {
    const seen = requests(() => new Response("no", { status: 429 }));
    await expect(deliver(noticeOf("alert", "severe"), { contactPoint: ntfy })).rejects.toThrow(/notify\.send: .*HTTP 429/);
    await expect(deliver(noticeOf("alert", "severe"), { contactPoint: { ...ntfy, settings: { topic: "t", tokenEnv: "GITHUB_TOKEN" } } })).rejects.toThrow(
      /starts with NTFY_ or NOTIFY_/,
    );
    vi.stubEnv("PUSHOVER_APP_TOKEN", "");
    await expect(deliver(noticeOf("alert", "severe"), { contactPoint: pushover })).rejects.toThrow("Set the environment variable PUSHOVER_APP_TOKEN");
    expect(seen).toHaveLength(1);
  });

  it("sends an email to each address, and throws the reason of a refusal", async () => {
    vi.stubEnv("SMTP_TEST", "pw");
    const sent: unknown[] = [];
    let refuse = false;
    setSmtpClientFactory((() => ({
      sendMail: async (message: unknown) => {
        if (refuse) throw Object.assign(new Error("Invalid login"), { code: "EAUTH", responseCode: 535 });
        sent.push(message);
        return { accepted: ["b@example.org", "c@example.org"], rejected: [], response: "250 OK", messageId: "<1>" };
      },
      close: () => undefined,
    })) as unknown as Parameters<typeof setSmtpClientFactory>[0]);
    await deliver(noticeOf("alert", "severe"), { contactPoint: mail });
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).toContain("c@example.org");
    refuse = true;
    await expect(deliver(noticeOf("alert", "severe"), { contactPoint: mail })).rejects.toThrow(/notify\.email\.send: auth: /);
  });

  it("stops at the signal of the sink", async () => {
    const seen = requests(accepted);
    const signal = AbortSignal.abort(new Error("the time limit"));
    await expect(deliver(noticeOf("cancel", "extreme"), { contactPoint: pushover, signal })).rejects.toThrow("the time limit");
    expect(seen).toHaveLength(0);
  });
});

describe("the telemetry of a delivery", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a span for each call, with no topic and no label value", async () => {
    requests(accepted);
    await deliver(noticeOf("alert", "severe", { labels: { service: "s3cr3t-label" } }), {
      contactPoint: { ...ntfy, settings: { topic: "s3cr3t-topic" } },
    });
    const spans = await capture.spans();
    expect(spans.map((span) => [span.name, SpanKind[span.kind]])).toContainEqual(["notify.send", "CLIENT"]);
    for (const { name, attributes, events, status } of spans) expect(JSON.stringify({ name, attributes, events, status })).not.toContain("s3cr3t");
  });
});
