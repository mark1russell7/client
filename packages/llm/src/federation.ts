/**
 * Workload identity federation: a credential of the Anthropic API with no API key on the host.
 *
 * The host proves its identity with a token of its own cloud. The API exchanges that token for an access token with a short
 * life, and each request sends the access token as `authorization: Bearer`. The host keeps no secret: the ids of a federation
 * rule are not secrets.
 *
 * - `federatedCredential()` makes the credential. `createLlmModule({ credential })` uses it.
 * - `googleIdentityToken()` reads the identity token of a Google Cloud machine from its metadata server.
 * - The API accepts an identity token one time. Thus each exchange gets a new identity token.
 * - The calls that wait for a token at one time share one exchange, through the token store of `polite-crawler/api`.
 */
import { SpanKind } from "@opentelemetry/api";
import { readGrant, tokenStore, type Grant } from "polite-crawler/api";
import { apiError, DEFAULT_BASE_URL, readText, routeUrl, safeMessage, type EnvSource, type FetchFunction, type LlmCredential } from "./anthropic.js";
import { LlmError } from "./errors.js";
import { observed, TOKEN_EXCHANGE_DURATION_METRIC, TOKEN_EXCHANGE_SPAN } from "./local/telemetry.js";

/** The grant type of an exchange of an identity token, from RFC 7523. */
const JWT_BEARER = "urn:ietf:params:oauth:grant-type:jwt-bearer";

/** The route of the metadata server of Google Cloud that gives the identity token of the machine. */
const GOOGLE_IDENTITY_URL = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity";

/** The default time limit of one exchange, with the read of the identity token: 30 seconds. */
export const DEFAULT_EXCHANGE_TIMEOUT_MS = 30_000;

/** The form of a signed JSON Web Token: three parts in base64url. */
const JWT = /^[\w-]+\.[\w-]+\.[\w-]+$/;

/** A function that gives a new identity token of the host at each call. */
export type IdentityToken = (signal: AbortSignal) => Promise<string>;

/** The ids of a federation rule. No id is a secret. */
export interface FederationRule {
  /** The id of the rule that accepts the identity of the host. */
  readonly federationRuleId: string;
  /** The id of the organization of the rule. */
  readonly organizationId: string;
  /** The service account that the access token acts for. A rule with a fixed target does not need it. */
  readonly serviceAccountId?: string | undefined;
  /** The workspace of the access token. A rule for more than one workspace needs it. */
  readonly workspaceId?: string | undefined;
}

/** The options of `federatedCredential()`. */
export interface FederationOptions extends FederationRule {
  /** The function that gives the identity token. The API accepts each token one time, so each call gives a new one. */
  readonly identityToken: IdentityToken;
  /** The base URL of the API, with `https`. The default is `https://api.anthropic.com`. */
  readonly baseUrl?: string | undefined;
  /** The `fetch` of the exchange. The default is the global `fetch`. A test gives a fake one. */
  readonly fetch?: FetchFunction | undefined;
  /** The time limit of one exchange, in milliseconds. The default is 30 seconds. */
  readonly timeoutMs?: number | undefined;
  /** This function gives the time in milliseconds since the epoch. The default is the real clock. */
  readonly now?: (() => number) | undefined;
}

/** The options of `googleIdentityToken()`. */
export interface GoogleIdentityOptions {
  /** The audience of the token. The federation rule names the same audience. The default is `https://api.anthropic.com`. */
  readonly audience?: string | undefined;
  /** The `fetch` of the request. The default is the global `fetch`. A test gives a fake one. */
  readonly fetch?: FetchFunction | undefined;
}

const globalFetch: FetchFunction = (url, init) => globalThis.fetch(url, init);

/** This function sends a request. A failed connection gives a retryable `CONNECTION` error that names the server and holds no secret. */
async function answerOf(fetch: FetchFunction, url: string, init: RequestInit, server: string, secret = ""): Promise<Response> {
  try {
    return await fetch(url, { ...init, redirect: "error" });
  } catch (error) {
    throw new LlmError("CONNECTION", `llm: the connection to ${server} failed: ${safeMessage(error, secret)}`, { retryable: true });
  }
}

/**
 * This function gives the reader of the identity token of a Google Cloud machine. Each call asks the metadata server
 * of the machine for a new token. A host that is not a Google Cloud machine gets a `CONNECTION` error.
 */
