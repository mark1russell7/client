/**
 * The ref of a pull request as text: a parser, a formatter and a search in a free text.
 *
 * A person and a program write the same pull request in some forms: `12`, `#12`, `owner/name#12`, and its URL. This file
 * reads each form, and it writes each form. Each function is pure: no process, no request, and no other module at run time.
 *
 * GitHub compares the name of a repository with no case. Thus the parser gives the repository in lower case, and two refs of
 * one pull request are equal.
 */

import type { PullRef } from "./states.js";

/** The ref of a pull request from a text. A text can name no repository, for example `#12`: then `repo` is absent. */
export interface PullTextRef {
  /** The repository as `owner/name`, in lower case. */
  readonly repo?: string;
  readonly number: number;
}

/** The form of a ref: `12`, `#12`, `owner/name#12`, or `https://github.com/owner/name/pull/12`. */
export type PullRefForm = "number" | "hash" | "short" | "url";

/** Each form of a ref. */
export const PULL_REF_FORMS: readonly PullRefForm[] = ["number", "hash", "short", "url"];

/** The defaults of a search in a text: the repository or the owner that the text does not name. */
export interface FindPullRefsOptions {
  /** The repository (`owner/name`) of `#12` and `PR 12`. Without it, the search leaves these forms out. */
  readonly repo?: string | undefined;
  /** The owner of `name#12`. Without it, the search leaves this form out. */
  readonly owner?: string | undefined;
}

