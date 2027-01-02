/**
 * `@procedures/git/push-remote`: the GitHub repository of a push. A guard of a push uses it before the push starts, for
 * example to know if the repository is public.
 *
 * A remote can hold a credential in its URL. Thus the functions give only the owner and the name of the repository. The
 * procedure `git.push.repo` gives the same answer as `pushRepo`. This entry point registers no procedures.
 */

import { withoutEndSlash } from "@mark1russell7/files/url-path";
import { askGit, type GitAnswer } from "./ask.js";

/** The default time limit of one read of git, in milliseconds. */
export const PUSH_REMOTE_MS: number = 2_000;

/** The hosts of GitHub. `ssh.github.com` takes SSH on the port 443. */
const GITHUB_HOSTS: ReadonlySet<string> = new Set(["github.com", "www.github.com", "ssh.github.com"]);

/** The parts of a URL with a scheme: the scheme, the host and the path. */
const URL_FORM = /^([a-z][a-z+]*):\/\/(?:[^@/]*@)?([^/:]+)(?::\d*)?\/(.*)$/i;
/** The parts of the scp form, `<user>@<host>:<path>`, and of a URL with no scheme: the host and the path. */
const SCP_FORM = /^(?:[^@/:]+@)?([^/:@]+)[:/](.*)$/;

/**
 * This function gives the GitHub repository (`<owner>/<name>`) of the URL of a remote, or `undefined` for a URL of a
 * different host. It reads the HTTPS, SSH and scp forms, the hosts `www.github.com` and `ssh.github.com` (the port 443), and
 * a path that starts with a slash. For SSH, an alias of the host counts, for example `github.com-work`.
 */
export function gitHubRepoOf(url: string): string | undefined {
  const form = URL_FORM.exec(url);
  const scp = form === null ? SCP_FORM.exec(url) : null;
  const [scheme, host, path] = form !== null ? [form[1], form[2], form[3]] : ["ssh", scp?.[1], scp?.[2]];
  if (scheme === undefined || host === undefined || path === undefined) return undefined;
  const name = host.toLowerCase();
  // Only a configuration of SSH has aliases. In another URL, such a name is a different host.
  const alias = /^(?:ssh|git\+ssh|ssh\+git)$/i.test(scheme) && name.startsWith("github.com-");
  if (!GITHUB_HOSTS.has(name) && !alias) return undefined;
  const found = /^\/*([\w.-]+)\/+([\w.-]+?)(?:\.git)?\/*$/.exec(path);
  return found === null ? undefined : `${found[1]}/${found[2]}`;
}

/**
 * This function gives the repository (`<owner>/<name>`) of a short name, a path or a URL, or `undefined` when a part is
 * missing. It is for a value that a person typed for a repository, for example the value of `gh --repo`. `gh` also takes
 * `<host>/<owner>/<name>`, so the last two parts count and the host does not. For the URL of a remote, use `gitHubRepoOf`,
 * which refuses a different host.
 */
export function ownerRepoOf(value: string): string | undefined {
  const path = value
    .trim()
    .replace(/^(?:https?|ssh):\/\//i, "")
    .replace(/^(?:[^@/]+@)?github\.com(?:-[^/:]*)?[:/](?:\d+\/)?/i, "");
  const parts = withoutEndSlash(path)
    .replace(/\.git$/, "")
    .split("/")
    .filter((part) => part !== "");
  return parts.length < 2 ? undefined : parts.slice(-2).join("/");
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
 * no fault, so the span of git has no error (`askGit`). A git that fails or passes its time limit also gives `undefined`, with
 * a record of the fault. The function does not then name the repository of another remote.
 */
export async function pushRepo(folder: string, options: PushRepoOptions = {}): Promise<string | undefined> {
  const { remote, timeoutMs = PUSH_REMOTE_MS, signal } = options;
  // No process takes a text with a zero byte.
  if (folder.includes("\0") || remote?.includes("\0") === true) return undefined;
  const ask = (...args: string[]): Promise<GitAnswer> => askGit(args, { cwd: folder, timeout: timeoutMs, signal });
  const target = remote ?? (await defaultPushRemote(ask));
  if (target === undefined) return undefined;
  const urls = await ask("remote", "get-url", "--push", "--all", "--", target);
  if (urls.kind !== "yes") return undefined;
  const repos = new Set(urls.text.trim().split(/\r?\n/).map((url) => gitHubRepoOf(url.trim())));
  return repos.size === 1 ? [...repos][0] : undefined;
}

/**
 * This function gives the remote of a `git push` that names none, in the order of git: the `pushRemote` of the branch,
 * `remote.pushDefault`, the `remote` of the branch, the only remote, and then `origin`. A detached `HEAD` has no branch, and
 * `remote.pushDefault` counts there too. A read that fails gives `undefined`: then no remote is sure.
 */
async function defaultPushRemote(ask: (...args: string[]) => Promise<GitAnswer>): Promise<string | undefined> {
  const head = await ask("symbolic-ref", "-q", "HEAD");
  if (head.kind === "fault") return undefined;
  const config = await ask("config", "-z", "--get-regexp", "^(branch\\..*\\.(pushremote|remote)|remote\\.pushdefault)$");
  if (config.kind === "fault") return undefined;
  const values = new Map<string, string>();
  for (const entry of config.kind === "yes" ? config.text.split("\0") : []) {
    // `<key>` and `<value>` have a new line between them. The last value of a key counts.
    const end = entry.indexOf("\n");
    if (end > 0) values.set(entry.slice(0, end), entry.slice(end + 1));
  }
  const ref = head.kind === "yes" ? head.text.trim() : "";
  const branch = ref.startsWith("refs/heads/") ? `branch.${ref.slice("refs/heads/".length)}` : undefined;
  const named =
    (branch === undefined ? undefined : values.get(`${branch}.pushremote`)) ||
    values.get("remote.pushdefault") ||
    (branch === undefined ? undefined : values.get(`${branch}.remote`));
  if (named) return named;
  const remotes = await ask("remote");
  if (remotes.kind === "fault") return undefined;
  const names = remotes.kind === "yes" ? remotes.text.split(/\r?\n/).filter((name) => name !== "") : [];
  return names.length === 1 ? names[0] : "origin";
}
