/**
 * The server half of the procedures of the comments.
 *
 * - A comment has the rights of its target. The host gives the workspace of a target, and `@procedures/access` decides.
 * - A caller that cannot read the target gets `NOT_FOUND`, the same answer as for a target that is absent.
 * - Only the writer of a comment changes its text. Each person that can comment can end a thread and open it again.
 * - A write uses the revision that it read. When a different write came first, the call reads again, and then decides
 *   again. An edit of an old text gives `CONFLICT`, so no edit goes over a text that its writer did not see.
 * - A notice or an event that fails does not undo the comment. The failure is a log record.
 */

import { subjectOf as accessSubjectOf, type AccessSubject } from "@procedures/access";
import { canIn, personSubject, type WorkspaceModel } from "@procedures/access/workspaces";
import type { ProcedureContext } from "@procedures/client";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { Clock } from "@mark1russell7/service/clock";
import { COMMENT_TEXT_MAX, commentOf, commentText, marksOf, type CommentDoc, type CommentReaction, type CommentTarget, type CommentVersion, type ReadMark, type ReadMarksDoc, type TargetRef, type ThreadEnd } from "./records.js";
import { editionOf, historyFull, markAt, mentionsIn, reactionsFull, threadComments, threadsOf, timeAfter, unreadOf, withEnd, withMarks, withReaction, withText, type CommentThread } from "./rules.js";
import { hostCaller, type CommentStore, type HostCall } from "./store.js";

/** The facts of a target that the host gives. */
export interface TargetFacts {
  /** The workspace that the target is in. Its access model decides each right. */
  readonly workspace: string;
  /** The version of the target at this time. A new thread keeps it, for `locate`. */
  readonly version?: number | undefined;
  /**
   * This function gives the pointer of a part at this time from its pointer at a version, or undefined when the part is
   * gone. Thus a comment follows a part that has a new name. The default gives the same pointer.
   */
  readonly locate?: ((pointer: string, version: number | undefined) => string | undefined) | undefined;
}

/** The notice of a mention for one person. */
export interface CommentNotice {
  /** The person that gets the notice. */
  readonly to: string;
  /** The person that wrote the comment. */
  readonly by: string;
  readonly target: CommentTarget;
  readonly thread: string;
  readonly comment: string;
  readonly at: string;
  /** The full text of the comment. The host cuts it to the length of its channel. */
  readonly text: string;
}

/** The types of the events of the comments. */
export type CommentEventType = "comment.added" | "comment.edited" | "comment.reacted" | "thread.resolved" | "thread.reopened";

/** One change of a comment, for the event log of the host. It has no text. */
export interface CommentEvent {
  readonly type: CommentEventType;
  readonly target: CommentTarget;
  readonly thread: string;
  readonly comment: string;
  /** The revision of the comment after the change. With the id of the comment, it is unique. */
  readonly revision: number;
  readonly by: string;
  readonly at: string;
}

/** The settings of the comments of a host. */
export interface CommentsHostOptions {
  readonly store: CommentStore;
  /** This function gives the facts of a target, or undefined when the target is absent. */
  readonly target: (target: TargetRef) => TargetFacts | undefined | Promise<TargetFacts | undefined>;
  /** The model of the workspaces, or a function that gives it for each call. It decides each right. */
  readonly workspaces: WorkspaceModel | (() => WorkspaceModel | Promise<WorkspaceModel>);
  /** The right that a person needs in the workspace of the target to comment. The default is `write`. */
  readonly commentRight?: "read" | "write" | undefined;
  /** The subject of the principal of a call. The default is `subjectOf` of `@procedures/access`. */
  readonly subjectOf?: ((principal: ProcedureContext["principal"]) => AccessSubject) | undefined;
  /** The id of the writer of a comment. The default is the user of the subject. A caller with no writer id only reads. */
  readonly writerOf?: ((subject: AccessSubject) => string | undefined) | undefined;
  /** This function sends the notice of a mention. The writer gets no notice of its own comment. */
  readonly notify?: ((notice: CommentNotice) => unknown) | undefined;
  /** This function gets each change after its write, for example to append it to an event log. */
  readonly onEvent?: ((event: CommentEvent) => unknown) | undefined;
  /** The most characters of a comment, up to 20000. The default is 20000. */
  readonly textMax?: number | undefined;
  /** The time budget of each call of the host, in milliseconds. The default is 5000. */
  readonly hostBudgetMs?: number | undefined;
  /** The timer of the time budget. A test gives a fake clock of `@mark1russell7/algebra/clock`. */
  readonly hostClock?: Clock | undefined;
  /** The time of a write. The default is the time of the platform. */
  readonly now?: (() => Date) | undefined;
  /** The random part of the id of a comment: small letters and digits. The default is random. */
  readonly random?: (() => string) | undefined;
}

