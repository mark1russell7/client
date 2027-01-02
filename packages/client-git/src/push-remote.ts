/**
 * `@procedures/git/push-remote`: the GitHub repository of a push. A guard of a push uses it before the push starts, for
 * example to know if the repository is public.
 *
 * A remote can hold a credential in its URL. Thus the functions give only the owner and the name of the repository. The
 * procedure `git.push.repo` gives the same answer as `pushRepo`. This entry point registers no procedures.
 *
 * The owner and the name keep their letter case. GitHub does not examine the case, so compare two of them in lower case.
 */

import { withoutEndSlash } from "@mark1russell7/files/url-path";
import { askGit } from "./ask.js";

/** The default time limit of one read of git, in milliseconds. */
export const PUSH_REMOTE_MS: number = 2_000;

/**
 * This function gives the GitHub repository (`<owner>/<name>`) of the URL of a remote, or `undefined` for a URL of a
 * different host. It reads the HTTPS, SSH and scp forms. An alias of the host, for example `github.com-work`, counts.
 */
export function gitHubRepoOf(url: string): string | undefined {
  const found = /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?github\.com(?:-[^/:]*)?(?::\d+(?=\/))?[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url);
  return found === null ? undefined : `${found[1]}/${found[2]}`;
}

/** A host of GitHub, or an alias of it in the configuration of SSH. */
const GITHUB_HOST = /^(?:(?:www\.|ssh\.)?github\.com|github\.com-[^/:]*)$/i;

/**
 * This function gives the repository (`<owner>/<name>`) of a short name, a path or a URL, or `undefined` when a part is
 * missing. It is for a value that a person typed for a repository, for example the value of `gh --repo`. `gh` also takes
 * `<host>/<owner>/<name>`, so the last two parts count and the host does not. After a host of GitHub, the first two parts
 * count, so the address of a page of the repository works too. A user, a password and a port never come back. For the URL of a
 * remote, use `gitHubRepoOf`, which refuses a different host.
 */
export function ownerRepoOf(value: string): string | undefined {
  const text = value.trim().replace(/[?#].*$/s, "");
  const address = text.replace(/^[a-z][a-z+]*:\/\//i, "");
  // The user and the password of each host go first, so they are in no part
  const place = address.replace(/^[^/]*@/, "");
  // After the host of a URL comes a port. In the scp form, the path comes there, and digits are a port only before a whole path
  const path = address === text ? place.replace(/^([^/:]+):(?:\d+\/(?=[^/]+\/+[^/]))?/, "$1/") : place.replace(/^([^/:]+):\d*(?=\/|$)/, "$1");
  const parts = withoutEndSlash(path)
    .split("/")
    .filter((part) => part !== "");
  const gitHub = GITHUB_HOST.test(parts[0] ?? "");
  // A URL and a text with a user or a colon start with a host, and a host is no owner
  const named = gitHub || address !== text || place !== address || path !== place ? parts.slice(1) : parts;
  const [owner, name] = gitHub ? named : named.slice(-2);
  const found = [owner ?? "", (name ?? "").replace(/\.git$/, "")];
  return found.every((part) => part !== "" && part !== "." && part !== ".." && !/[@:]/.test(part)) ? found.join("/") : undefined;
}

/** The options of `pushRepo`. */
export interface PushRepoOptions {
  /** The remote that the push names. With no name, the push remote of the branch counts, as in `git push`. */
  readonly remote?: string | undefined;
  /** The time limit of each read of git, in milliseconds. The default is `PUSH_REMOTE_MS`. */
  readonly timeoutMs?: number | undefined;
  /** The abort of the caller. */
  readonly signal?: AbortSignal | undefined;
}

/**
 * This function gives the GitHub repository (`<owner>/<name>`) that a `git push` in a folder goes to.
 *
 * git gives the URL, so a linked worktree, a `pushurl` and an `insteadOf` count. The result is `undefined` when there is no
 * one sure answer: no folder, no such remote, a different host, or push URLs that name two repositories. Such an answer is
 * no fault, so the span of git has no error (`askGit`).
 */
export async function pushRepo(folder: string, options: PushRepoOptions = {}): Promise<string | undefined> {
  const { remote, timeoutMs = PUSH_REMOTE_MS, signal } = options;
  // No process takes a text with a zero byte.
  if (folder.includes("\0") || remote?.includes("\0") === true) return undefined;
  const git = async (...args: string[]): Promise<string | undefined> => {
    const answer = await askGit(args, { cwd: folder, timeout: timeoutMs, signal });
    return answer.kind === "yes" ? answer.text.trim() : undefined;
  };
  const defaultRemote = async (): Promise<string> => {
    const ref = await git("symbolic-ref", "-q", "HEAD");
    return (ref ? await git("for-each-ref", "--format=%(push:remotename)", ref) : undefined) || "origin";
  };
  const urls = await git("remote", "get-url", "--push", "--all", "--", remote ?? (await defaultRemote()));
  if (!urls) return undefined;
  const repos = new Set(urls.split(/\r?\n/).map((url) => gitHubRepoOf(url.trim())));
  return repos.size === 1 ? [...repos][0] : undefined;
}
