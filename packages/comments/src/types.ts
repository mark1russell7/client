/** The schemas of the inputs and the outputs of the procedures of the comments. The types are in `comments.ts`. */

import { z } from "zod";
import { LIST_LIMIT_MAX, type CommentsAddInput, type CommentsAddOutput, type CommentsChangeOutput, type CommentsEditInput, type CommentsListInput, type CommentsListOutput, type CommentsMarkReadInput, type CommentsMarkReadOutput, type CommentsReactInput, type CommentsResolveInput } from "./comments.js";
import { COMMENT_ID_SCHEMA, COMMENT_TEXT_MAX, REACTIONS_SCHEMA, REACTION_SCHEMA, SEND_ID, TARGET_REF_SCHEMA, TARGET_SCHEMA, THREAD_END_SCHEMA, VERSION_SCHEMA } from "./records.js";

/** The room of an input text over the limit of a stored text, for the spaces at the two ends that go away. */
const TEXT_ROOM = 1000;

const TEXT = z.string().min(1).max(COMMENT_TEXT_MAX + TEXT_ROOM).describe("The text. A name after an @ is a mention of a person that can read the target");
const COMMENT = COMMENT_ID_SCHEMA.describe("The id of the comment");
const THREAD = COMMENT_ID_SCHEMA.describe("The id of the first comment of the thread");
const DOCUMENT = TARGET_REF_SCHEMA.describe("The document of the comment");
const COUNT = z.number().int().min(0);

/** The refusal of a call. */
const REFUSAL = z.object({ ok: z.literal(false), code: z.enum(["NOT_FOUND", "FORBIDDEN", "CONFLICT", "INVALID"]), problems: z.array(z.object({ pointer: z.string(), words: z.string() })) });

/** A comment for a reader. */
const COMMENT_VIEW = z.object({
  id: COMMENT_ID_SCHEMA,
  by: z.string(),
  at: z.string(),
  text: z.string(),
  edition: z.number().int().min(1),
  editedAt: z.string().optional(),
  mentions: z.array(z.string()),
  reactions: REACTIONS_SCHEMA,
  versions: z.array(VERSION_SCHEMA).optional(),
});

export const CommentsListInputSchema: z.ZodType<CommentsListInput> = z
  .object({
    target: TARGET_SCHEMA.describe("The target. With a pointer, only the threads on that part. An empty pointer gives the threads on the whole target"),
    state: z.enum(["open", "resolved"]).optional().describe("Only the open or only the resolved threads. The default is all threads"),
    history: z.boolean().optional().describe("True gives the earlier texts of each comment"),
    after: COMMENT_ID_SCHEMA.optional().describe("The id of the last thread of the part before this one"),
    limit: z.number().int().min(1).max(LIST_LIMIT_MAX).optional().describe("The most threads of the answer. The default is 200"),
  })
  .strict();

export const CommentsListOutputSchema: z.ZodType<CommentsListOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    threads: z.array(
      z.object({ id: COMMENT_ID_SCHEMA, pointer: z.string().optional(), gone: z.boolean(), resolved: THREAD_END_SCHEMA.optional(), comments: z.array(COMMENT_VIEW), unread: COUNT }),
    ),
    total: COUNT,
    unread: COUNT,
    next: COMMENT_ID_SCHEMA.optional(),
    canComment: z.boolean(),
  }),
  REFUSAL,
]);

export const CommentsAddInputSchema: z.ZodType<CommentsAddInput> = z
  .object({
    target: TARGET_SCHEMA.describe("The target of a new thread, or the document of the thread"),
    thread: THREAD.optional().describe("The id of the first comment of a thread, for a reply. With none, the comment starts a thread"),
    text: TEXT,
    sendId: z.string().regex(SEND_ID).optional().describe("A new id for each send. The same call with the same id adds one comment only"),
  })
  .strict();

export const CommentsAddOutputSchema: z.ZodType<CommentsAddOutput> = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), thread: COMMENT_ID_SCHEMA, comment: COMMENT_VIEW, repeated: z.boolean() }),
  REFUSAL,
]);

export const CommentsEditInputSchema: z.ZodType<CommentsEditInput> = z
  .object({ target: DOCUMENT, id: COMMENT, text: TEXT, base: z.number().int().min(1).describe("The edition that the writer read. An old edition gives CONFLICT") })
  .strict();

export const CommentsResolveInputSchema: z.ZodType<CommentsResolveInput> = z
  .object({ target: DOCUMENT, thread: THREAD, resolved: z.boolean().describe("True ends the thread, and false opens it again") })
  .strict();

export const CommentsReactInputSchema: z.ZodType<CommentsReactInput> = z
  .object({ target: DOCUMENT, id: COMMENT, reaction: REACTION_SCHEMA.describe("The reaction, for example an emoji"), on: z.boolean().describe("True adds the reaction of the caller, and false takes it away") })
  .strict();

/** The output of `comments.edit`, `comments.resolve` and `comments.react`. */
export const CommentsChangeOutputSchema: z.ZodType<CommentsChangeOutput> = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), comment: COMMENT_VIEW, resolved: THREAD_END_SCHEMA.optional(), changed: z.boolean() }),
  REFUSAL,
]);

export const CommentsMarkReadInputSchema: z.ZodType<CommentsMarkReadInput> = z
  .object({
    target: DOCUMENT,
    threads: z
      .array(z.object({ thread: THREAD, last: COMMENT_ID_SCHEMA.describe("The id of the last comment that the caller saw"), count: z.number().int().min(1).describe("The count of the comments that the caller saw") }).strict())
      .min(1)
      .max(LIST_LIMIT_MAX)
      .describe("The threads that the caller read"),
  })
  .strict();

export const CommentsMarkReadOutputSchema: z.ZodType<CommentsMarkReadOutput> = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), threads: z.array(z.object({ thread: COMMENT_ID_SCHEMA, unread: COUNT })), changed: z.boolean() }),
  REFUSAL,
]);