/** The code of a refused call: a word for a program. The problems have the words for a person. */
export type CommentRefusalCode = "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "INVALID";

/** The answer of a refused call. */
export interface CommentRefusal {
  readonly ok: false;
  readonly code: CommentRefusalCode;
  /** Each problem with the JSON Pointer of its field in the input. */
  readonly problems: readonly { readonly pointer: string; readonly words: string }[];
}

/** A comment for a reader. */
export interface CommentView {
  readonly id: string;
  readonly by: string;
  readonly at: string;
  readonly text: string;
  /** The number of the text: 1 for the first one. `comments.edit` needs it as its base. */
  readonly edition: number;
  readonly editedAt?: string | undefined;
  readonly mentions: readonly string[];
  readonly reactions: readonly CommentReaction[];
  /** The earlier texts, the oldest first. Only an answer with `history` has it. */
  readonly versions?: readonly CommentVersion[] | undefined;
}

/** A thread for a reader. */
export interface ThreadView {
  /** The id of the first comment. */
  readonly id: string;
  /** The JSON Pointer of the part at this time. A thread on the whole target has none. */
  readonly pointer?: string | undefined;
  /** True when the target does not have the part at this time. The pointer is then the pointer of the first comment. */
  readonly gone: boolean;
  readonly resolved?: ThreadEnd | undefined;
  /** The comments, the oldest first. The first one starts the thread. */
  readonly comments: readonly CommentView[];
  /** The count of the comments that the caller did not read. A caller with no id has no read mark, so its count is 0. */
  readonly unread: number;
}

/** The input of `comments.list`. */
export interface CommentsListInput {
  readonly target: CommentTarget;
  readonly state?: "open" | "resolved" | undefined;
  readonly history?: boolean | undefined;
  readonly after?: string | undefined;
  readonly limit?: number | undefined;
}

/** The answer of `comments.list`. */
export type CommentsListOutput =
  | {
      readonly ok: true;
      readonly threads: readonly ThreadView[];
      /** The count of the threads that match, before the cut of `after` and `limit`. */
      readonly total: number;
      /** The count of the matching threads with an unread comment. */
      readonly unread: number;
      /** The value of `after` for the next part. The last part has none. */
      readonly next?: string | undefined;
      /** True when the caller can comment on the target. */
      readonly canComment: boolean;
    }
  | CommentRefusal;

/** The input of `comments.add`: a target for a new thread, or a target and a thread for a reply. */
export interface CommentsAddInput {
  readonly target: CommentTarget;
  readonly thread?: string | undefined;
  readonly text: string;
  readonly sendId?: string | undefined;
}

/** The answer of `comments.add`. */
export type CommentsAddOutput =
  | {
      readonly ok: true;
      readonly thread: string;
      readonly comment: CommentView;
      /** True when the store had a comment of this send already. The answer has that comment. */
      readonly repeated: boolean;
    }
  | CommentRefusal;

/** The input of `comments.edit`. */
export interface CommentsEditInput {
  readonly target: TargetRef;
  readonly id: string;
  readonly text: string;
  readonly base: number;
}

/** The input of `comments.resolve`. */
export interface CommentsResolveInput {
  readonly target: TargetRef;
  readonly thread: string;
  readonly resolved: boolean;
}

/** The input of `comments.react`. */
export interface CommentsReactInput {
  readonly target: TargetRef;
  readonly id: string;
  readonly reaction: string;
  readonly on: boolean;
}

/** The answer of a change of one comment. */
export type CommentsChangeOutput =
  | {
      readonly ok: true;
      readonly comment: CommentView;
      /** The end of the thread. Only the first comment of an ended thread has it. */
      readonly resolved?: ThreadEnd | undefined;
      /** False when the comment had this state already. The store has no new write then. */
      readonly changed: boolean;
    }
  | CommentRefusal;

/** The input of `comments.markRead`: the last comment that the caller saw in each thread, and the count that it saw. */
export interface CommentsMarkReadInput {
  readonly target: TargetRef;
  readonly threads: readonly { readonly thread: string; readonly last: string; readonly count: number }[];
}

