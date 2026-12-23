/**
 * The procedures of @procedures/comments as data. An import of this file registers nothing.
 *
 * - `comments.list` gives the threads of a target, with the count of the unread comments of the caller.
 * - `comments.add` starts a thread on a target, or adds a reply to a thread.
 * - `comments.edit` changes the text of a comment of the caller, and keeps the text before it.
 * - `comments.resolve` ends a thread, or opens it again.
 * - `comments.react` adds a reaction of the caller to a comment, or takes it away.
 * - `comments.markRead` moves the read marks of the caller.
 *
 * Each host gives its store, its targets and its workspaces to `createCommentsModule`. The default module has no store,
 * so each call gives `NOT_FOUND`.
 */

import {
  createProcedure,
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  RAW_INPUT_TAG,
  type AnyProcedure,
  type Effects,
  type ProcedureContext,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import {
  addCommentAs,
  commentsHost,
  editCommentAs,
  listCommentsAs,
  markReadAs,
  reactAs,
  resolveThreadAs,
  type CommentRefusal,
  type CommentsAddInput,
  type CommentsEditInput,
  type CommentsHostOptions,
  type CommentsListInput,
  type CommentsMarkReadInput,
  type CommentsReactInput,
  type CommentsResolveInput,
} from "./comments.js";
import { hostBudget } from "./store.js";
import { COMMENTS_ATTRIBUTES, observed, type CallReport } from "./telemetry.js";
import {
  CommentsAddInputSchema,
  CommentsAddOutputSchema,
  CommentsChangeOutputSchema,
  CommentsEditInputSchema,
  CommentsListInputSchema,
  CommentsListOutputSchema,
  CommentsMarkReadInputSchema,
  CommentsMarkReadOutputSchema,
  CommentsReactInputSchema,
  CommentsResolveInputSchema,
} from "./types.js";

/** The name of the module. */
export const COMMENTS_MODULE_NAME = "@procedures/comments";

/** The effects of a write. A second call of the same change changes nothing. */
const CHANGE: Effects = { reads: ["comments"], writes: ["comments"], idempotent: true, destructive: false };

/** The effects of `comments.add` and `comments.edit`. A second add with no send id adds a second comment, and a second edit gives `CONFLICT`. */
const WRITE: Effects = { ...CHANGE, idempotent: false };

/** This function gives the report of an answer: a refusal has the outcome `refused` with its code. */
function reportOf<T extends { readonly ok: true }>(answer: T | CommentRefusal, attributes: (answer: T) => NonNullable<CallReport["spanAttributes"]>): CallReport {
  return answer.ok ? { outcome: "ok", spanAttributes: attributes(answer) } : { outcome: "refused", spanAttributes: { [COMMENTS_ATTRIBUTES.code]: answer.code } };
}

/** This function gives the report of a change of one comment. */
const changed = (answer: { readonly changed: boolean }): NonNullable<CallReport["spanAttributes"]> => ({ "procedures.comments.changed": answer.changed });

/**
 * This function gives the procedures of the comments with the settings of the host. It checks the limits of the host
 * first. Thus a bad limit fails at the start of the host, not at a call.
 */
export function createCommentsProcedures(options?: CommentsHostOptions): AnyProcedure[] {
  const host = commentsHost(options, hostBudget(options?.hostBudgetMs));

  const listProcedure: AnyProcedure = createProcedure()
    .path(["comments", "list"])
    .input(CommentsListInputSchema)
    .output(CommentsListOutputSchema)
    .meta({
      description: "List the comment threads of a target, the oldest first, each with its replies, its end and the count of the comments that you did not read",
      output: "json",
      effects: { reads: ["comments"], writes: [], idempotent: true, destructive: false },
    })
    .handler(async (input: CommentsListInput, ctx: ProcedureContext) =>
      observed(
        "comments.list",
        () => listCommentsAs(host, input, ctx),
        (answer) => reportOf(answer, (list) => ({ "procedures.comments.threads": list.threads.length, "procedures.comments.unread": list.unread })),
      ),
    )
    .build();

  const addProcedure: AnyProcedure = createProcedure()
    .path(["comments", "add"])
    .input(CommentsAddInputSchema)
    .output(CommentsAddOutputSchema)
    .meta({
      description: "Add a comment: start a thread on a target or one part of it, or reply to a thread. A person that the text names with an @ gets a notice",
      output: "json",
      // The text is data: a ref in it does not run
      tags: [RAW_INPUT_TAG],
      effects: WRITE,
    })
    .handler(async (input: CommentsAddInput, ctx: ProcedureContext) =>
      observed(
        "comments.add",
        () => addCommentAs(host, input, ctx),
        (answer) => reportOf(answer, (added) => ({ "procedures.comments.repeated": added.repeated, "procedures.comments.mentions": added.comment.mentions.length })),
      ),
    )
    .build();

  const editProcedure: AnyProcedure = createProcedure()
    .path(["comments", "edit"])
    .input(CommentsEditInputSchema)
    .output(CommentsChangeOutputSchema)
    .meta({
      description: "Change the text of your comment. The comment keeps each earlier text. The base is the edition that you read",
      output: "json",
      tags: [RAW_INPUT_TAG],
      effects: WRITE,
    })
    .handler(async (input: CommentsEditInput, ctx: ProcedureContext) =>
      observed(
        "comments.edit",
        () => editCommentAs(host, input, ctx),
        (answer) => reportOf(answer, changed),
      ),
    )
    .build();

  const resolveProcedure: AnyProcedure = createProcedure()
    .path(["comments", "resolve"])
    .input(CommentsResolveInputSchema)
    .output(CommentsChangeOutputSchema)
    .meta({ description: "End a comment thread, or open it again", output: "json", effects: CHANGE })
    .handler(async (input: CommentsResolveInput, ctx: ProcedureContext) =>
      observed(
        "comments.resolve",
        () => resolveThreadAs(host, input, ctx),
        (answer) => reportOf(answer, changed),
      ),
    )
    .build();

  const reactProcedure: AnyProcedure = createProcedure()
    .path(["comments", "react"])
    .input(CommentsReactInputSchema)
    .output(CommentsChangeOutputSchema)
    .meta({ description: "Add your reaction to a comment, or take it away", output: "json", tags: [RAW_INPUT_TAG], effects: CHANGE })
    .handler(async (input: CommentsReactInput, ctx: ProcedureContext) =>
      observed(
        "comments.react",
        () => reactAs(host, input, ctx),
        (answer) => reportOf(answer, changed),
      ),
    )
    .build();

  const markReadProcedure: AnyProcedure = createProcedure()
    .path(["comments", "markRead"])
    .input(CommentsMarkReadInputSchema)
    .output(CommentsMarkReadOutputSchema)
    .meta({ description: "Mark the comments of some threads as read for you, up to the last comment that you saw. A mark does not go back", output: "json", effects: CHANGE })
    .handler(async (input: CommentsMarkReadInput, ctx: ProcedureContext) =>
      observed(
        "comments.markRead",
        () => markReadAs(host, input, ctx),
        (answer) => reportOf(answer, changed),
      ),
    )
    .build();

  return [listProcedure, addProcedure, editProcedure, resolveProcedure, reactProcedure, markReadProcedure];
}

/** The module with no store. A host gives its store to `createCommentsModule`. */
export const commentsModule: ProcedureModule = defineModule(COMMENTS_MODULE_NAME, createCommentsProcedures());

export default commentsModule;

/**
 * This function gives the module with the settings of the host: its store, its targets, its workspaces and its notices.
 *
 * ```ts
 * createRegistry(createCommentsModule({ store, workspaces: model, target: ({ id }) => ({ workspace: workspaceOf(id) }) }));
 * ```
 */
export function createCommentsModule(options?: CommentsHostOptions): ProcedureModule {
  return defineModule(COMMENTS_MODULE_NAME, createCommentsProcedures(options));
}

/** This function registers the procedures of @procedures/comments in a registry. The default is the global registry. */
export function registerCommentsProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [commentsModule]);
}
