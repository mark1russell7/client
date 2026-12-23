/**
 * The rules of comments and threads, as pure functions with no I/O.
 *
 * - The order of the comments is their time, then their id. The clocks of two hosts can differ, so a new reply gets a
 *   time after the last comment of its thread (`timeAfter`).
 * - An edit, a reaction and the end of a thread give a new record. A call that changes nothing gives the same record.
 * - A comment is unread for a person when a different person wrote it after the read mark. It is also after the last
 *   comment of the person in the thread, because a reply shows that its writer saw the thread.
 * - A read mark does not go back: `laterMark` keeps the later one, in any order of the writes.
 * - The mark has the count of the comments. Thus a late comment with an earlier place is also unread.
 */

import { COMMENT_REACTIONS_MAX, COMMENT_VERSIONS_MAX, type CommentDoc, type CommentReaction, type ReadMark, type ReadMarksDoc } from "./records.js";

/** The place of a comment in the order: its time and its id. */
type Place = { readonly at: string; readonly id: string };

/** This function gives the order of two texts by their code units, so the order is the same on each host. */
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** This function gives the order of two comments: the older one first. */
export const commentOrder = (a: Place, b: Place): number => byText(a.at, b.at) || byText(a.id, b.id);

/** One thread: its first comment and its replies, the oldest first. */
export interface CommentThread {
  readonly first: CommentDoc;
  readonly replies: readonly CommentDoc[];
}

/** This function gives the comments of a thread, the oldest first. */
export const threadComments = (thread: CommentThread): readonly CommentDoc[] => [thread.first, ...thread.replies];

/**
 * This function gives the threads of the comments of a target, the thread with the oldest first comment first. A reply
 * with no first comment in the list is not in a thread, so it is not in the answer.
 */
export function threadsOf(comments: readonly CommentDoc[]): CommentThread[] {
  const threads = new Map<string, { first: CommentDoc; replies: CommentDoc[] }>();
  const ordered = [...comments].sort(commentOrder);
  for (const doc of ordered) if (doc.thread === undefined) threads.set(doc.id, { first: doc, replies: [] });
  for (const doc of ordered) if (doc.thread !== undefined) threads.get(doc.thread)?.replies.push(doc);
  return [...threads.values()];
}

/** This function gives the time of a new reply: the time `now`, or one millisecond after the last comment of the thread. */
export function timeAfter(now: Date, last: string): string {
  return new Date(Math.max(now.getTime(), Date.parse(last) + 1)).toISOString();
}

/** This function gives the number of the text of a comment: 1 for the first text, and one more for each edit. */
export const editionOf = (doc: CommentDoc): number => (doc.versions?.length ?? 0) + 1;

/** This function tells if a comment keeps no more earlier texts. */
export const historyFull = (doc: CommentDoc): boolean => (doc.versions?.length ?? 0) >= COMMENT_VERSIONS_MAX;

/** This function gives the next revision of a record. */
const next = <T extends { readonly revision: number }>(doc: T): T => ({ ...doc, revision: doc.revision + 1 });

/** This function gives the comment with a new text. The text before the edit goes to the end of `versions`. The same text gives the same record. */
export function withText(doc: CommentDoc, text: string, mentions: readonly string[], at: string): CommentDoc {
  if (text === doc.text) return doc;
  const { mentions: _old, ...rest } = next(doc);
  const versions = [...(doc.versions ?? []), { text: doc.text, at: doc.editedAt ?? doc.at }];
  return { ...rest, text, ...(mentions.length === 0 ? {} : { mentions }), versions, editedAt: at };
}

/** This function ends a thread or opens it again. The first end of a thread stays, so a second person that ends it changes nothing. */
export function withEnd(first: CommentDoc, resolved: boolean, by: string, at: string): CommentDoc {
  if ((first.resolved !== undefined) === resolved) return first;
  const { resolved: _end, ...open } = next(first);
  return resolved ? { ...open, resolved: { by, at } } : open;
}

/** This function tells if a comment has no room for a new kind of reaction. */
export const reactionsFull = (doc: CommentDoc, reaction: string): boolean =>
  (doc.reactions?.length ?? 0) >= COMMENT_REACTIONS_MAX && !doc.reactions!.some((one) => one.reaction === reaction);