/** The answer of `comments.markRead`. */
export type CommentsMarkReadOutput =
  | {
      readonly ok: true;
      /** The count of the unread comments of each thread of the call after the mark. An unknown thread is absent. */
      readonly threads: readonly { readonly thread: string; readonly unread: number }[];
      readonly changed: boolean;
    }
  | CommentRefusal;

/** The default and the largest count of the threads of one answer. */
export const LIST_LIMIT = 200;
export const LIST_LIMIT_MAX = 1000;

/** The most tries of a write. Each try reads the record again after a different write came first. */
const WRITE_TRIES = 8;

/** The words for a target that is absent or that the caller cannot read. They are the same, so a caller learns nothing. */
const NO_TARGET = "you can read no target with this kind and this id";

const refusal = (code: CommentRefusalCode, pointer: string, words: string): CommentRefusal => ({ ok: false, code, problems: [{ pointer, words }] });
const noComment = (pointer: string): CommentRefusal => refusal("NOT_FOUND", pointer, "the target has no comment with this id. Read the comments again");
const busy = (): CommentRefusal => refusal("CONFLICT", "", "different writes changed the record at the same time. Do the call again");

/** This function gives the reference of a target with no pointer. */
const refOf = ({ kind, id }: TargetRef): TargetRef => ({ kind, id });

/** The rights and the facts of one call. */
interface Site {
  readonly call: HostCall;
  readonly options: CommentsHostOptions;
  readonly ref: TargetRef;
  readonly facts: TargetFacts;
  readonly model: WorkspaceModel;
  /** The person of the call. A caller with no person only reads. */
  readonly person: string | undefined;
  readonly canComment: boolean;
}

/** The host of the calls: its options, and the caller of its functions. With no options, each target is absent. */
export interface CommentsHost {
  readonly options: CommentsHostOptions | undefined;
  readonly call: HostCall;
}

/** This function gives the host of some options. A bad limit or a bad time budget is an error at the start of the host. */
export function commentsHost(options: CommentsHostOptions | undefined, budgetMs: number): CommentsHost {
  const max = options?.textMax;
  if (max !== undefined && (!Number.isInteger(max) || max < 1 || max > COMMENT_TEXT_MAX)) throw new RangeError(`The limit textMax must be an integer from 1 to ${COMMENT_TEXT_MAX}, found ${String(max)}`);
  return { options, call: hostCaller(budgetMs, options?.hostClock) };
}

/** This function gives the rights and the facts of a call, or `NOT_FOUND` for a target that the caller does not read. */
async function siteOf({ options, call }: CommentsHost, target: TargetRef, ctx: ProcedureContext): Promise<Site | CommentRefusal> {
  const absent = refusal("NOT_FOUND", "/target", NO_TARGET);
  if (options === undefined) return absent;
  const ref = refOf(target);
  const { workspaces, subjectOf = (principal) => accessSubjectOf(principal), writerOf = (subject) => subject.user } = options;
  const [facts, model] = await Promise.all([call("target", () => options.target(ref)), typeof workspaces === "function" ? call("workspaces", workspaces) : workspaces]);
  const subject = subjectOf(ctx.principal);
  if (facts === undefined || !canIn(model, "read", facts.workspace, subject)) return absent;
  return { call, options, ref, facts, model, person: writerOf(subject), canComment: canIn(model, options.commentRight ?? "write", facts.workspace, subject) };
}

/** A site of a person that can write. */
type WriterSite = Site & { readonly person: string };

/** This function gives the site of a call that writes a comment, or the refusal. */
async function writerSite(host: CommentsHost, target: TargetRef, ctx: ProcedureContext): Promise<WriterSite | CommentRefusal> {
  const site = await siteOf(host, target, ctx);
  if ("ok" in site) return site;
  if (site.person === undefined || !site.canComment) return refusal("FORBIDDEN", "/target", "you can read this target, and you cannot comment on it");
  return { ...site, person: site.person };
}

/** This function gives the pointer of a part at this time, or undefined when the part is gone. */
const locate = (facts: TargetFacts, pointer: string, version: number | undefined): string | undefined => (facts.locate === undefined ? pointer : facts.locate(pointer, version));

const timeOf = (site: Site): Date => site.options.now?.() ?? new Date();

/** This function gives the comments of a target or of one thread, each one checked. */
async function commentsOf(site: Site, thread?: string): Promise<CommentDoc[]> {
  const stored = await site.call("comments", () => site.options.store.comments(site.ref, thread));
  return stored.map((data) => commentOf(data, site.ref));
}