export function googleIdentityToken(options: GoogleIdentityOptions = {}): IdentityToken {
  const fetch = options.fetch ?? globalFetch;
  const query = new URLSearchParams({ audience: options.audience ?? DEFAULT_BASE_URL, format: "full" });
  return async (signal) => {
    const response = await answerOf(fetch, `${GOOGLE_IDENTITY_URL}?${query}`, { headers: { "metadata-flavor": "Google" }, signal }, "the metadata server");
    const text = (await readText(response)).trim();
    if (!response.ok) throw apiError(response, text, "", "the metadata server");
    // The message does not hold the text: a part of a token is a secret too.
    if (!JWT.test(text)) throw new LlmError("BAD_RESPONSE", "llm: the answer of the metadata server is not an identity token");
    return text;
  };
}

/** The standard environment variables of the ids of a federation rule. */
const RULE_VARIABLES = {
  federationRuleId: "ANTHROPIC_FEDERATION_RULE_ID",
  organizationId: "ANTHROPIC_ORGANIZATION_ID",
  serviceAccountId: "ANTHROPIC_SERVICE_ACCOUNT_ID",
  workspaceId: "ANTHROPIC_WORKSPACE_ID",
} as const;

/**
 * This function reads the ids of a federation rule from the standard environment variables. It gives undefined when
 * `ANTHROPIC_FEDERATION_RULE_ID` has no value. A rule with no organization throws `NO_API_KEY` and names the variable.
 */
export function federationRuleFromEnv(env: EnvSource): FederationRule | undefined {
  const read = (field: keyof typeof RULE_VARIABLES): string | undefined => env[RULE_VARIABLES[field]]?.trim() || undefined;
  const federationRuleId = read("federationRuleId");
  if (federationRuleId === undefined) return undefined;
  const organizationId = read("organizationId");
  if (organizationId === undefined) throw new LlmError("NO_API_KEY", `llm: the environment variable ${RULE_VARIABLES.organizationId} has no organization id`);
  return { federationRuleId, organizationId, serviceAccountId: read("serviceAccountId"), workspaceId: read("workspaceId") };
}

/** This function waits for a promise until the signal aborts. The promise continues for the other calls that wait for it. */
function untilAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = (): void => reject(signal.reason);
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

/**
 * This function gives a credential that exchanges the identity token of the host for an access token of the API.
 * It keeps the access token until one minute before its end. A bad option throws a `TypeError` here.
 *
 * - A refused exchange is an `API_ERROR` with its status. The API gives the same 401 for each reason of a refusal.
 * - The abort of one call does not stop the exchange, because other calls can wait for the same token.
 *
 * ```ts
 * const credential = federatedCredential({ federationRuleId, organizationId, identityToken: googleIdentityToken() });
 * createRegistry(createLlmModule({ credential }));
 * ```
 */
export function federatedCredential(options: FederationOptions): LlmCredential {
  const { fetch = globalFetch, now = Date.now, timeoutMs = DEFAULT_EXCHANGE_TIMEOUT_MS, identityToken } = options;
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  if (!baseUrl.startsWith("https://")) throw new TypeError("federatedCredential: baseUrl must be an https URL");
  if (options.federationRuleId === "" || options.organizationId === "") throw new TypeError("federatedCredential: give federationRuleId and organizationId");
  const url = routeUrl(baseUrl, "/v1/oauth/token");

  const exchange = async (): Promise<Grant> => {
    const signal = AbortSignal.timeout(timeoutMs);
    const assertion = await identityToken(signal);
    const issuedAt = now();
    const body = JSON.stringify({
      grant_type: JWT_BEARER,
      assertion,
      federation_rule_id: options.federationRuleId,
      organization_id: options.organizationId,
      service_account_id: options.serviceAccountId,
      workspace_id: options.workspaceId,
    });
    const response = await answerOf(fetch, url, { method: "POST", headers: { "content-type": "application/json" }, body, signal }, "the token exchange", assertion);
    const text = await readText(response);
    if (!response.ok) throw apiError(response, text, assertion, "the token exchange");
    try {
      return readGrant({ status: response.status, statusText: response.statusText, headers: {}, body: text }, "the Anthropic API", issuedAt);
    } catch (error) {
      throw new LlmError("BAD_RESPONSE", `llm: ${safeMessage(error, assertion)}`);
    }
  };
  const observation = { span: TOKEN_EXCHANGE_SPAN, kind: SpanKind.CLIENT, metric: TOKEN_EXCHANGE_DURATION_METRIC, attributes: { "server.address": new URL(url).hostname } };
  const tokens = tokenStore(() => observed(observation, exchange), now);
  return {
    get: (signal) => untilAbort(tokens.get(), signal),
    drop: (token) => tokens.drop(token),
  };
}
