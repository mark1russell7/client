/**
 * The configuration of a Better Auth server from the environment.
 *
 * - `BETTER_AUTH_SECRET`: the secret that signs the session cookies (16 characters or more).
 * - `AUTH_BASE_URL`: the public origin of the server (default `http://localhost:<port>`).
 * - `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`: the sign-in with GitHub.
 * - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: the sign-in with Google.
 * - `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and `OIDC_EMAIL_DOMAINS`: the single sign-on with one OpenID Connect provider.
 *   `OIDC_NAME` is its name (default "SSO").
 * - `AUTH_TEST_ACCOUNTS=1`: accounts with an email and a password, for the tests. Production refuses it.
 * - `PASSKEY_RP_ID`: the domain of the passkeys (default: the host of the first trusted origin).
 * - `AUTH_CROSS_SITE_COOKIES=1`: the session cookies get `SameSite=None` and `Secure`, for a page on another site.
 */

/** The client id and the secret of an OAuth provider. */
export interface OAuthClient {
  readonly clientId: string;
  readonly clientSecret: string;
}

/** The id of the OpenID Connect provider in the auth routes: `signInSocial(OIDC_PROVIDER, ...)` and `/callback/oidc`. */
export const OIDC_PROVIDER = "oidc";

/** One OpenID Connect provider, for the single sign-on of an organization. */
export interface OidcProvider extends OAuthClient {
  /** The issuer. Its discovery document is at `<issuer>/.well-known/openid-configuration`. */
  readonly issuer: string;
  /** The name of the provider, for the sign-in button. */
  readonly name: string;
  /**
   * The email domains of the organization, in small letters. The provider can sign in only a person
   * with an email in one of these domains. Without this limit, a provider can claim the email of any
   * person, and so take the account of that person.
   */
  readonly emailDomains: readonly string[];
}

/** The configuration that `createBetterAuth` reads. */
export interface BetterAuthConfig {
  /** The name of the app. Passkeys show it. */
  readonly appName: string;
  /** The path of the auth routes (default `/auth`). */
  readonly basePath: string;
  readonly secret: string;
  readonly baseURL: string;
  /** The origins of the app. The CSRF checks and the passkeys accept only these origins. */
  readonly trustedOrigins: readonly string[];
  readonly github?: OAuthClient | undefined;
  readonly google?: OAuthClient | undefined;
  /** The single sign-on of an organization. */
  readonly oidc?: OidcProvider | undefined;
  /** Accounts with an email and a password, for the tests. Their email counts as verified. */
  readonly testAccounts: boolean;
  /** The relying party of the passkeys: a domain of the origins of the app. */
  readonly rpID: string;
  /**
   * True: the cookies of Better Auth get `SameSite=None` and `Secure`, so a page on another site
   * sends them (CLI-49). A browser keeps a `Secure` cookie only over HTTPS or from `localhost`.
   * The default is false: `SameSite=Lax`.
   */
  readonly crossSiteCookies?: boolean | undefined;
}

/** The options of `betterAuthConfig`. */
export interface BetterAuthConfigOptions {
  /** The port of the server, for the default base URL. */
  readonly port: number;
  /** The origins of the app. */
  readonly trustedOrigins: readonly string[];
  /** The name of the app (default "App"). */
  readonly appName?: string | undefined;
  /** The path of the auth routes (default `/auth`). */
  readonly basePath?: string | undefined;
}

const DOMAIN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

/** This function tells if an issuer is an HTTPS URL. `localhost` can use HTTP, for the tests. */
function isIssuer(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const url = new URL(text);
  return url.search === "" && url.hash === "" && (url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost"));
}

/**
 * This function reads the OpenID Connect provider. It gives a message for a part of the settings: a
 * server that starts without its single sign-on hides the fault.
 */
function oidcOf(env: Readonly<Record<string, string | undefined>>): OidcProvider | string | undefined {
  const keys = ["OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET", "OIDC_EMAIL_DOMAINS"] as const;
  const absent = keys.filter((key) => !env[key]);
  if (absent.length === keys.length) return undefined;
  if (absent.length > 0) return `The single sign-on also needs ${absent.join(", ")}`;
  const issuer = env["OIDC_ISSUER"] ?? "";
  if (!isIssuer(issuer)) return "OIDC_ISSUER is not an https URL";
  const emailDomains = (env["OIDC_EMAIL_DOMAINS"] ?? "").split(",").map((domain) => domain.trim().toLowerCase()).filter(Boolean);
  if (emailDomains.length === 0 || !emailDomains.every((domain) => DOMAIN.test(domain))) return "OIDC_EMAIL_DOMAINS is not a list of domains with commas";
  return { issuer, clientId: env["OIDC_CLIENT_ID"] ?? "", clientSecret: env["OIDC_CLIENT_SECRET"] ?? "", name: env["OIDC_NAME"] || "SSO", emailDomains };
}

/** This function reads the configuration from the environment. It gives a message when the server cannot start. */
export function betterAuthConfig(env: Readonly<Record<string, string | undefined>>, options: BetterAuthConfigOptions): BetterAuthConfig | string {
  const secret = env["BETTER_AUTH_SECRET"] ?? "";
  if (secret.length < 16) return "BETTER_AUTH_SECRET must have 16 characters or more";
  if (env["NODE_ENV"] === "production" && env["AUTH_TEST_ACCOUNTS"] === "1") return "AUTH_TEST_ACCOUNTS is refused in production";
  const oidc = oidcOf(env);
  if (typeof oidc === "string") return oidc;
  const pair = (id: string, key: string): OAuthClient | undefined => {
    const clientId = env[id];
    const clientSecret = env[key];
    return clientId && clientSecret ? { clientId, clientSecret } : undefined;
  };
  let firstHost = "localhost";
  try {
    firstHost = new URL(options.trustedOrigins[0] ?? "http://localhost").hostname;
  } catch {
    // An origin that is not a URL: the passkeys use localhost
  }
  const github = pair("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET");
  const google = pair("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
  return {
    appName: options.appName ?? "App",
    basePath: options.basePath ?? "/auth",
    secret,
    baseURL: env["AUTH_BASE_URL"] || `http://localhost:${options.port}`,
    trustedOrigins: options.trustedOrigins,
    ...(github ? { github } : {}),
    ...(google ? { google } : {}),
    ...(oidc ? { oidc } : {}),
    testAccounts: env["AUTH_TEST_ACCOUNTS"] === "1",
    rpID: env["PASSKEY_RP_ID"] || firstHost,
    ...(env["AUTH_CROSS_SITE_COOKIES"] === "1" ? { crossSiteCookies: true } : {}),
  };
}