/** This function gives one thread, or undefined when the target has no first comment with the id. */
async function threadOf(site: Site, id: string): Promise<CommentThread | undefined> {
  return threadsOf(await commentsOf(site, id)).find(({ first }) => first.id === id);
}

/** This function gives one comment, or undefined. */
async function storedComment(site: Site, id: string): Promise<CommentDoc | undefined> {
  const data = await site.call("comment", () => site.options.store.comment(site.ref, id));
  if (data === undefined || data === null) return undefined;
  const doc = commentOf(data, site.ref);
  return doc.id === id ? doc : undefined;
}

/** This function gives the read marks of a person, or an empty record of revision 0 for a person with none. */
async function storedMarks(site: Site, reader: string): Promise<ReadMarksDoc> {
  const data = await site.call("marks", () => site.options.store.marks(site.ref, reader));
  return data === undefined || data === null ? { kind: "comment-marks", target: site.ref, reader, threads: [], revision: 0 } : marksOf(data, site.ref, reader);
}

const commit = (site: Site, doc: CommentDoc | ReadMarksDoc, before: number | null): Promise<boolean> => site.call("commit", () => site.options.store.commit({ doc, before }));

/** This function gives the view of a comment. */
function viewOf(doc: CommentDoc, history = false): CommentView {
  const { id, by, at, text, editedAt, mentions = [], reactions = [], versions = [] } = doc;
  return { id, by, at, text, edition: editionOf(doc), ...(editedAt === undefined ? {} : { editedAt }), mentions, reactions, ...(history ? { versions } : {}) };
}

/** This function gives the persons that a text can name: each person of the model that reads the target. */
function readersOf(site: Site): string[] {
  return site.model.people.map(({ id }) => id).filter((id) => canIn(site.model, "read", site.facts.workspace, personSubject(id)));
}

/**
 * This function tells the host about a change that the store has: one event, and one notice for each new mention. A
 * failure stays in the telemetry, because the comment is there. The calls run at the same time, each one in its budget.
 */
async function tell(site: WriterSite, type: CommentEventType, doc: CommentDoc, at: string, mentioned: readonly string[] = []): Promise<void> {
  const { notify, onEvent } = site.options;
  const thread = doc.thread ?? doc.id;
  const place = { target: doc.target, thread, comment: doc.id, by: site.person, at };
  const calls: Promise<unknown>[] = [];
  if (onEvent !== undefined) calls.push(site.call("onEvent", () => onEvent({ type, ...place, revision: doc.revision })));
  if (notify !== undefined) for (const to of mentioned) if (to !== site.person) calls.push(site.call("notify", () => notify({ to, ...place, text: doc.text })));
  // The log record of a failed call has its error type and the trace of this call.
  await Promise.allSettled(calls);
}

/** This function gives the threads of a target that the caller reads (`comments.list`). */
export async function listCommentsAs(host: CommentsHost, input: CommentsListInput, ctx: ProcedureContext): Promise<CommentsListOutput> {
  const site = await siteOf(host, input.target, ctx);
  if ("ok" in site) return site;
  const [docs, marks] = await Promise.all([commentsOf(site), site.person === undefined ? undefined : storedMarks(site, site.person)]);
  const markOf = new Map(marks?.threads.map(({ thread, mark }) => [thread, mark]));
  const placed = threadsOf(docs).flatMap((thread) => {
    const { first } = thread;
    const now = first.target.pointer === undefined ? undefined : locate(site.facts, first.target.pointer, first.targetVersion);
    const pointer = now ?? first.target.pointer;
    if (input.target.pointer !== undefined && input.target.pointer !== (pointer ?? "")) return [];
    if (input.state !== undefined && (input.state === "resolved") !== (first.resolved !== undefined)) return [];
    const unread = site.person === undefined ? 0 : unreadOf(thread, site.person, markOf.get(first.id));
    return [{ thread, pointer, gone: first.target.pointer !== undefined && now === undefined, unread }];
  });
  const start = input.after === undefined ? 0 : placed.findIndex(({ thread }) => thread.first.id === input.after) + 1;
  if (input.after !== undefined && start === 0) return refusal("NOT_FOUND", "/after", "no thread of this list has this id. Read the list from its start");
  const part = placed.slice(start, start + (input.limit ?? LIST_LIMIT));
  const last = part.at(-1);
  return {
    ok: true,
    threads: part.map(({ thread, pointer, gone, unread }) => ({
      id: thread.first.id,
      ...(pointer === undefined ? {} : { pointer }),
      gone,
      ...(thread.first.resolved === undefined ? {} : { resolved: thread.first.resolved }),
      comments: threadComments(thread).map((doc) => viewOf(doc, input.history)),
      unread,
    })),
    total: placed.length,
    unread: placed.filter(({ unread }) => unread > 0).length,
    ...(last === undefined || start + part.length >= placed.length ? {} : { next: last.thread.first.id }),
    canComment: site.canComment && site.person !== undefined,
  };
}

