/**
 * The text protocol of a git credential helper (git-credential, "INPUT/OUTPUT FORMAT").
 *
 * git starts a helper with one operation: `get`, `store` or `erase`. It writes a description of a
 * credential to the stdin of the helper. For `get`, the helper writes its answer to stdout.
 *
 * The two functions are plain functions with no process and no telemetry, because a description
 * holds a secret. No error message holds a value.
 */

/** The description of one credential: the request of git, or the answer of a helper. */
export interface GitCredential {
  /** The protocol of the remote, for example `https`. */
  readonly protocol?: string;
  /** The host of the remote, with its port when the URL has one. */
  readonly host?: string;
  /** The path of the repository. git sends it for HTTP only with `credential.useHttpPath`. */
  readonly path?: string;
  readonly username?: string;
  /** The password or the token. This value is a secret. */
  readonly password?: string;
  /** The end of the password, in seconds of Unix time. */
  readonly passwordExpiryUtc?: number;
  /** The OAuth refresh token. This value is a secret. */
  readonly oauthRefreshToken?: string;
  /** The scheme of the header `Authorization`, for example `Bearer`. It needs the capability `authtype`. */
  readonly authtype?: string;
  /** The encoded credential of the scheme `authtype`. This value is a secret. */
  readonly credential?: string;
  /** This field is true when git must not store the value of `credential`. */
  readonly ephemeral?: boolean;
  /** This field is true when more parts of the authentication follow. It needs the capability `state`. */
  readonly continue?: boolean;
  /** This field is true in an answer that stops git: git asks no other helper and no person. */
  readonly quit?: boolean;
  /** The capabilities of the writer: `authtype` or `state`. */
  readonly capability?: readonly string[];
  /** The headers `WWW-Authenticate` of the server, in their order. */
  readonly wwwauth?: readonly string[];
  /** The values that a helper gets back at its next start. */
  readonly state?: readonly string[];
}

/** The error of a text or a value that the credential protocol cannot hold. Its message names the line or the attribute, and no value. */
export class GitCredentialError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitCredentialError";
  }
}

type FieldKind = "text" | "flag" | "time" | "list";

/**
 * The attributes of the protocol, in the order of the output. A capability comes before each value that needs it,
 * as the protocol tells.
 */
const ATTRIBUTES = [
  ["capability[]", "capability", "list"],
  ["protocol", "protocol", "text"],
  ["host", "host", "text"],
  ["path", "path", "text"],
  ["username", "username", "text"],
  ["password", "password", "text"],
  ["password_expiry_utc", "passwordExpiryUtc", "time"],
  ["oauth_refresh_token", "oauthRefreshToken", "text"],
  ["authtype", "authtype", "text"],
  ["credential", "credential", "text"],
  ["ephemeral", "ephemeral", "flag"],
  ["continue", "continue", "flag"],
  ["quit", "quit", "flag"],
  ["wwwauth[]", "wwwauth", "list"],
  ["state[]", "state", "list"],
] as const satisfies readonly (readonly [string, keyof GitCredential, FieldKind])[];

const BY_NAME: ReadonlyMap<string, (typeof ATTRIBUTES)[number]> = new Map(ATTRIBUTES.map((attribute) => [attribute[0], attribute]));

const TRUE_WORDS: ReadonlySet<string> = new Set(["1", "true", "yes", "on"]);
const FALSE_WORDS: ReadonlySet<string> = new Set(["0", "false", "no", "off", ""]);

/** The characters that end a line or a C string. In a value, they give a second attribute to a reader. */
const BREAKS = /[\n\r\0]/;

/** This function reads a boolean of git, or gives an error with the number of its line. */
function flagOf(value: string, line: number): boolean {
  const word = value.toLowerCase();
  if (TRUE_WORDS.has(word)) return true;
  if (FALSE_WORDS.has(word)) return false;
  throw new GitCredentialError(`Line ${line} of the credential has a value that is not a boolean of git.`);
}

/**
 * This function reads the text that git writes to a credential helper, or the answer of a helper.
 *
 * - The text ends at an empty line or at its last character.
 * - An attribute that this function does not know is left out, as the protocol tells.
 * - An attribute with one value takes the last value. An empty value of a list (`state[]=`) empties the list.
 * - A `password_expiry_utc` that is not a positive whole number is left out, as git does.
 *
 * @throws GitCredentialError when a line has no `=`, or when a value holds a carriage return or a NUL.
 *
 * @example
 * ```ts
 * const request = parseCredentialRequest("protocol=https\nhost=example.com\npath=team/app.git\n\n");
 * // { protocol: "https", host: "example.com", path: "team/app.git" }
 * ```
 */
export function parseCredentialRequest(text: string): GitCredential {
  const found: Record<string, string | number | boolean | string[]> = {};
  let line = 0;
  for (const raw of text.split("\n")) {
    line++;
    // git takes one carriage return at the end of a line as a part of the line end
    const entry = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (entry === "") break;
    const at = entry.indexOf("=");
    if (at < 1) throw new GitCredentialError(`Line ${line} of the credential is not a key and a value.`);
    const attribute = BY_NAME.get(entry.slice(0, at));
    if (attribute === undefined) continue;
    const [, field, kind] = attribute;
    const value = entry.slice(at + 1);
    if (BREAKS.test(value)) throw new GitCredentialError(`Line ${line} of the credential has a value with a control character.`);
    if (kind === "text") found[field] = value;
    else if (kind === "flag") found[field] = flagOf(value, line);
    else if (kind === "list") found[field] = value === "" ? [] : [...((found[field] as string[] | undefined) ?? []), value];
    else {
      const seconds = /^\d+$/.test(value) ? Number(value) : 0;
      if (Number.isSafeInteger(seconds) && seconds > 0) found[field] = seconds;
      else delete found[field];
    }
  }
  return found as GitCredential;
}

/**
 * This function writes a credential in the text of the protocol: one line for each attribute, then an empty line.
 * A helper writes this text to its stdout for `get`. The text also goes to the stdin of `git credential approve`.
 *
 * @throws GitCredentialError when a value holds a line end, a carriage return or a NUL, because that value can add an
 * attribute. It is also thrown for an empty value of a list, and for a time that is not a positive whole number.
 *
 * @example
 * ```ts
 * process.stdout.write(formatCredential({ username: "x-access-token", password: token, passwordExpiryUtc: 1_900_000_000 }));
 * ```
 */
export function formatCredential(credential: GitCredential): string {
  const lines: string[] = [];
  const add = (name: string, value: string): void => {
    if (BREAKS.test(value)) throw new GitCredentialError(`The attribute ${name} of a credential cannot hold a line end or a NUL.`);
    lines.push(`${name}=${value}\n`);
  };
  for (const [name, field, kind] of ATTRIBUTES) {
    const value = credential[field];
    if (value === undefined) continue;
    if (kind === "list") {
      for (const one of value as readonly string[]) {
        if (one === "") throw new GitCredentialError(`The attribute ${name} of a credential cannot hold an empty value.`);
        add(name, one);
      }
    } else if (kind === "flag") add(name, value === true ? "1" : "0");
    else if (kind === "time" && !(Number.isSafeInteger(value) && (value as number) > 0)) {
      throw new GitCredentialError(`The attribute ${name} of a credential must be a positive whole number of seconds.`);
    } else add(name, String(value));
  }
  return `${lines.join("")}\n`;
}
