/**
 * The helpers of the request builders and the answer extractors of this package. The package root does not export
 * this file.
 */

/**
 * This function gives the base URL without a final slash, or the problems of the URL. The URL must be an `http:` or
 * `https:` URL with no query, no fragment, no user name and no password.
 */
export function baseOrProblems(baseUrl: string): { readonly base: string } | { readonly problems: string[] } {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return { problems: [`baseUrl ${JSON.stringify(baseUrl)} is not a URL`] };
  }
  const problems: string[] = [];
  if (url.protocol !== "http:" && url.protocol !== "https:") problems.push("baseUrl must be an http: or https: URL");
  if (url.search !== "" || url.hash !== "") problems.push("baseUrl must have no query and no fragment");
  if (url.username !== "" || url.password !== "") problems.push("baseUrl must have no user name and no password");
  if (problems.length > 0) return { problems };
  return { base: `${url.origin}${url.pathname.replace(/\/+$/, "")}` };
}

/** This function gives the first characters of a body for a message. */
export function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 200 ? `${flat.slice(0, 200)}...` : flat;
}

/** This function parses JSON text, or gives `undefined` for text that is not JSON. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