/** This function gives the id of a comment. The same send of the same person on the same target has the same id. */
function newId(site: WriterSite, at: string, sendId: string | undefined): string {
  if (sendId !== undefined) return `send-${canonicalHash([site.ref.kind, site.ref.id, site.person, sendId]).slice(0, 40)}`;
  const random = site.options.random?.() ?? globalThis.crypto.randomUUID().slice(0, 8);
  return `${at.slice(0, 19).replace(/[-:]/g, "").replace("T", "-")}-${random}`;
}

/** This function adds a comment: a new thread on the target, or a reply to a thread (`comments.add`). */
export async function addCommentAs(host: CommentsHost, input: CommentsAddInput, ctx: ProcedureContext): Promise<CommentsAddOutput> {
  const site = await writerSite(host, input.target, ctx);
  if ("ok" in site) return site;
  const text = commentText(input.text, site.options.textMax);
  if (!text.ok) return refusal("INVALID", "/text", text.words);
  // The empty pointer is the whole target, so a new thread keeps no pointer
  const pointer = input.target.pointer === "" ? undefined : input.target.pointer;
  if (input.thread !== undefined && pointer !== undefined) return refusal("INVALID", "/target/pointer", "a reply has the part of its thread. Give the pointer or the thread, not the two");
  if (pointer !== undefined && locate(site.facts, pointer, site.facts.version) === undefined) return refusal("INVALID", "/target/pointer", "the target has no such part now. Read the target again");
  const mentions = mentionsIn(text.text, readersOf(site));
  for (let attempt = 0; attempt < WRITE_TRIES; attempt++) {
    const thread = input.thread === undefined ? undefined : await threadOf(site, input.thread);
    if (input.thread !== undefined && thread === undefined) return noComment("/thread");
    const last = thread === undefined ? undefined : threadComments(thread).at(-1)!;
    const at = last === undefined ? timeOf(site).toISOString() : timeAfter(timeOf(site), last.at);
    const id = newId(site, at, input.sendId);
    const doc: CommentDoc = {
      kind: "comment",
      id,
      target: thread?.first.target ?? { ...site.ref, ...(pointer === undefined ? {} : { pointer }) },
      ...(thread !== undefined ? { thread: thread.first.id } : site.facts.version === undefined ? {} : { targetVersion: site.facts.version }),
      by: site.person,
      at,
      text: text.text,
      ...(mentions.length === 0 ? {} : { mentions }),
      revision: 1,
    };
    if (await commit(site, doc, null)) {
      await tell(site, "comment.added", doc, at, mentions);
      return { ok: true, thread: doc.thread ?? id, comment: viewOf(doc), repeated: false };
    }
    // The store has the id. With a send id, the comment of the first try is there. Else the next try has a new random part.
    const before = input.sendId === undefined ? undefined : await storedComment(site, id);
    if (before !== undefined) return { ok: true, thread: before.thread ?? id, comment: viewOf(before), repeated: true };
  }
  return busy();
}

/** The change of a comment: its next record, the type of its event and its new mentions, or the refusal. */
type Change = { readonly doc: CommentDoc; readonly type: CommentEventType; readonly mentioned?: readonly string[] };

/** This function changes one comment. When a different write came first, it reads the comment and makes the change again. */
async function changeComment(site: WriterSite, id: string, pointer: string, change: (doc: CommentDoc, at: string) => Change | CommentRefusal): Promise<CommentsChangeOutput> {
  for (let attempt = 0; attempt < WRITE_TRIES; attempt++) {
    const doc = await storedComment(site, id);
    if (doc === undefined) return noComment(pointer);
    const at = timeOf(site).toISOString();
    const made = change(doc, at);
    if ("ok" in made) return made;
    const answer = { ok: true, comment: viewOf(made.doc), ...(made.doc.resolved === undefined ? {} : { resolved: made.doc.resolved }) } as const;
    if (made.doc === doc) return { ...answer, changed: false };
    if (await commit(site, made.doc, doc.revision)) {
      await tell(site, made.type, made.doc, at, made.mentioned);
      return { ...answer, changed: true };
    }
  }
  return busy();
}

