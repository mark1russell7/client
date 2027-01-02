/**
 * The credentials in the URL of a remote, for example `https://user:token@example.com/team/app.git`. The functions are plain
 * functions: an error, a record and an answer use them, so that a token does not go into a log or a store.
 */

import { redactSecrets } from "@mark1russell7/text/redact";

/** The mark in place of a secret. */
const MARK = "[secret]";

/** A shorter password goes only from its URL. In a text, it is also a part of usual words. */
const SECRET_MIN = 4;

/** A URL with a user part: the scheme, then the user part up to the last `@` before the path. */
const USER_PART = /([a-z][a-z0-9+.-]{0,30}:\/\/)([^/?#\s]{1,4096})@/gi;

/** The schemes whose user name is the name of an account, and no secret: `ssh://git@example.com`. */
const ACCOUNT_SCHEME = /(?:^|\+)ssh(?:\+git)?:\/\/$/i;

/** The user part that stays in a URL without its credentials. */
function keptPart(scheme: string, user: string): string {
  return ACCOUNT_SCHEME.test(scheme) ? `${user.split(":")[0]}@` : "";
}

/** This function tells if the URL of a remote holds a credential: a password, or a user of a scheme other than SSH. That user can be a token. */
export function hasUrlCredentials(url: string): boolean {
  return withoutUrlCredentials(url) !== url;
}

/**
 * This function gives a URL without its credentials. The user name of an SSH URL stays, because the URL does not work without it.
 *
 * @example
 * ```ts
 * withoutUrlCredentials("https://user:token@example.com/app.git"); // "https://example.com/app.git"
 * withoutUrlCredentials("git@example.com:team/app.git"); // the same text
 * ```
 */
export function withoutUrlCredentials(url: string): string {
  return url.replace(USER_PART, (_whole, scheme: string, user: string) => `${scheme}${keptPart(scheme, user)}`);
}

/** This function gives a text with a mark in place of each credential of each URL in it. */
function markUrls(text: string): string {
  return text.replace(USER_PART, (whole, scheme: string, user: string) => {
    const kept = keptPart(scheme, user);
    return `${scheme}${kept}` === whole ? whole : `${scheme}${kept === "" ? "" : `${kept.slice(0, -1)}:`}${MARK}@`;
  });
}

/** The value of a text in percent encoding, or the text when it has a wrong code. */
function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** This function gives the passwords in the URLs of the arguments of a command, as they are and decoded. */
function passwordsOf(args: readonly string[]): string[] {
  const found = args.flatMap((arg) =>
    [...arg.matchAll(USER_PART)].flatMap(([, scheme, user]) => {
      const at = user!.indexOf(":");
      // A user with no password can be a token. A short one is a usual name
      const secret = at >= 0 ? user!.slice(at + 1) : ACCOUNT_SCHEME.test(scheme!) || user!.length < 16 ? "" : user!;
      return [secret, decoded(secret)];
    }),
  );
  return [...new Set(found)].filter((secret) => secret.length >= SECRET_MIN);
}

/** This function gives a function that puts a mark in place of each credential of the arguments and of each URL in a text. */
export function urlRedactor(args: readonly string[]): (text: string) => string {
  const secrets = passwordsOf(args);
  return (text) => redactSecrets(markUrls(text), secrets, { mark: MARK });
}
