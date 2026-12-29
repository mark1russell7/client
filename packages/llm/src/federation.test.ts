/**
 * The federation credential, with a fake metadata server and a fake API. No test reaches the network.
 */
import { SpanKind } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { outputItems } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { message, setup, streamResponse, sseBody, text, textStreamEvents, type FakeAnswer } from "../test/fakes.js";
import { federatedCredential, federationRuleFromEnv, googleIdentityToken, type FederationOptions } from "./federation.js";
import type { LlmCompleteOutput } from "./types.js";

const RULE = { federationRuleId: "fdrl_1", organizationId: "org-1" };

/** The value of a token answer of the API. */
const granted = (token: string, expires_in = 600): Response => Response.json({ access_token: token, token_type: "Bearer", expires_in });

/** The error answer of the API for a status. */
const refused = (status: number, detail = "no"): Response => Response.json({ type: "error", error: { type: "some_error", message: detail } }, { status });

/**
 * A credential with a fake exchange. Each identity token has its number, `jwt.1.x`, and `answers` gives the answers of the
 * exchanges. Without an answer, the exchange gives the token `access-<number>`.
 */
function federation(answers: Array<Response | Error> = [], options: Partial<FederationOptions> = {}) {
  const bodies: Array<Record<string, unknown>> = [];
  const urls: string[] = [];
  const clock = { now: 0 };
  let identities = 0;
  const credential = federatedCredential({
    ...RULE,
    identityToken: async () => `jwt.${++identities}.x`,
    now: () => clock.now,
    fetch: async (url, init) => {
      urls.push(url);
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      const next = answers.shift() ?? granted(`access-${bodies.length}`);
      if (next instanceof Error) throw next;
      return next;
    },
    ...options,
  });
  return { credential, bodies, urls, clock };
}

const complete = (answers: FakeAnswer[], fake: ReturnType<typeof federation>) => {
  const host = setup(answers, { credential: fake.credential, env: {} });
  return { ...host, run: (input: object = {}) => host.call<LlmCompleteOutput>("llm.complete", { prompt: "hello", ...input }) };
};

describe("a module with a federated credential", () => {
  it("sends the access token as a bearer token, with no API key in the environment", async () => {
    const fake = federation();
    const { run, sent } = complete([], fake);
    expect((await run()).text).toBe("ok");
    expect(sent[0]?.headers).toMatchObject({ authorization: "Bearer access-1", "anthropic-version": "2023-06-01" });
    expect(sent[0]?.headers).not.toHaveProperty("x-api-key");
    expect(fake.urls).toEqual(["https://api.anthropic.com/v1/oauth/token"]);
    expect(fake.bodies).toEqual([
      { grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: "jwt.1.x", federation_rule_id: "fdrl_1", organization_id: "org-1" },
    ]);
  });

  it("keeps the token until one minute before its end, then exchanges a new identity token", async () => {
    const fake = federation();
    const { run, sent } = complete([], fake);
    await run();
    fake.clock.now = 539_999;
    await run();
    expect(fake.bodies).toHaveLength(1);
    fake.clock.now = 540_000;
    await run();
    expect(fake.bodies.map((body) => body["assertion"])).toEqual(["jwt.1.x", "jwt.2.x"]);
    expect(sent.map((request) => request.headers["authorization"])).toEqual(["Bearer access-1", "Bearer access-1", "Bearer access-2"]);
  });

  it("shares one exchange between the calls that wait at one time", async () => {
    const fake = federation();
    const { run } = complete([], fake);
    await Promise.all([run(), run(), run()]);
    expect(fake.bodies).toHaveLength(1);
  });

  it("gets a new token one time after a 401, and gives a second 401 to the caller", async () => {
    const fake = federation();
    const passes = complete([refused(401), message([text("again")])], fake);
    expect((await passes.run()).text).toBe("again");
    expect(passes.sent.map((request) => request.headers["authorization"])).toEqual(["Bearer access-1", "Bearer access-2"]);
    const fails = complete([refused(401), refused(401, "bad token access-3")], fake);
    await expect(fails.run()).rejects.toMatchObject({ code: "API_ERROR", status: 401, message: "llm: the API answered 401: some_error: bad token [key]" });
    expect(fails.sent).toHaveLength(2);
  });

  it("sends a stream with the token", async () => {
    const { invoke, sent } = setup([streamResponse([sseBody(textStreamEvents())])], { credential: federation().credential, env: {} });
    let last: unknown;
    for await (const item of outputItems(await invoke("llm.stream", { prompt: "hello" }, {}))) last = item;
    expect(last).toMatchObject({ type: "stop", text: "Hello, world" });
    expect(sent[0]?.headers["authorization"]).toBe("Bearer access-1");
  });

  it("tries a failed exchange again with a new identity token", async () => {
    const fake = federation([refused(529), new Error("reset, jwt.2.x")]);
    const { run } = complete([], fake);
    expect((await run({ retries: 2 })).text).toBe("ok");
    expect(fake.bodies.map((body) => body["assertion"])).toEqual(["jwt.1.x", "jwt.2.x", "jwt.3.x"]);
  });

  it("does not stop the exchange of the other calls when one caller aborts", async () => {
    let open = (): void => undefined;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const fake = federation([], { identityToken: async () => gate.then(() => "jwt.1.x") });
    const { call, run } = complete([], fake);
    const stop = new AbortController();
    const first = call("llm.complete", { prompt: "hello" }, { signal: stop.signal });
    const second = run();
    stop.abort();
    await expect(first).rejects.toMatchObject({ code: "ABORTED" });
    open();
    expect((await second).text).toBe("ok");
    expect(fake.bodies).toHaveLength(1);
  });
});

