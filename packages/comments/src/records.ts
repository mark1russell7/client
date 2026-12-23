/**
 * The records of the comments: a comment on a target, a thread of replies, and the read marks of a reader.
 *
 * - A target is a document, a row, a node or a page of any app. Its `kind` and its `id` name it, and the core knows no app.
 *   A JSON Pointer (RFC 6901) in the target names one part of it.
 * - A thread is its first comment and the replies to it. The first comment has the target and the end of the thread
 *   (`resolved`). A reply has the id of the first comment in `thread`.
 * - An edit keeps each earlier text in `versions`, so the history of a comment stays.
 * - A read mark has the last comment that a reader saw in a thread, and the count of the comments up to it.
 * - Each stored record has a `revision`. A write names the revision that it read (`CommentWrite` of store.ts).
 *
 * This file has the forms and the limits. The rules are in `rules.ts`.
 */

import { z } from "zod";

/** The most characters of a comment. A host can set a smaller limit (`textMax`). */
export const COMMENT_TEXT_MAX = 20_000;

/** The most earlier texts that a comment keeps. An edit after them is refused, so no text of the history goes away. */
export const COMMENT_VERSIONS_MAX = 100;

/** The most different reactions of a comment. */
export const COMMENT_REACTIONS_MAX = 50;

/** The most characters of a reaction. An emoji with its joiners fits. */
export const REACTION_MAX = 32;

/** The form of the id of a comment: small letters, digits and `-`, for example `20261223-101500-a1b2c3d4`. */
export const COMMENT_ID: RegExp = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** The form of the kind of a target, for example `page`. */
export const TARGET_KIND: RegExp = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** The form of a JSON Pointer (RFC 6901). The empty text is the whole target. */
export const JSON_POINTER: RegExp = /^(?:\/(?:[^~/]|~[01])*)*$/;

/** The form of the id of a send: 8 to 64 letters, digits, `-`, `_` or `.`. */
export const SEND_ID: RegExp = /^[A-Za-z0-9._-]{8,64}$/;

/** A control character. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/** The half of a surrogate pair. A store of JSON text cannot keep it. */
const HALF_CHARACTER = /\p{Surrogate}/u;

/** This function tells if a text is one line with no control character and no half character. */
const isLine = (text: string): boolean => !CONTROL.test(text) && !HALF_CHARACTER.test(text);

/** The document that a comment is about. */
export interface TargetRef {
  /** The kind of the target. The host knows its kinds, for example `page` or `row`. */
  readonly kind: string;
  /** The id of the target in its kind. */
  readonly id: string;
}

/** The target of a comment: a document, or one part of it. */
export interface CommentTarget extends TargetRef {
  /** The JSON Pointer of the part. With none, the comment is about the whole target. */
  readonly pointer?: string | undefined;
}

/** One earlier text of a comment. */
export interface CommentVersion {
  readonly text: string;
  /** The time at which the writer wrote this text, as an ISO 8601 text in UTC. */
  readonly at: string;
}

/** One reaction of a comment, with the persons that gave it, in the order of their ids. */
export interface CommentReaction {
  readonly reaction: string;
  readonly by: readonly string[];
}

/** The end of a thread. */
export interface ThreadEnd {
  readonly by: string;
  readonly at: string;
}

/** One comment, as the store keeps it. */
export interface CommentDoc {
  readonly kind: "comment";
  readonly id: string;
  readonly target: CommentTarget;
  /** The version of the target at the time of the first comment of a thread. The host gives it. */
  readonly targetVersion?: number | undefined;
  /** The id of the first comment of the thread. A first comment has no `thread`. */
  readonly thread?: string | undefined;
  /** The person that wrote the comment. */
  readonly by: string;
  readonly at: string;
  readonly text: string;
  /** The persons that the text names and that can read the target, in the order of the text. */
  readonly mentions?: readonly string[] | undefined;
  /** The earlier texts, the oldest first. */
  readonly versions?: readonly CommentVersion[] | undefined;
  /** The time of the last edit. */
  readonly editedAt?: string | undefined;
  readonly reactions?: readonly CommentReaction[] | undefined;
  /** The end of the thread. Only a first comment has it. */
  readonly resolved?: ThreadEnd | undefined;
  /** The number of the writes of this record. The first write gives 1. */
  readonly revision: number;
}

/** The read mark of one thread for one reader. */
export interface ReadMark {
  /** The time of the last comment that the reader saw. */
  readonly at: string;
  /** The id of the last comment that the reader saw. */
  readonly id: string;
  /** The count of the comments of the thread up to that comment, at the time of the mark. */
  readonly n: number;
}

/** The read marks of one reader on one target, as the store keeps them. */
export interface ReadMarksDoc {
  readonly kind: "comment-marks";
  readonly target: TargetRef;
  /** The person that the marks are of. */
  readonly reader: string;
  /** The mark of each thread that the reader opened. */
  readonly threads: readonly { readonly thread: string; readonly mark: ReadMark }[];
  readonly revision: number;
}

/** The schema of an id of a comment. */
export const COMMENT_ID_SCHEMA: z.ZodType<string> = z.string().regex(COMMENT_ID);

const TIME = z.iso.datetime({ precision: 3 });
const PERSON = z.string().min(1).max(200);
const REVISION = z.number().int().min(1);

