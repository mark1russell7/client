/**
 * The patterns of the names that a caller gives: a repository, a login and a commit. The schemas of the procedures and the builders of
 * a path use the same patterns, so a name that one of them refuses never gets into a request.
 */

/** A repository as `owner/name`. A part that is only dots is refused: `..` in the path of a request names a different address. */
export const REPO_PATTERN: RegExp = /^(?!\.+\/)[\w.-]+\/(?!\.+$)[\w.-]+$/;

export { LOGIN as LOGIN_PATTERN } from "./login.js";

/** A commit, in full or short: 7 to 64 hex digits. */
export const COMMIT_PATTERN: RegExp = /^[0-9a-f]{7,64}$/i;

/** The full id of a commit: 40 hex digits. */
export const FULL_COMMIT_PATTERN: RegExp = /^[0-9a-f]{40}$/i;
