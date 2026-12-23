/**
 * The context of a question to the copilot: the page, the open project, the open record and the selected text, as data.
 *
 * - The page sends the context with each question, in the field `context` of `copilot.say`. The host checks the project
 *   again with the rights of the person, so an address gives no new right.
 * - The host knows its addresses, so the host reads the open record of a page from them.
 * - This module uses no API of a browser, and it imports nothing at run time. So a page can use it.
 */

/** The most characters of the title of a page or a record, of the id of a record, and of the selected text. */
export const SEEN_MAX = { title: 200, id: 200, selection: 2_000 } as const;

/** The open record of a page. The host names the kinds of its records. */
export interface SeenRecord {
  readonly kind: string;
  readonly id: string;
}

/** What the person sees when the person asks. */
export interface CopilotSeen {
  /** The path of the page with its query and its hash. */
  readonly page: string;
  readonly title?: string | undefined;
  readonly device?: string | undefined;
  /** The id of the open project. */
  readonly project?: string | undefined;
  readonly record?: SeenRecord | undefined;
  /** The text that the person selected on the page. */
  readonly selection?: string | undefined;
  /** The last errors and failed calls of the page. The host gives them their form. */
  readonly records?: readonly unknown[] | undefined;
}

/** This function gives the name of the page of a context, for the person: its title, or its path. */
export function seenPage(seen: Pick<CopilotSeen, "page" | "title">): string {
  return seen.title ?? seen.page.replace(/[?#].*$/s, "");
}