/**
 * This function adds the reaction of a person to a comment, or takes it away. A reaction stays in the place of its first
 * use. A reaction with no person goes away.
 */
export function withReaction(doc: CommentDoc, reaction: string, by: string, on: boolean): CommentDoc {
  const before = doc.reactions ?? [];
  const given = before.find((one) => one.reaction === reaction);
  if ((given?.by.includes(by) ?? false) === on) return doc;
  const persons = on ? [...(given?.by ?? []), by].sort(byText) : given!.by.filter((person) => person !== by);
  const changed: CommentReaction = { reaction, by: persons };
  const reactions = (given === undefined ? [...before, changed] : before.map((one) => (one === given ? changed : one))).filter((one) => one.by.length > 0);
  const { reactions: _old, ...rest } = next(doc);
  return reactions.length === 0 ? rest : { ...rest, reactions };
}

/** A name after an `@` that starts a word. The texts `ana@example.com` and `@ana/tools` have no such name. */
const NAMED = /(?<![\p{L}\p{N}_.@/-])@([\p{L}\p{N}_-]{1,64})(?![\p{L}\p{N}_@-]|\/[\p{L}\p{N}])/gu;

/** This function gives a name without the `-` and `_` at its end. It reads each character one time. */
function withoutEndMarks(name: string): string {
  let end = name.length;
  while (end > 0 && (name[end - 1] === "-" || name[end - 1] === "_")) end--;
  return name.slice(0, end);
}

/**
 * This function gives the persons that a text names with `@<id>`, in the order of the text, each one time. Only a person of
 * `persons` is a mention, so give only the persons that can read the target. The capitals of the name do not count.
 */
export function mentionsIn(text: string, persons: Iterable<string>): string[] {
  const known = new Map([...persons].map((id) => [id.toLowerCase(), id]));
  const found = new Set<string>();
  for (const [, name = ""] of text.matchAll(NAMED)) {
    const person = known.get(name.toLowerCase()) ?? known.get(withoutEndMarks(name.toLowerCase()));
    if (person !== undefined) found.add(person);
  }
  return [...found];
}

/** This function gives the later one of two marks: by time, then by id, then by count. Its result does not depend on the order. */
export function laterMark(a: ReadMark, b: ReadMark): ReadMark {
  return (commentOrder(a, b) || a.n - b.n) >= 0 ? a : b;
}

/**
 * This function gives the mark of a reader that saw `n` comments of a thread, up to the comment `last`. It gives
 * undefined when the thread has no comment with that id. The count stays in the range of the comments up to `last`.
 */
export function markAt(thread: CommentThread, last: string, n: number): ReadMark | undefined {
  const comments = threadComments(thread);
  const index = comments.findIndex(({ id }) => id === last);
  if (index < 0) return undefined;
  return { at: comments[index]!.at, id: last, n: Math.min(Math.max(1, Math.trunc(n)), index + 1) };
}

/** This function gives the marks of a reader with more marks. A mark does not go back. With no change, it gives the same record. */
export function withMarks(doc: ReadMarksDoc, added: ReadMarksDoc["threads"]): ReadMarksDoc {
  const marks = new Map(doc.threads.map(({ thread, mark }) => [thread, mark]));
  let changed = false;
  for (const { thread, mark } of added) {
    const before = marks.get(thread);
    const later = before === undefined ? mark : laterMark(before, mark);
    if (later === before) continue;
    marks.set(thread, later);
    changed = true;
  }
  if (!changed) return doc;
  return { ...next(doc), threads: [...marks].map(([thread, mark]) => ({ thread, mark })).sort((a, b) => byText(a.thread, b.thread)) };
}

/** This function gives the count of the comments of a thread that a person did not read. */
export function unreadOf(thread: CommentThread, reader: string, mark: ReadMark | undefined): number {
  const comments = threadComments(thread);
  const own = comments.findLastIndex(({ by }) => by === reader);
  const marked = mark === undefined ? -1 : comments.findLastIndex((doc) => commentOrder(doc, mark) <= 0);
  const after = comments.slice(Math.max(own, marked) + 1).length;
  // The comments that came in before the mark, after the time of the mark. An own comment after the mark shows a later read.
  const late = mark !== undefined && marked > own ? Math.max(0, marked + 1 - mark.n) : 0;
  return after + late;
}
