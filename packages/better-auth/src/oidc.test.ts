/**
 * The single sign-on, end to end: a small OpenID Connect provider on localhost with a real key, and the
 * real Better Auth server on its memory adapter.
 */
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { betterAuthConfig, OIDC_PROVIDER, type BetterAuthConfig } from "./index.js";
import { betterAuthOptions } from "./options.js";

const APP = "http://localhost:9091";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
const b64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");
function jwtOf(claims: Record<string, unknown>, key: KeyObject): string {
  const text = `${b64({ alg: "RS256", kid: "k1", typ: "JWT" })}.${b64(claims)}`;
  return `${text}.${sign("sha256", Buffer.from(text), key).toString("base64url")}`;
}

let provider: Server;
let issuer: string;
/** What the next ID token holds, over the good claims. */
let claims: Record<string, unknown>;
let key: KeyObject;
let nonce: string | undefined;
let challenge: string | undefined;
let up: boolean;
let tokenCalls: number;

beforeAll(async () => {
  provider = createServer((req, res) => {
    const json = (value: unknown, status = 200): void => void res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
    if (!up) return json({}, 503);
    if (req.url === "/.well-known/openid-configuration") {
      return json({
        issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/jwks`,
        id_token_signing_alg_values_supported: ["RS256"],
      });
    }
    if (req.url === "/jwks") return json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }] });
    let body = "";
    req.on("data", (part: Buffer) => (body += part.toString()));
    req.on("end", () => {
      tokenCalls++;
      const verifier = new URLSearchParams(body).get("code_verifier") ?? "";
      if (createHash("sha256").update(verifier).digest("base64url") !== challenge) return json({ error: "invalid_grant" }, 400);
      const now = Math.floor(Date.now() / 1000);
      const idToken = jwtOf({ iss: issuer, aud: "client", sub: "person-1", iat: now, exp: now + 60, nonce, email: "alice@example.com", name: "Alice", ...claims }, key);
      json({ access_token: "access", token_type: "Bearer", expires_in: 60, id_token: idToken });
    });
  });
  await new Promise<void>((resolve) => provider.listen(0, "localhost", resolve));
  issuer = `http://localhost:${(provider.address() as AddressInfo).port}`;
});
afterAll(() => void provider.close());
beforeEach(() => {
  claims = {};
  key = privateKey;
  up = true;
  tokenCalls = 0;
});

const ENV = { BETTER_AUTH_SECRET: "0123456789abcdef0123456789abcdef", AUTH_BASE_URL: APP };
const oidcEnv = (): Record<string, string> => ({ ...ENV, OIDC_ISSUER: issuer, OIDC_CLIENT_ID: "client", OIDC_CLIENT_SECRET: "secret", OIDC_EMAIL_DOMAINS: "example.com, Example.org" });
const configOf = (env: Record<string, string>): BetterAuthConfig | string => betterAuthConfig(env, { port: 9091, trustedOrigins: [APP] });

type Rows = Record<string, Record<string, unknown>[]>;

function app(env = oidcEnv()) {
  const config = configOf(env);
  if (typeof config === "string") throw new Error(config);
  const db: Rows = { user: [], session: [], account: [], verification: [], organization: [], member: [], invitation: [], passkey: [] };
  const auth = betterAuth({ ...betterAuthOptions(config, memoryAdapter(db)), logger: { disabled: true }, rateLimit: { enabled: false } });
  /** One sign-in of a browser: the page of the provider, then the callback. */
  async function signIn(): Promise<{ to: string; session: boolean }> {
    const start = await auth.handler(new Request(`${APP}/auth/sign-in/social`, {
      method: "POST", headers: { "content-type": "application/json", origin: APP }, body: JSON.stringify({ provider: OIDC_PROVIDER, callbackURL: `${APP}/home`, errorCallbackURL: `${APP}/refused` }),
    }));
    if (!start.ok) return { to: `HTTP ${start.status}`, session: false };
    const { url } = (await start.json()) as { url: string };
    const page = new URL(url);
    nonce = page.searchParams.get("nonce") ?? undefined;
    challenge = page.searchParams.get("code_challenge") ?? undefined;
    const cookie = start.headers.getSetCookie().map((one) => one.split(";")[0]).join("; ");
    const back = `${APP}/auth/callback/${OIDC_PROVIDER}?code=one&state=${page.searchParams.get("state")}`;
    const end = await auth.handler(new Request(back, { headers: { cookie } }));
    return { to: end.headers.get("location") ?? "", session: end.headers.getSetCookie().some((one) => /session_token=[^;]/.test(one)) };
  }
  return { db, signIn };
}

describe("the settings of the single sign-on", () => {
  it("needs each setting, an https issuer and real domains", () => {
    expect(configOf({ ...ENV })).not.toHaveProperty("oidc");
    expect(configOf(oidcEnv())).toMatchObject({ oidc: { issuer, clientId: "client", name: "SSO", emailDomains: ["example.com", "example.org"] } });
    const { OIDC_EMAIL_DOMAINS: _domains, ...noDomains } = oidcEnv();
    expect(configOf(noDomains)).toBe("The single sign-on also needs OIDC_EMAIL_DOMAINS");
    for (const bad of ["http://id.example.com", "id.example.com", "https://id.example.com/?a=1"]) expect(configOf({ ...oidcEnv(), OIDC_ISSUER: bad }), bad).toMatch(/OIDC_ISSUER/);
    for (const bad of ["*", "example", "@example.com", "example.com;evil.com", " , "]) expect(configOf({ ...oidcEnv(), OIDC_EMAIL_DOMAINS: bad }), bad).toMatch(/OIDC_EMAIL_DOMAINS/);
  });
});

describe("a sign-in with the single sign-on", () => {
  it("makes the person one time, and gives a session each time", async () => {
    const { db, signIn } = app();
    expect(await signIn()).toEqual({ to: `${APP}/home`, session: true });
    expect(await signIn()).toEqual({ to: `${APP}/home`, session: true });
    expect(db["user"]).toMatchObject([{ email: "alice@example.com", name: "Alice", emailVerified: true }]);
    expect(db["account"]).toMatchObject([{ providerId: OIDC_PROVIDER, accountId: "person-1" }]);
    expect(db["session"]).toHaveLength(2);
  });

  it("refuses an email outside the domains, for a new person and for the account of another person", async () => {
    const { db, signIn } = app();
    db["user"]!.push({ id: "owner", email: "owner@other.example", emailVerified: true, name: "Owner", createdAt: new Date(), updatedAt: new Date() });
    for (const email of ["owner@other.example", "eve@evil.com", "eve@sub.example.com", "eve@notexample.com", "eve@example.com.evil.com"]) {
      claims = { email, email_verified: true, sub: email };
      expect(await signIn(), email).toEqual({ to: expect.stringContaining("error=email_domain_not_allowed"), session: false });
    }
    expect(db["user"]).toHaveLength(1);
    expect(db["account"]).toEqual([]);
    expect(db["session"]).toEqual([]);
  });

  it("refuses a known person whose email left the domains", async () => {
    const { db, signIn } = app();
    await signIn();
    claims = { email: "alice@evil.com" };
    expect(await signIn()).toEqual({ to: expect.stringContaining("email_domain_not_allowed"), session: false });
    expect(db["user"]).toMatchObject([{ email: "alice@example.com" }]);
  });

  it("does not trust an email that the provider names as not verified", async () => {
    const { db, signIn } = app();
    db["user"]!.push({ id: "bob", email: "bob@example.com", emailVerified: true, name: "Bob", createdAt: new Date(), updatedAt: new Date() });
    claims = { email: "bob@example.com", email_verified: false, sub: "eve" };
    expect((await signIn()).session).toBe(false);
    expect(db["account"]).toEqual([]);
    claims = { email: "carol@example.com", email_verified: false, sub: "carol" };
    await signIn();
    expect(db["user"]!.find((user) => user["email"] === "carol@example.com")).toMatchObject({ emailVerified: false });
  });

  it("refuses an ID token of another key, another app, another issuer, another sign-in or another time", async () => {
    const { db, signIn } = app();
    const refused = async (): Promise<void> => expect((await signIn()).session).toBe(false);
    key = stranger;
    await refused();
    key = privateKey;
    for (const bad of [{ aud: "other-app" }, { iss: "https://evil.example" }, { nonce: "old" }, { exp: 1 }]) {
      claims = bad;
      await refused();
    }
    expect(tokenCalls).toBe(5);
    expect(db["user"]).toEqual([]);
  });

  it("gives an error while the provider is down, and signs in after that with no restart", async () => {
    up = false;
    const { signIn } = app();
    expect((await signIn()).session).toBe(false);
    up = true;
    expect(await signIn()).toEqual({ to: `${APP}/home`, session: true });
  });
});
