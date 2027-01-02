/**
 * The list reads of GitHub: all the pages of a list, the login of a token and the repositories of an account.
 *
 * - Each read sends its requests with a `RestClient`, so the limits of the rate and the stored answers apply to each page.
 * - A read gives `undefined` for a list that it cannot read to its end. It does not give a part of a list.
 */

import { isRecord, numberOf } from "@mark1russell7/optional/read";
import { checkLogin } from "./login.js";
import { readPages, type ListPage } from "./pages.js";
import { urlTemplate } from "./calls.js";
import type { RestAnswer, RestClient, RestRequest } from "./rest.js";

/** The part of a `RestClient` that a read of a list uses. A caller with a transport of its own gives this one function. */
export type RestRequester = Pick<RestClient, "request">;

/** The items of one page of a list: the largest page of GitHub. */
export const REST_PAGE_SIZE: number = 100;
/** The most pages of one list, when a caller gives no other count. */
export const REST_MOST_PAGES: number = 30;

/** The parts of a list that name its items: the query, and the key in the body. */
export interface RestListQuery {
  /** These fields are the query of the list. They have no `page` and no `per_page`: the read sets them. */
  readonly query?: Readonly<Record<string, string>> | undefined;
  /** This key names the list in the body of a page, for example `secrets`. Without it, the body is the list. */
  readonly key?: string | undefined;
}

/** A list of the REST API. */
export interface RestList extends RestListQuery {
  /** This text is the path of the list, for example `/repos/octo/app/actions/secrets`. */
  readonly path: string;
}

/** The options of the read of a list. */
export interface RestPagesOptions extends RestListQuery {
  /**
   * This count is the most pages of the list. The default is `REST_MOST_PAGES`. A list with no `total_count` in its body needs one page
   * more when its last page is full, because only an empty page then shows the end.
   */
  readonly mostPages?: number | undefined;
}

/**
 * This function gives the request of one page of a list.
 *
 * @param list - The list
 * @param page - The number of the page, from 1
 * @throws RangeError when `page` is not a whole number of 1 or more
 * @throws TypeError when the query of the list has a page or a page size
 */
export function restPageRequest(list: RestList, page: number): RestRequest {
  const { path, query = {} } = list;
  if (!Number.isSafeInteger(page) || page < 1) throw new RangeError("The page of a list is not a whole number of 1 or more.");
  if (Object.hasOwn(query, "page") || Object.hasOwn(query, "per_page")) throw new TypeError("The query of a list has a page or a page size. The read sets them.");
  return { method: "GET", path, query: { ...query, per_page: String(REST_PAGE_SIZE), page: String(page) } };
}

/**
 * This function gives the items of one page and the number of the next page. The body of a list under a key can have the count of all its
 * items (`total_count`), and the page that completes the count is then the last one. Thus a list with a small limit of its pages is read to
 * its end. With no count, a page with fewer items than `REST_PAGE_SIZE` is the last one.
 *
 * The function gives `undefined` for a status that is not 200 and for a body with no list. It also gives `undefined` for an empty page
 * before the end of the count, because GitHub then does not list all the items.
 *
 * @param answer - The answer to `restPageRequest`
 * @param list - The list
 * @param page - The number of the page
 * @param before - The count of the items of the pages before this one. The default is that each of them is full
 */
export function extractRestPage(answer: RestAnswer, list: RestList, page: number, before: number = (page - 1) * REST_PAGE_SIZE): ListPage<unknown, number> | undefined {
  if (answer.status !== 200) return undefined;
  const { key } = list;
  const items = key === undefined ? answer.body : isRecord(answer.body) ? answer.body[key] : undefined;
  if (!Array.isArray(items)) return undefined;
  const total = key === undefined ? undefined : numberOf(answer.body, "total_count");
  if (total === undefined) return { items: items as unknown[], next: items.length < REST_PAGE_SIZE ? undefined : page + 1 };
  const missing = before + items.length < total;
  if (missing && items.length === 0) return undefined;
  return { items: items as unknown[], next: missing ? page + 1 : undefined };
}

/**
 * This function gives the items of each page of a list, or `undefined` when it cannot read the whole list.
 * A page with a status that is not 200 and a page with no list cannot be read. A list with more pages than `mostPages` also cannot be read.
 * `extractRestPage` tells which page is the last one.
 *
 * @param client - The REST client, with a token that can read the list
 * @param path - The path of the list, for example `/repos/octo/app/actions/secrets`
 * @param options - The query, the key and the most pages
 * @param signal - The signal that stops the read
 * @throws RangeError when `mostPages` is not a whole number of 1 or more
 * @throws TypeError when the query has a page or a page size
 */
export async function readRestPages(client: RestRequester, path: string, options: RestPagesOptions, signal: AbortSignal): Promise<readonly unknown[] | undefined> {
  const { query = {}, key, mostPages = REST_MOST_PAGES } = options;
  const list: RestList = { path, query, key };
  let before = 0;
  return readPages(urlTemplate(path), 1, mostPages, async (page: number) => {
    const read = extractRestPage(await client.request(restPageRequest(list, page), signal), list, page, before);
    before += read?.items.length ?? 0;
    return read;
  });
}

