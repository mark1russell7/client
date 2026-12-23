/**
 * The policy of the trace shape of a call edge, as data. A call edge joins the span of a caller to
 * the work that it starts. The edge has one of three shapes:
 *
 * - `parent`: the work is a child span in the trace of the caller.
 * - `link`: the work has a trace of its own, with a link to its cause.
 * - `junction`: the caller keeps a short stub span, and the work continues in a new trace. The two
 *   sides link to each other.
 *
 * This module only picks the shape. The client reads it at each try of a call through its transport, and
 * `call-edge.ts` starts the spans. For an edge that is not a call of a client, for example a job of a
 * queue, use the helpers of `@mark1russell7/otel-ts/spans`.
 */

/** The shape of a call edge in the traces. */
export type CallShape = "parent" | "link" | "junction";

/** The place where a procedure does its work: the process of the caller, a different process of its computer, or a different computer. */
export type CallPlace = "process" | "computer" | "remote";

/** The facts of a call edge that the policy reads. An absent fact has the value of a usual call. */
export interface CallEdge {
  /** The place where the procedure does its work. The default is `process`. */
  readonly place?: CallPlace | undefined;
  /** False for work that continues without its caller, for example a job of a queue. The default is true. */
  readonly callerWaits?: boolean | undefined;
  /** True when the wait survives a restart of the caller, for example a step of a workflow. The default is false. */
  readonly durableWait?: boolean | undefined;
  /** The number of calls that the caller starts together, with this call. The default is 1. */
  readonly fanOut?: number | undefined;
  /** True when the caller and the procedure are in different workspaces. The default is false. */
  readonly crossesWorkspace?: boolean | undefined;
}

/** The conditions of a rule. A rule applies when each condition that it has is true. */
export interface CallShapeCondition {
  /** The places of the rule. */
  readonly place?: readonly CallPlace[] | undefined;
  readonly callerWaits?: boolean | undefined;
  readonly durableWait?: boolean | undefined;
  /** The smallest fan-out of the rule. */
  readonly minFanOut?: number | undefined;
  readonly crossesWorkspace?: boolean | undefined;
}

/** One rule of the policy. It is JSON data. */
export interface CallShapeRule {
  /** The name of the rule. The choice gives it as the reason. */
  readonly id: string;
  readonly when: CallShapeCondition;
  readonly shape: CallShape;
}

/** The shape of one call edge, with the name of the rule that gave it. */
export interface CallShapeChoice {
  readonly shape: CallShape;
  /** The `id` of the rule, or `default` when no rule applies. */
  readonly rule: string;
}

/**
 * The default policy. The first rule that applies gives the shape.
 *
 * - `workspace`: each side follows the access rule of its own workspace.
 * - `durable`: a run of hours does not make one very long trace.
 * - `detached`: the work can end long after its cause.
 * - `fan-out`: the trace of the caller shows one stub for each child, not the tree of each child.
 */
export const DEFAULT_CALL_SHAPE_POLICY: readonly CallShapeRule[] = [
  { id: "workspace", when: { crossesWorkspace: true }, shape: "junction" },
  { id: "durable", when: { durableWait: true }, shape: "junction" },
  { id: "detached", when: { callerWaits: false }, shape: "link" },
  { id: "fan-out", when: { minFanOut: 32 }, shape: "junction" },
];

/**
 * This function picks the shape of `edge`: the first rule of `policy` that applies gives it. With no
 * such rule, the shape is `parent`, because a usual call is a part of the work of its caller.
 */
export function callShape(edge: CallEdge, policy: readonly CallShapeRule[] = DEFAULT_CALL_SHAPE_POLICY): CallShapeChoice {
  const { place = "process", callerWaits = true, durableWait = false, fanOut = 1, crossesWorkspace = false } = edge;
  const rule = policy.find(
    ({ when }) =>
      (when.place === undefined || when.place.includes(place)) &&
      (when.callerWaits === undefined || when.callerWaits === callerWaits) &&
      (when.durableWait === undefined || when.durableWait === durableWait) &&
      (when.minFanOut === undefined || fanOut >= when.minFanOut) &&
      (when.crossesWorkspace === undefined || when.crossesWorkspace === crossesWorkspace),
  );
  return rule === undefined ? { shape: "parent", rule: "default" } : { shape: rule.shape, rule: rule.id };
}