describe("federatedCredential", () => {
  const get = (fake: ReturnType<typeof federation>) => fake.credential.get(new AbortController().signal);

  it("sends the service account and the workspace of the rule", async () => {
    const fake = federation([], { serviceAccountId: "svac_1", workspaceId: "wrkspc_1", baseUrl: "https://api.example/" });
    await get(fake);
    expect(fake.bodies[0]).toMatchObject({ service_account_id: "svac_1", workspace_id: "wrkspc_1" });
    expect(fake.urls).toEqual(["https://api.example/v1/oauth/token"]);
  });

  it.each([
    ["a refusal", refused(401, "Authentication failed for jwt.1.x"), { code: "API_ERROR", status: 401, retryable: false, message: "llm: the token exchange answered 401: some_error: Authentication failed for [key]" }],
    ["a rate limit", refused(429), { code: "API_ERROR", status: 429, retryable: true }],
    ["a failed connection", new Error("reset, jwt.1.x"), { code: "CONNECTION", retryable: true, message: "llm: the connection to the token exchange failed: reset, [key]" }],
    ["an answer with no token", Response.json({}), { code: "BAD_RESPONSE", retryable: false }],
  ])("gives a typed error for %s, with no identity token in the message", async (_name, answer, expected) => {
    await expect(get(federation([answer]))).rejects.toMatchObject(expected);
  });

  it("refuses a base URL with no TLS and an empty rule", () => {
    expect(() => federation([], { baseUrl: "http://api.example" })).toThrow(TypeError);
    expect(() => federation([], { organizationId: "" })).toThrow(TypeError);
  });

  it("gives a span and a duration for each exchange, with no token in an attribute", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const fake = federation([refused(401), granted("access-9")]);
      await expect(get(fake)).rejects.toThrow();
      await get(fake);
      const spans = await capture.spans();
      expect(spans.map((span) => [span.name, span.kind, span.attributes])).toEqual([
        ["llm.token.exchange", SpanKind.CLIENT, { "server.address": "api.anthropic.com", "error.type": "API_ERROR" }],
        // The token store of polite-crawler has its own span for each grant
        ["polite_crawler.token", SpanKind.INTERNAL, { "polite_crawler.token.reason": "first", "error.type": "API_ERROR" }],
        ["llm.token.exchange", SpanKind.CLIENT, { "server.address": "api.anthropic.com" }],
        ["polite_crawler.token", SpanKind.INTERNAL, { "polite_crawler.token.reason": "first", "polite_crawler.token.life_ms": expect.any(Number) }],
      ]);
      const points = (await capture.metricPoints()).filter((point) => point.name === "llm.token.exchange.duration");
      expect(points).toHaveLength(2);
      expect(JSON.stringify([spans.map((span) => [span.attributes, span.events]), points])).not.toMatch(/access-9|jwt\./);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});

describe("googleIdentityToken", () => {
  const signal = new AbortController().signal;

  it("asks the metadata server for a full token of the audience", async () => {
    const calls: Array<[string, RequestInit["headers"]]> = [];
    const read = googleIdentityToken({ fetch: async (url, init) => (calls.push([url, init.headers]), new Response("aaa.bbb.ccc\n")) });
    expect(await read(signal)).toBe("aaa.bbb.ccc");
    expect(calls).toEqual([
      ["http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=https%3A%2F%2Fapi.anthropic.com&format=full", { "metadata-flavor": "Google" }],
    ]);
  });

  it.each([
    ["a host with no metadata server", async () => Promise.reject(new Error("ENOTFOUND")), { code: "CONNECTION", retryable: true }],
    ["a machine with no service account", async () => new Response("Not Found", { status: 404 }), { code: "API_ERROR", status: 404 }],
    ["an answer that is not a token", async () => new Response("<html>secret</html>"), { code: "BAD_RESPONSE", message: "llm: the answer of the metadata server is not an identity token" }],
  ])("gives a typed error for %s", async (_name, fetch, expected) => {
    await expect(googleIdentityToken({ fetch })(signal)).rejects.toMatchObject(expected);
  });
});

describe("federationRuleFromEnv", () => {
  it("reads the standard variables", () => {
    const env = { ANTHROPIC_FEDERATION_RULE_ID: " fdrl_1 ", ANTHROPIC_ORGANIZATION_ID: "org-1", ANTHROPIC_WORKSPACE_ID: "wrkspc_1", ANTHROPIC_SERVICE_ACCOUNT_ID: "" };
    expect(federationRuleFromEnv(env)).toEqual({ ...RULE, workspaceId: "wrkspc_1", serviceAccountId: undefined });
  });

  it("gives undefined with no rule, and names the missing organization", () => {
    expect(federationRuleFromEnv({ ANTHROPIC_ORGANIZATION_ID: "org-1" })).toBeUndefined();
    expect(() => federationRuleFromEnv({ ANTHROPIC_FEDERATION_RULE_ID: "fdrl_1" })).toThrow(/ANTHROPIC_ORGANIZATION_ID/);
  });
});