/** This function gives the request of the user of a token. The token of an installation of a GitHub App has no user. */
export function viewerRequest(): RestRequest {
  return { method: "GET", path: "/user" };
}

/**
 * This function gives the login of the user of a token, or `undefined` when the answer does not give it.
 *
 * @param answer - The answer to `viewerRequest`
 */
export function extractViewerLogin(answer: RestAnswer): string | undefined {
  if (answer.status !== 200 || !isRecord(answer.body)) return undefined;
  const { login } = answer.body;
  return typeof login === "string" && login !== "" ? login : undefined;
}

/**
 * This function reads the login of the user of the token of a client. It gives `undefined` when it cannot read the answer.
 *
 * @param client - The REST client, with the token of a user
 * @param signal - The signal that stops the read
 */
export async function readViewerLogin(client: RestRequester, signal: AbortSignal): Promise<string | undefined> {
  return extractViewerLogin(await client.request(viewerRequest(), signal));
}

/**
 * The owner of a list of repositories.
 *
 * - `viewer` is the user of the token. Its list has the private repositories that the token can read.
 * - `organization` is an organization. Its list has the private repositories that the token can read.
 * - `user` is a user by the login. GitHub gives only the public repositories of this list, also for the user of the token.
 */
export type RepositoryOwner =
  | { readonly kind: "viewer" }
  | { readonly kind: "organization"; readonly login: string }
  | { readonly kind: "user"; readonly login: string };

/** One repository of an account. */
export interface AccountRepository {
  /** This field is the name without the owner, for example `site`. */
  readonly name: string;
  /** This field is the name with the owner, for example `lab/site`. */
  readonly fullName: string;
  /** This field is `true` for a repository that is not public. */
  readonly private: boolean;
  /** This field is `true` for an archived repository. It is `false` when GitHub does not give the field. */
  readonly archived: boolean;
  /** This field is `true` for a repository that GitHub disabled. It is `false` when GitHub does not give the field. */
  readonly disabled: boolean;
}

/** The options of the read of the repositories of an account. */
export interface AccountRepositoriesOptions {
  /** This field is the repositories to give. The default is `all`. */
  readonly visibility?: "all" | "public" | "private" | undefined;
  /** This count is the most pages of the list. The default is `REST_MOST_PAGES`. */
  readonly mostPages?: number | undefined;
}

/** The path and the query of the list of the repositories of an account. */
export interface AccountRepositoriesList {
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
}

/**
 * This function gives the path and the query of the repositories of an account, for `readRestPages` or for a client of a caller.
 *
 * @param owner - The user of the token, an organization or a user
 * @param visibility - The repositories to give
 * @throws RangeError when the login is not a login of GitHub, or for the private repositories of a `user`
 */
export function accountRepositoriesList(owner: RepositoryOwner, visibility: "all" | "public" | "private" = "all"): AccountRepositoriesList {
  if (owner.kind === "viewer") return { path: "/user/repos", query: { affiliation: "owner", ...(visibility === "all" ? {} : { visibility }) } };
  const login = checkLogin(owner.login);
  if (owner.kind === "organization") return { path: `/orgs/${login}/repos`, query: visibility === "all" ? {} : { type: visibility } };
  if (visibility === "private") throw new RangeError("GitHub does not list the private repositories of a user by the login. Use the owner of the kind viewer.");
  return { path: `/users/${login}/repos`, query: { type: "owner" } };
}

function accountRepository(value: unknown): AccountRepository | undefined {
  if (!isRecord(value)) return undefined;
  const { name, full_name: fullName, private: hidden, archived, disabled } = value;
  if (typeof name !== "string" || name === "" || typeof fullName !== "string" || fullName === "" || typeof hidden !== "boolean") return undefined;
  return { name, fullName, private: hidden, archived: archived === true, disabled: disabled === true };
}

/**
 * This function gives the repositories of the items of a list of `accountRepositoriesList`. It gives `undefined` when one item has no
 * name or no field `private`.
 */
export function extractAccountRepositories(items: readonly unknown[]): readonly AccountRepository[] | undefined {
  const repositories: AccountRepository[] = [];
  for (const value of items) {
    const repository = accountRepository(value);
    if (repository === undefined) return undefined;
    repositories.push(repository);
  }
  return repositories;
}

/**
 * This function reads the repositories of an account. It gives `undefined` when it cannot read the whole list.
 * A repository with no name, or with no field `private`, makes the list one that it cannot read.
 *
 * @param client - The REST client, with a token that can read the repositories
 * @param owner - The user of the token, an organization or a user
 * @param options - The visibility and the most pages
 * @param signal - The signal that stops the read
 * @throws RangeError when the login is not a login of GitHub, or for the private repositories of a `user`
 */
export async function readAccountRepositories(client: RestRequester, owner: RepositoryOwner, options: AccountRepositoriesOptions, signal: AbortSignal): Promise<readonly AccountRepository[] | undefined> {
  const { path, query } = accountRepositoriesList(owner, options.visibility);
  const list = await readRestPages(client, path, { query, mostPages: options.mostPages }, signal);
  return list === undefined ? undefined : extractAccountRepositories(list);
}
