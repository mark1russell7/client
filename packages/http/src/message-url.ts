/**
 * The text of a URL for a message. A message goes to the caller, to the logs and to the spans, so
 * it has no user name, no password, no query and no fragment: these parts can hold a secret.
 */

/** The URL for a message: its protocol, its host and its path. A URL with no host gives only its protocol. */
export function urlForMessage(url: URL): string {
  return url.host === "" ? url.protocol : `${url.protocol}//${url.host}${url.pathname}`;
}

/**
 * The text of an input for a message that it is not a URL. A text with an `@` can hold a password
 * at any place, so the message does not show it.
 */
export function badUrlForMessage(text: string): string {
  if (text.includes("@")) return "the text (hidden, because it can hold a password)";
  const end = text.search(/[?#]/);
  return JSON.stringify(end === -1 ? text : text.slice(0, end));
}
