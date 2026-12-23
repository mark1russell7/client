// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export * from "./records.js";
export * from "./rules.js";
export { CommentsHostError, type CommentStore, type CommentWrite, type CommentsHostOperation } from "./store.js";
export { COMMENTS_ATTRIBUTES, COMMENTS_DURATION, COMMENTS_FAILURE_EVENT, COMMENTS_HOST_DURATION, COMMENTS_HOST_SPAN, COMMENTS_SCOPE, type CommentsOutcome } from "./telemetry.js";
export { LIST_LIMIT, LIST_LIMIT_MAX } from "./comments.js";
export type {
  CommentEvent,
  CommentEventType,
  CommentNotice,
  CommentRefusal,
  CommentRefusalCode,
  CommentsAddInput,
  CommentsAddOutput,
  CommentsChangeOutput,
  CommentsEditInput,
  CommentsHostOptions,
  CommentsListInput,
  CommentsListOutput,
  CommentsMarkReadInput,
  CommentsMarkReadOutput,
  CommentsReactInput,
  CommentsResolveInput,
  CommentView,
  TargetFacts,
  ThreadView,
} from "./comments.js";
