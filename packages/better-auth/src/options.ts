/**
 * The options of Better Auth for a configuration and a database adapter. `createBetterAuth` gives
 * them the MongoDB adapter, and a test gives them the memory adapter. The package root does not
 * export this module.
 */
import type { BetterAuthOptions } from "better-auth";
import { genericOAuth, organization, type GenericOAuthConfig } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { OIDC_PROVIDER, type BetterAuthConfig, type OidcProvider } from "./config.js";

/** This function tells if an email is in one of the domains. A subdomain is another domain. */
function inDomains(email: unknown, domains: readonly string[]): boolean {
  return typeof email === "string" && domains.includes(email.slice(email.lastIndexOf("@") + 1).toLowerCase());
}

/** This function gives the settings of the OpenID Connect provider for Better Auth. */
function oidcProvider(oidc: OidcProvider): GenericOAuthConfig {
  return {
    providerId: OIDC_PROVIDER,
    name: oidc.name,
    clientId: oidc.clientId,
    clientSecret: oidc.clientSecret,
    discoveryUrl: `${oidc.issuer.endsWith("/") ? oidc.issuer.slice(0, -1) : oidc.issuer}/.well-known/openid-configuration`,
    scopes: ["openid", "email", "profile"],
    // The identity comes from the ID token, so the server refuses a token that it cannot verify
    requireIdTokenVerification: true,
    // Some providers give no `email_verified`. The provider has authority over the domains of the
    // organization, and the domain check runs on each sign-in, so only a stated `false` is a refusal.
    mapProfileToUser: (profile) => ({ emailVerified: String(profile["email_verified"] ?? true) === "true" }),
  };
}

/** This function gives the gate of the persons: the OpenID Connect provider signs in only the persons of its domains. */
function domainGate(oidc: OidcProvider): NonNullable<NonNullable<BetterAuthOptions["user"]>["validateUserInfo"]> {
  return ({ user, source }) =>
    source.oauth?.providerId === OIDC_PROVIDER && !inDomains(user.email, oidc.emailDomains)
      ? { error: "email_domain_not_allowed", errorDescription: "The email is not in a domain of the organization" }
      : undefined;
}

/** This function gives the options of Better Auth for a configuration and a database adapter. */
export function betterAuthOptions(config: BetterAuthConfig, database: BetterAuthOptions["database"]): BetterAuthOptions {
  const testHooks = {
    user: {
      create: {
        before: async (user: Record<string, unknown>): Promise<{ data: Record<string, unknown> }> => ({ data: { ...user, emailVerified: true } }),
      },
    },
  };
  return {
    appName: config.appName,
    basePath: config.basePath,
    baseURL: config.baseURL,
    secret: config.secret,
    database: database,
    trustedOrigins: [...config.trustedOrigins],
    socialProviders: {
      ...(config.github ? { github: { ...config.github } } : {}),
      ...(config.google ? { google: { ...config.google } } : {}),
    },
    ...(config.oidc ? { user: { validateUserInfo: domainGate(config.oidc) } } : {}),
    emailAndPassword: { enabled: config.testAccounts },
    // A test account has no email check: the test server trusts its email
    ...(config.testAccounts ? { databaseHooks: testHooks } : {}),
    // A page on another site sends a cookie only with SameSite=None, and a browser keeps such a cookie only when it is Secure (CLI-49)
    ...(config.crossSiteCookies === true ? { advanced: { defaultCookieAttributes: { sameSite: "none" as const, secure: true } } } : {}),
    // The passkeys expect the origins of the app, not the Origin header of each request
    plugins: [
      organization(),
      passkey({ rpID: config.rpID, rpName: config.appName, origin: [...config.trustedOrigins] }),
      ...(config.oidc ? [genericOAuth({ config: [oidcProvider(config.oidc)] })] : []),
    ],
  };
}