/** The fields of a target with no pointer. */
const TARGET_FIELDS = {
  kind: z.string().regex(TARGET_KIND).describe("The kind of the target. The host knows its kinds"),
  id: z.string().min(1).max(512).refine(isLine, "expected one line with no control character").describe("The id of the target in its kind"),
};

/** The schema of a target with no pointer. */
export const TARGET_REF_SCHEMA: z.ZodType<TargetRef> = z.object(TARGET_FIELDS).strict();

/** The schema of a JSON Pointer of a target. */
export const POINTER_SCHEMA: z.ZodType<string> = z.string().max(1000).regex(JSON_POINTER, "expected a JSON Pointer").refine(isLine, "expected one line with no control character");

/** The schema of a target. */
export const TARGET_SCHEMA: z.ZodType<CommentTarget> = z.object({ ...TARGET_FIELDS, pointer: POINTER_SCHEMA.optional().describe("The JSON Pointer of the part. With none, the target is the whole document") }).strict();

/** The schema of a reaction: 1 to 32 characters with no space. */
export const REACTION_SCHEMA: z.ZodType<string> = z.string().min(1).max(REACTION_MAX).refine((text) => isLine(text) && !/\s/.test(text), "expected a text with no space");

/** The schema of the reactions of a comment. */
export const REACTIONS_SCHEMA: z.ZodType<readonly CommentReaction[]> = z.array(z.object({ reaction: REACTION_SCHEMA, by: z.array(PERSON) }));

/** The schema of the end of a thread. */
export const THREAD_END_SCHEMA: z.ZodType<ThreadEnd> = z.object({ by: PERSON, at: TIME });

/** The schema of an earlier text. */
export const VERSION_SCHEMA: z.ZodType<CommentVersion> = z.object({ text: z.string(), at: TIME });

const COMMENT_DOC = z.object({
  kind: z.literal("comment"),
  id: COMMENT_ID_SCHEMA,
  target: TARGET_SCHEMA,
  targetVersion: z.number().int().min(0).optional(),
  thread: COMMENT_ID_SCHEMA.optional(),
  by: PERSON,
  at: TIME,
  text: z.string().min(1),
  mentions: z.array(PERSON).optional(),
  versions: z.array(VERSION_SCHEMA).optional(),
  editedAt: TIME.optional(),
  reactions: REACTIONS_SCHEMA.optional(),
  resolved: THREAD_END_SCHEMA.optional(),
  revision: REVISION,
});

const MARKS_DOC = z.object({
  kind: z.literal("comment-marks"),
  target: TARGET_REF_SCHEMA,
  reader: PERSON,
  threads: z.array(z.object({ thread: COMMENT_ID_SCHEMA, mark: z.object({ at: TIME, id: COMMENT_ID_SCHEMA, n: REVISION }) })),
  revision: REVISION,
});

/** The error of a record of the store that does not pass its check. The message holds pointers and no content. */
export class CommentRecordError extends Error {
  override readonly name = "CommentRecordError";
  /** The code of the error. */
  readonly code = "BAD_STORE";
}

/** This function gives the checked record, or a `CommentRecordError` with the pointers of the bad fields. */
function checked<T>(what: string, schema: z.ZodType<T>, data: unknown): T {
  const read = schema.safeParse(data);
  if (read.success) return read.data;
  throw new CommentRecordError(`The store gave a bad ${what}: ${read.error.issues.map(({ path }) => `/${path.join("/")}`).join(", ")}`);
}

/** This function tells if two references name the same target. The pointer is not a part of the test. */
export const sameTarget = (a: TargetRef, b: TargetRef): boolean => a.kind === b.kind && a.id === b.id;

/** This function gives the comment of a stored value. A comment of a different target is an error of the store. */
export function commentOf(data: unknown, target: TargetRef): CommentDoc {
  const doc = checked<CommentDoc>("comment", COMMENT_DOC, data);
  if (!sameTarget(doc.target, target)) throw new CommentRecordError("The store gave a comment of a different target");
  return doc;
}

/** This function gives the read marks of a stored value. The marks of a different reader or target are an error of the store. */
export function marksOf(data: unknown, target: TargetRef, reader: string): ReadMarksDoc {
  const doc = checked<ReadMarksDoc>("record of read marks", MARKS_DOC, data);
  if (doc.reader !== reader || !sameTarget(doc.target, target)) throw new CommentRecordError("The store gave the read marks of a different reader or target");
  return doc;
}

/** The answer of `commentText`: the text to store, or the problem in words. */
export type CommentText = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly words: string };

/**
 * This function gives the text of a comment as the store keeps it. A `CR LF` becomes a new line, a tab becomes two
 * spaces, and the spaces at the two ends go away. An empty text, a long text and a control character are a problem.
 */
export function commentText(value: string, max: number = COMMENT_TEXT_MAX): CommentText {
  const text = value.replace(/\r\n?/g, "\n").replace(/\t/g, "  ").trim();
  if (text === "") return { ok: false, words: "the comment is empty" };
  if (text.length > max) return { ok: false, words: `the comment has ${text.length} characters, more than the limit of ${max}` };
  if (CONTROL.test(text.replaceAll("\n", "")) || HALF_CHARACTER.test(text)) return { ok: false, words: "the comment has a control character or a broken character" };
  return { ok: true, text };
}
