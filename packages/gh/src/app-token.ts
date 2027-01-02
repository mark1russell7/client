/**
 * The installation tokens of a GitHub App: pure request builders and extractors, with no process and no key.
 *
 * - A token of an installation is good for one hour. A token request names its repositories and its permissions,
 *   so the token can do only what one job needs. This module refuses a request with no repository or no permission:
 *   GitHub then gives all the repositories and permissions of the installation.
 * - The App sends these requests with a JWT that it signs with its private key. `signAppJwt` of the entry
 *   `@procedures/gh/app-token/node` makes the JWT. A `RestClient` with `token: () => signAppJwt(...)` sends them.
 * - An extractor gives `undefined` for an answer that it cannot read. `requestInstallationToken` throws an error with the status.
 * - `installationTokenGrant` gives the grant of a token store, for example of `tokenStore` of `polite-crawler/api`. The store keeps
 *   one token until its last use.
 */

import { isRecord, textOf } from "@mark1russell7/optional/read";
import { checkLogin } from "./login.js";
import type { RestAnswer, RestClient, RestRequest } from "./rest.js";

/** The access of one permission of a token. Only some permissions have the access `admin`, for example `organization_projects`. */
export type AppPermissionAccess = "read" | "write" | "admin";

/** The request of one installation token. */
export interface InstallationTokenInput {
  /** This number is the id of the installation of the App on the account of the repositories. */
  readonly installationId: number;
  /** These names are the repositories of the token, without the owner, for example `client`. From 1 to 500 names. */
  readonly repositories: readonly string[];
  /** These fields are the permissions of the token, for example `{ contents: "write", pull_requests: "write" }`. At least one. */
  readonly permissions: Readonly<Record<string, AppPermissionAccess>>;
}

/** One installation token, as GitHub gives it. */
export interface InstallationToken {
  /** This text is the token. Do not write it into a log or a file. */
  readonly token: string;
  /** This time is the end of the token, in milliseconds since 1970. */
  readonly expiresAt: number;
  /** These fields are the permissions that GitHub gave to the token. */
  readonly permissions: Readonly<Record<string, AppPermissionAccess>>;
  /** These names are the repositories of the token, without the owner. The list is empty when GitHub gives no list. */
  readonly repositories: readonly string[];
}

/** The most repositories of one token request (the limit of GitHub). */
export const INSTALLATION_TOKEN_MAX_REPOSITORIES = 500;

/** A name of a repository: 1 to 100 letters, digits, dots, hyphens and underscores. The names `.` and `..` are not names. */
const REPOSITORY = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
/** The words of the access of a permission. */
const isAccess = (access: unknown): access is AppPermissionAccess => access === "read" || access === "write" || access === "admin";
/** A name of a permission, for example `pull_requests`. */
const PERMISSION = /^[a-z][a-z_]{0,63}$/;

function checkId(name: string, value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`The ${name} ${String(value)} is not a whole number above 0.`);
  return value;
}

function checkRepository(name: string): string {
  if (!REPOSITORY.test(name)) throw new RangeError(`"${name}" is not a name of a repository.`);
  return name;
}

function readPermissions(value: unknown): Record<string, AppPermissionAccess> | undefined {
  if (!isRecord(value)) return undefined;
  const permissions: Record<string, AppPermissionAccess> = {};
  for (const [name, access] of Object.entries(value)) {
    if (!PERMISSION.test(name) || !isAccess(access)) return undefined;
    permissions[name] = access;
  }
  return permissions;
}

/**
 * This function gives the request of an installation token for some repositories, with some permissions.
 *
 * @param input - The installation, the repositories and the permissions
 * @throws RangeError when the id is not valid, when a name is not valid, or when the list of the repositories or of the permissions is empty or too long
 */
