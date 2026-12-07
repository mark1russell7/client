/**
 * The installation tokens of a GitHub App: pure request builders and extractors, with no process and no key.
 *
 * - A token of an installation is good for one hour. A token request names its repositories and its permissions,
 *   so the token can do only what one job needs. This module refuses a request with no repository or no permission:
 *   GitHub then gives all the repositories and permissions of the installation.
 * - The App sends these requests with a JWT that it signs with its private key. `signAppJwt` of the entry
 *   `@procedures/gh/app-token/node` makes the JWT. A `RestClient` with `token: () => signAppJwt(...)` sends them.
 * - An extractor gives `undefined` for an answer that it cannot read.
 */

import type { RestAnswer, RestClient, RestRequest } from "./rest.js";

/** The access of one permission of a token. */
export type AppPermissionAccess = "read" | "write";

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

/** A login of GitHub: 1 to 39 letters, digits and single hyphens. A hyphen is not first or last. */
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
/** A name of a repository: 1 to 100 letters, digits, dots, hyphens and underscores. The names `.` and `..` are not names. */
const REPOSITORY = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
/** A name of a permission, for example `pull_requests`. */
const PERMISSION = /^[a-z][a-z_]{0,63}$/;

// This check moves to the entry `/read` of `@mark1russell7/optional` when that entry is on npm.
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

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
    if (!PERMISSION.test(name) || (access !== "read" && access !== "write")) return undefined;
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
  if (permissions === undefined) throw new RangeError("Each permission needs a name of lower-case letters and underscores, and the access read or write.");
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

/**
 * This function gets an installation token. It gives `undefined` when it cannot read the answer.
 *
 * @param client - The REST client, with the JWT of the App as its token
 * @param input - The installation, the repositories and the permissions
 * @param signal - The signal that stops the request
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
  if (!LOGIN.test(owner)) throw new RangeError(`"${owner}" is not a login of GitHub.`);
  return { method: "GET", path: `/repos/${owner}/${checkRepository(repository)}/installation` };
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
export function installationTokenGood(token: Pick<InstallationToken, "expiresAt">, nowMs: number, marginMs = 300_000): boolean {
  return nowMs + marginMs < token.expiresAt;
}