const PLAIN = /^#?(\d+)$/;
const SHORT = /^([\w.-]+)\/([\w.-]+)#(\d+)$/;
/** The page of a pull request, also one of its tabs (`/files`), with a query or a fragment. */
const PAGE = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(?:[/?#]\S*)?$/i;
/** The address in the REST API, as the field `url` of an answer gives it. */
const REST = /^https?:\/\/api\.github\.com\/repos\/([\w.-]+)\/([\w.-]+)\/pulls\/(\d+)(?:[/?#]\S*)?$/i;

/** The URL of a pull request that ends after its number: the next character is no letter, no digit, and no mark that goes on with the path. */
const PAGE_END = /^(?:https?:\/\/)?(?:(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+\/pull|api\.github\.com\/repos\/[\w.-]+\/[\w.-]+\/pulls)\/\d+(?![A-Za-z\d/?#])/i;

/** One place in a free text. A URL comes first, so the search reads no part of a URL as another form. */
const PLACES =
  /(?<url>(?:https?:\/\/|(?<![\w.@/-])(?:www\.)?github\.com\/)[^\s<>()[\]"'`,;|]+)|(?<![\w./@-])(?:(?<owner>[\w.-]+)\/)?(?<name>[\w.-]+)#(?<named>\d+)(?!\w)|(?<![\w/&#-])(?:PR #?|#)(?<plain>\d+)(?!\w)/g;

/** This function gives the number of a pull request from its digits, or undefined. A number is 1 or more, with no zero before it. */
function numberOfDigits(digits: string | undefined): number | undefined {
  if (digits === undefined || digits.startsWith("0")) return undefined;
  const number = Number(digits);
  return Number.isSafeInteger(number) ? number : undefined;
}

/** This function gives `owner/name` in lower case, with no `.git` at its end. A part that is only dots names no repository. */
function repoOf(owner: string, name: string): string | undefined {
  const bare = name.replace(/\.git$/i, "");
  return /^\.*$/.test(owner) || /^\.*$/.test(bare) ? undefined : `${owner}/${bare}`.toLowerCase();
}

/**
 * This function takes the marks of a sentence off the end of a URL. It is a loop: the pattern `[.:!?*]+$` starts again at each mark
 * of a long row of marks, so its time grows with the square of the row.
 */
function withoutEndMarks(url: string): string {
  let end = url.length;
  while (end > 0 && ".:!?*".includes(url.charAt(end - 1))) end -= 1;
  return url.slice(0, end);
}

/** This function gives the part of a URL in a text that names the pull request: the text after the number, for example `_` or `-fixed`, goes off. */
function pullUrlOf(url: string): string {
  return PAGE_END.exec(url)?.[0] ?? withoutEndMarks(url);
}

/** This function gives the ref of a repository and digits, or undefined when one of them is not correct. */
function refOf(owner: string, name: string, digits: string): PullRef | undefined {
  const repo = repoOf(owner, name);
  const number = numberOfDigits(digits);
  return repo === undefined || number === undefined ? undefined : { repo, number };
}

/**
 * This function reads one ref: `12`, `#12`, `owner/name#12`, the URL of the page, or the URL in the REST API. The scheme of a
 * page URL is optional. The spaces around the ref do not count.
 *
 * The whole text must be the ref. For each other text, the result is undefined: a branch name, the URL of an issue, the number
 * 0, or a page on another host. To search a longer text, use `findPullRefs`.
 */
export function parsePullRef(text: string): PullTextRef | undefined {
  const trimmed = text.trim();
  const plain = PLAIN.exec(trimmed);
  if (plain !== null) {
    const number = numberOfDigits(plain[1]);
    return number === undefined ? undefined : { number };
  }
  const named = SHORT.exec(trimmed) ?? PAGE.exec(trimmed) ?? REST.exec(trimmed);
  return named === null ? undefined : refOf(named[1]!, named[2]!, named[3]!);
}

/**
 * This function writes a ref in one form. `parsePullRef` reads each form back. The function keeps the case of the repository,
 * because a person reads the text. It throws a `RangeError` for a number that is not a whole number of 1 or more. The forms
 * `short` and `url` name the repository, so a ref with no `owner/name` throws also. A repository that the parser refuses throws, for
 * example `../name`.
 */
export function formatPullRef(ref: PullTextRef, form: PullRefForm): string {
  if (!Number.isSafeInteger(ref.number) || ref.number < 1) throw new RangeError(`a pull request number must be a whole number of 1 or more, not ${ref.number}`);
  if (form === "number") return String(ref.number);
  if (form === "hash") return `#${ref.number}`;
  const repo = ref.repo ?? "";
  const [, owner, name] = /^([\w.-]+)\/([\w.-]+)$/.exec(repo) ?? [];
  if (owner === undefined || name === undefined || repoOf(owner, name) === undefined) throw new RangeError(`the form ${form} needs a repository as owner/name, not ${JSON.stringify(ref.repo)}`);
  return form === "short" ? `${repo}#${ref.number}` : `https://github.com/${repo}/pull/${ref.number}`;
}

/**
 * This function gives each pull request that a free text names, one time, in the order of the text. It reads the URLs and
 * `owner/name#12`. With the option `owner` it reads `name#12` also, and with the option `repo` it reads `#12` and `PR 12`.
 *
 * GitHub gives issues and pull requests one sequence of numbers. Thus `#12` in a text can be an issue, and only a request
 * to GitHub can tell it.
 */
export function findPullRefs(text: string, options: FindPullRefsOptions = {}): PullRef[] {
  const found = new Map<string, PullRef>();
  const own = options.repo?.split("/") ?? [];
  for (const match of text.matchAll(PLACES)) {
    const { url, owner, name, named, plain } = match.groups!;
    let ref: PullTextRef | undefined;
    if (url !== undefined) ref = parsePullRef(pullUrlOf(url));
    else if (name !== undefined) {
      // With no owner, a name starts with a letter: `2#12` is a number in a table more often than a repository.
      const ownerName = owner ?? (/^[A-Za-z]/.test(name) ? options.owner : undefined);
      ref = ownerName === undefined ? undefined : refOf(ownerName, name, named!);
    } else if (own.length === 2) ref = refOf(own[0]!, own[1]!, plain!);
    if (ref?.repo !== undefined) found.set(`${ref.repo}#${ref.number}`, { repo: ref.repo, number: ref.number });
  }
  return [...found.values()];
}
