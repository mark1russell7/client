/**
 * The constants of the GitHub API and the small readers that the clients of this package share. Each client has them from here,
 * so the two clients ask for the same version of the API.
 */

/** The base URL of the REST API of GitHub. */
export const GITHUB_API_URL: string = "https://api.github.com";
/** The version of the REST API that the clients ask for. */
export const GITHUB_API_VERSION: string = "2022-11-28";
/** The `user-agent` header of a client whose caller gives no other one. */
export const GITHUB_USER_AGENT: string = "procedures-gh";
/** The `accept` header of the clients: the JSON media type of GitHub. */
export const GITHUB_ACCEPT: string = "application/vnd.github+json";

/** This function tells if a value is a whole number of 0 or more. */
export const isCount = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** This function reads a whole number of 0 or more from a header, or gives `null`. */
export function wholeNumber(text: string | null | undefined): number | null {
  if (typeof text !== "string" || !/^\s*\d{1,15}\s*$/.test(text)) return null;
  return Number(text.trim());
}

/** This function parses the base URL of a client. It gives `null` for a URL that is not https, or that has a query, a fragment or a credential. */
export function apiBase(text: string): URL | null {
  const base = new URL(text);
  return base.protocol !== "https:" || base.search !== "" || base.hash !== "" || base.username !== "" || base.password !== "" ? null : base;
}