/** This function gives a comment a new text, and keeps the text before it (`comments.edit`). */
export async function editCommentAs(host: CommentsHost, input: CommentsEditInput, ctx: ProcedureContext): Promise<CommentsChangeOutput> {
  const site = await writerSite(host, input.target, ctx);
  if ("ok" in site) return site;
  const text = commentText(input.text, site.options.textMax);
  if (!text.ok) return refusal("INVALID", "/text", text.words);
  const mentions = mentionsIn(text.text, readersOf(site));
  return changeComment(site, input.id, "/id", (doc, at) => {
    if (doc.by !== site.person) return refusal("FORBIDDEN", "/id", "only the writer of a comment changes its text");
    if (editionOf(doc) !== input.base) return refusal("CONFLICT", "/base", `the comment has the text ${editionOf(doc)} now. Read it again`);
    const next = withText(doc, text.text, mentions, at);
    if (next !== doc && historyFull(doc)) return refusal("INVALID", "/id", "the history of the comment is full. Write a reply");
    return { doc: next, type: "comment.edited", mentioned: mentions.filter((person) => !(doc.mentions ?? []).includes(person)) };
  });
}

/** This function ends a thread or opens it again (`comments.resolve`). */
export async function resolveThreadAs(host: CommentsHost, input: CommentsResolveInput, ctx: ProcedureContext): Promise<CommentsChangeOutput> {
  const site = await writerSite(host, input.target, ctx);
  if ("ok" in site) return site;
  return changeComment(site, input.thread, "/thread", (doc, at) => {
    if (doc.thread !== undefined) return refusal("INVALID", "/thread", "this comment is a reply. Give the id of the first comment of the thread");
    return { doc: withEnd(doc, input.resolved, site.person, at), type: input.resolved ? "thread.resolved" : "thread.reopened" };
  });
}

/** This function adds a reaction of the caller to a comment, or takes it away (`comments.react`). */
export async function reactAs(host: CommentsHost, input: CommentsReactInput, ctx: ProcedureContext): Promise<CommentsChangeOutput> {
  const site = await writerSite(host, input.target, ctx);
  if ("ok" in site) return site;
  return changeComment(site, input.id, "/id", (doc) => {
    if (input.on && reactionsFull(doc, input.reaction)) return refusal("INVALID", "/reaction", "the comment has no room for a new reaction. Use one that it has");
    return { doc: withReaction(doc, input.reaction, site.person, input.on), type: "comment.reacted" };
  });
}

/**
 * This function moves the read marks of the caller (`comments.markRead`). A person that reads the target marks it, with
 * no right to comment. A mark does not go back, so two devices of a person can mark in any order.
 */
export async function markReadAs(host: CommentsHost, input: CommentsMarkReadInput, ctx: ProcedureContext): Promise<CommentsMarkReadOutput> {
  const site = await siteOf(host, input.target, ctx);
  if ("ok" in site) return site;
  const { person } = site;
  if (person === undefined) return refusal("FORBIDDEN", "/target", "a read mark needs a known reader");
  // One thread needs a read of that thread only
  const threads = new Map(threadsOf(await commentsOf(site, input.threads.length === 1 ? input.threads[0]!.thread : undefined)).map((thread) => [thread.first.id, thread]));
  const added = input.threads.flatMap(({ thread, last, count }): { thread: string; mark: ReadMark }[] => {
    const known = threads.get(thread);
    const mark = known === undefined ? undefined : markAt(known, last, count);
    return mark === undefined ? [] : [{ thread, mark }];
  });
  for (let attempt = 0; attempt < WRITE_TRIES; attempt++) {
    const doc = await storedMarks(site, person);
    const next = withMarks(doc, added);
    if (next === doc || (await commit(site, next, doc.revision === 0 ? null : doc.revision))) {
      const marks = new Map(next.threads.map(({ thread, mark }) => [thread, mark]));
      const ids = [...new Set(input.threads.map(({ thread }) => thread))].filter((id) => threads.has(id));
      return { ok: true, threads: ids.map((thread) => ({ thread, unread: unreadOf(threads.get(thread)!, person, marks.get(thread)) })), changed: next !== doc };
    }
  }
  return busy();
}