export function installationTokenRequest(input: InstallationTokenInput): RestRequest {
  const id = checkId("installation id", input.installationId);
  const repositories = [...new Set(input.repositories.map(checkRepository))].sort();
  if (repositories.length === 0) throw new RangeError("A token request needs at least one repository. Without a list, the token can use each repository of the installation.");
  if (repositories.length > INSTALLATION_TOKEN_MAX_REPOSITORIES) throw new RangeError(`A token request has at most ${String(INSTALLATION_TOKEN_MAX_REPOSITORIES)} repositories.`);
  const permissions = readPermissions(input.permissions);
  if (permissions === undefined) throw new RangeError("Each permission needs a name of lower-case letters and underscores, and the access read, write or admin.");
  if (Object.keys(permissions).length === 0) throw new RangeError("A token request needs at least one permission. Without permissions, the token has each permission of the App.");
  const sorted = Object.fromEntries(Object.entries(permissions).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return { method: "POST", path: `/app/installations/${String(id)}/access_tokens`, body: { repositories, permissions: sorted } };
}

/**
 * This function reads the answer to a token request. It gives `undefined` when the status is not 201 or when the body is not a token.
 *
 * @param answer - The answer of the REST client
 */
export function extractInstallationToken(answer: RestAnswer): InstallationToken | undefined {
  if (answer.status !== 201 || !isRecord(answer.body)) return undefined;
  const { token, expires_at: expires, permissions: rawPermissions, repositories: rawRepositories } = answer.body;
  if (typeof token !== "string" || token === "" || typeof expires !== "string") return undefined;
  const expiresAt = Date.parse(expires);
  if (!Number.isFinite(expiresAt)) return undefined;
  const permissions = readPermissions(rawPermissions ?? {});
  if (permissions === undefined) return undefined;
  const repositories: string[] = [];
  if (rawRepositories !== undefined) {
    if (!Array.isArray(rawRepositories)) return undefined;
    for (const repository of rawRepositories as unknown[]) {
      if (!isRecord(repository) || typeof repository["name"] !== "string" || !REPOSITORY.test(repository["name"])) return undefined;
      repositories.push(repository["name"]);
    }
  }
  return { token, expiresAt, permissions, repositories };
}

/** The longest reason of an `InstallationTokenError`, in characters. */
const REASON_MAX = 200;

/** The error of a token request that gave no token. It has the status and the message of GitHub, and no part of a token. */
export class InstallationTokenError extends Error {
  /** This number is the HTTP status of the answer. The status 201 tells that GitHub gave a token that the package cannot read. */
  readonly status: number;
  /** This text is the message of GitHub in one line, at most 200 characters. It is `undefined` when the answer has none. */
  readonly reason: string | undefined;

  constructor(status: number, reason: string | undefined) {
    super(`GitHub gave no installation token (HTTP ${String(status)}${reason === undefined ? "" : `: ${reason}`}).`);
    this.name = "InstallationTokenError";
    this.status = status;
    this.reason = reason;
  }
}

/**
 * This function gets an installation token.
 *
 * @param client - The REST client, with the JWT of the App as its token
 * @param input - The installation, the repositories and the permissions
 * @param signal - The signal that stops the request
 * @throws InstallationTokenError with the status and the message of GitHub, when the answer has no token
 */
export async function requestInstallationToken(client: Pick<RestClient, "request">, input: InstallationTokenInput, signal: AbortSignal): Promise<InstallationToken> {
  const answer = await client.request(installationTokenRequest(input), signal);
  const token = extractInstallationToken(answer);
  if (token !== undefined) return token;
  const reason = textOf(answer.body, "message")?.replace(/\s+/g, " ").trim().slice(0, REASON_MAX);
  throw new InstallationTokenError(answer.status, reason === "" ? undefined : reason);
}

/** The time before the end of a token when its use stops: 5 minutes. A job that starts with the token has time to use it. */
const TOKEN_MARGIN_MS = 300_000;
/** The time limit of one token request: 30 seconds. */
const TOKEN_TIMEOUT_MS = 30_000;

/** A token and the time of its last use: the form of a grant of a token store. */
export interface InstallationGrant {
  /** This text is the token. Do not write it into a log or a file. */
  readonly token: string;
  /** This time is the last use of the token, in milliseconds since 1970: its end minus the margin. */
  readonly until: number;
}

/** The options of `installationTokenGrant`. */
export interface InstallationGrantOptions {
  /** This time is the margin before the end of a token, in milliseconds. The default is 5 minutes. */
  readonly marginMs?: number | undefined;
  /** This time is the limit of one token request, in milliseconds. The default is 30 seconds. */
  readonly timeoutMs?: number | undefined;
}

/**
 * This function gives the grant of a token store. The store calls it for the first token and for each next one, for example:
 * `const tokens = tokenStore(installationTokenGrant(appClient, input), Date.now)`. A `RestClient` with `token: () => tokens.get()` uses it.
 *
 * @param client - The REST client, with the JWT of the App as its token
 * @param input - The installation, the repositories and the permissions
 * @param options - The margin and the time limit
 * @throws RangeError when the input or the margin is not valid. The grant throws an InstallationTokenError when GitHub gives no token
 */
export function installationTokenGrant(client: Pick<RestClient, "request">, input: InstallationTokenInput, options: InstallationGrantOptions = {}): (signal?: AbortSignal | undefined) => Promise<InstallationGrant> {
  const { marginMs = TOKEN_MARGIN_MS, timeoutMs = TOKEN_TIMEOUT_MS } = options;
  if (!Number.isFinite(marginMs) || marginMs < 0) throw new RangeError("The margin of an installation token is not a number of 0 or more.");
  installationTokenRequest(input);
  return async (signal) => {
    const limit = AbortSignal.timeout(timeoutMs);
    const { token, expiresAt } = await requestInstallationToken(client, input, signal === undefined ? limit : AbortSignal.any([signal, limit]));
    return { token, until: expiresAt - marginMs };
  };
}

/**
 * This function gets an installation token. It gives `undefined` when it cannot read the answer.
 *
 * @param client - The REST client, with the JWT of the App as its token
 * @param input - The installation, the repositories and the permissions
 * @param signal - The signal that stops the request
 * @deprecated Use `requestInstallationToken`. Its error has the status and the message of GitHub.
 */
export async function createInstallationToken(client: RestClient, input: InstallationTokenInput, signal: AbortSignal): Promise<InstallationToken | undefined> {
  return extractInstallationToken(await client.request(installationTokenRequest(input), signal));
}

/**
 * This function gives the request of the installation of the App on the account of one repository.
 *
 * @param owner - The login of the owner of the repository
 * @param repository - The name of the repository
 * @throws RangeError when the login or the name is not valid
 */
export function repositoryInstallationRequest(owner: string, repository: string): RestRequest {
  return { method: "GET", path: `/repos/${checkLogin(owner)}/${checkRepository(repository)}/installation` };
}

/**
 * This function reads the id of an installation from its answer. It gives `undefined` when the status is not 200 or when the body has no id.
 *
 * @param answer - The answer of the REST client
 */
export function extractInstallationId(answer: RestAnswer): number | undefined {
  if (answer.status !== 200 || !isRecord(answer.body)) return undefined;
  const id = answer.body["id"];
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

/**
 * This function tells if a token is still good at a time, with a margin before its end.
 *
 * @param token - The token
 * @param nowMs - The time, in milliseconds since 1970
 * @param marginMs - The margin before the end. The default is 5 minutes, so a job that starts with the token has time to use it.
 */
export function installationTokenGood(token: Pick<InstallationToken, "expiresAt">, nowMs: number, marginMs: number = TOKEN_MARGIN_MS): boolean {
  return nowMs + marginMs < token.expiresAt;
}
