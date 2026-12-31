/**
 * The limits of the calls of a server (CLI-40): one admission step for each face.
 *
 * A limit is data: a key over the call, the calls that it covers, a limit policy, a store and a
 * bound on its keys. Each limit is a keyed limiter of `@mark1russell7/service/limiter` (SYS-28) on
 * the clock of the server. The server takes the cost of the call from each limit that covers it,
 * after the authentication and before the run. Thus the key can read the principal of the call. The
 * cost is one unit, or the `cost` of the limit (roadmap CLI-122). The server takes the units in the
 * sequence of the limits, and the first refusal stops the call. A rate limit before the refusal keeps
 * its units: the server does not give them back.
 *
 * An in-flight bound (CLI-132) counts the calls that run now. The server holds the units of a call
 * until the call ends: at its value, its error, the end of its stream or the stop of its reader. Then
 * the server gives the units back. An in-flight bound before a refusal gets its units back at once.
 * When a release fails, the units count until their lease ends, and the server writes a warning.
 *
 * A wait refusal is `RATE_LIMITED` (retryable), with the wait in the metadata key `retry-after` (in
 * milliseconds) and the cause in `reason` (`limit`, `cap` or `store`). The HTTP face answers 429
 * with `Retry-After` in whole seconds. The WebSocket face and the MCP face give the same code and
 * the same wait. The work did not start, so a retry after the wait is safe.
 *
 * A capacity refusal is `PAYLOAD_TOO_LARGE` (not retryable). The cost of the call is over the most
 * units of the limit, thus no wait lets the call in. The metadata keys `units` and `capacity` give
 * both numbers, and `reason` is `capacity`. The HTTP face answers 413 with no `Retry-After`. A caller
 * sends the work again in calls of at most `capacity` units.
 */

import {
  keyedLimiter,
  memoryStore,
  retryAfterSeconds,
  type Decision,
  type KeyedLimiter,
  type LimitPolicy,
  type LimiterEviction,
  type LimiterStore,
  type LimiterStoreSpec,
  type Refused,
} from "@mark1russell7/service/limiter";
import { errorMessage } from "@mark1russell7/text";
import type { Clock } from "../clock.js";
import { millisecondsIn } from "../duration.js";
import { writeLog } from "../logger.js";
import { effectsOf, isReadOnly } from "../procedures/capability.js";
import { pathToKey, type Effects, type ProcedurePath } from "../procedures/types.js";
import { CallLimitError } from "./call-limit-error.js";
import { errorResponse } from "./error-response.js";
import { exposePatterns } from "./host-policy.js";
import type { Principal, ServerRequest, ServerResponse } from "./types.js";

export { CallLimitError } from "./call-limit-error.js";

/** The facts of a call that a limit reads. The server gives them after the authentication of the call. */
export interface LimitedCall {
  /** The path of the procedure of the call. */
  readonly path: ProcedurePath;
  /** The route of the call: the key of its procedure, for example `collections.notes.set`. */
  readonly route: string;
  /** The effects that the procedure declares, or undefined when it declares none. */
  readonly effects: Effects | undefined;
  /** True when the procedure can change data: its effects do not say `writes: []`. A procedure without effects can change data. */
  readonly writes: boolean;
  /** The principal of the call: from the request hook, the token check or the authenticate function. Undefined for a call without one. */
  readonly principal: Principal | undefined;
  /**
   * The request of the caller. Its payload and its metadata come from the caller, thus a key from
   * them is a claim of the caller. For a nested call, it is the request whose procedure made the call.
   */
  readonly request: ServerRequest<unknown>;
  /**
   * The depth of the call: 0 for the call of a caller, 1 for a call that its procedure makes with
   * `ctx.client`, 2 for a call of that call, and so on. A limit with `nested: false` gets only the depth 0.
   */
  readonly depth: number;
  /** The input of the call: the payload of the request at the depth 0, and the input of the nested call at a larger depth. */
  readonly input: unknown;
}

/**
 * A part of the key of a limit, as data:
 * - `principal`: the id of the principal of the call.
 * - `route`: the key of the procedure of the call.
 * - `{ claim }`: a claim of the principal, for example `{ claim: "tenant" }`. A string or a number.
 */
export type CallLimitKeyPart = "principal" | "route" | { readonly claim: string };

/**
 * The key of a limit: one part, a list of parts, or a function of the call. A call whose key has
 * no value (a part without a value, or a function that gives undefined) is outside the limit.
 */
export type CallLimitKey = CallLimitKeyPart | readonly CallLimitKeyPart[] | ((call: LimitedCall) => string | undefined);

/** The calls that a limit covers, as data. Each given field must agree. Without a field, the limit covers each call. */
export interface CallLimitCovers {
  /** True: only the calls of a procedure that can change data. False: only the calls of a procedure that changes nothing. */
  readonly writes?: boolean | undefined;
  /** Only the calls of these procedures: an exact key (`notes.set`), a prefix (`collections.*`) or `*`. */
  readonly routes?: readonly string[] | undefined;
}

/**
 * A limit of the calls of a server (CLI-40): a keyed limiter of `@mark1russell7/service/limiter`
 * with a key over the call. The policy, the store and the bound on the keys have no defaults, as
 * in the spec of a keyed limiter (`LimiterSpec`).
 */
export interface CallLimit {
  /** The name of the limiter. It is unique in the service: `svc.limiter()` declares the limiter with this name. */
  readonly name: string;
  /** The key of each call: who or what the limit counts. */
  readonly key: CallLimitKey;
  /**
   * The text of the key in the declaration of the service (`LimiterSpec.key`), for example
   * `tenant`. The default names the parts of the key, or `call` for a function.
   */
  readonly keyName?: string | undefined;
  /** The calls that the limit covers: the fields of `CallLimitCovers`, or a function of the call. Without it, each call. */
  readonly covers?: CallLimitCovers | ((call: LimitedCall) => boolean) | undefined;
  /**
   * The policy: a token bucket, a sliding window or an in-flight bound (CLI-132). An in-flight bound
   * holds the units of each call until the call ends. Its lease is the longest hold.
   */
  readonly policy: LimitPolicy;
  /**
   * The store of the counts. `{ kind: "local" }`: the memory of this replica. `{ kind: "shared",
   * dependency, onStoreFailure }`: the store of `limitStores` with the name of the dependency.
   */
  readonly store: LimiterStoreSpec;
  /** The bound on the keys that the store holds. */
  readonly evict: LimiterEviction;
  /**
   * The units that a call takes: a whole number of 1 or more, or a function of the call that gives
   * one. The default is 1. A cost for each item of a batch keeps a batch within the limit (roadmap
   * CLI-122). A call whose cost is over the burst or the limit of the policy gets a capacity refusal.
   */
  readonly cost?: number | ((call: LimitedCall) => number) | undefined;
  /**
   * True: the limit also takes the units of each nested call that it covers. A nested call is a
   * call that a procedure makes with `ctx.client`, for example each step of `client.chain` and
   * `client.parallel`. The cover, the key and the cost then get the call at each depth
   * (`LimitedCall.depth`). False: the limit takes the units of the calls of a caller only.
   *
   * The default is true.
   *
   * An in-flight bound that counts the nested calls (the default) counts a call and its nested calls at
   * the same time. Thus a call with nested calls holds more than one unit. Give the bound a limit over
   * the depth of the calls, or give it `nested: false`.
   */
  readonly nested?: boolean | undefined;
}

/** The refusal of a call by one limit. */
export interface CallLimitRefusal {
  /** The name of the limit that refused the call. */
  readonly limit: string;
  readonly refused: Refused;
}

/**
 * The release of the units that one call holds in the in-flight bounds. The first call gives the
 * units back, and each later call gives the same promise. It rejects only when `onReleaseFailure` throws.
 */
export type CallLimitRelease = () => Promise<void>;

/**
 * The entry of a call into the limits: the refusal of one limit, or the call goes in. A call that
 * holds units of an in-flight bound also gets their release. Call it at the end of the call.
 */
export type CallEntry =
  | { readonly refused: CallLimitRefusal; readonly release?: undefined }
  | { readonly refused?: undefined; readonly release?: CallLimitRelease | undefined };

/** The limits of one server, as runtime: one keyed limiter for each limit. */
export interface CallLimiter {
  /** The keyed limiters, in the sequence of the limits. A host declares each one with `svc.limiter(name, spec)`. */
  readonly limiters: readonly KeyedLimiter[];
  /** True when a limit takes the units of the nested calls: a limit without `nested: false`. */
  readonly coversNested: boolean;
  /**
   * This method takes the cost of the call from each limit that covers it, in the sequence of the
   * limits. It gives the first refusal, or the entry of the call. A nested call (a depth over 0)
   * gets only the limits without `nested: false`.
   * - A rate limit before a refusal keeps its units, because its policy counts each take.
   * - An in-flight bound before a refusal gets its units back at once. The refused call does not run.
   * - A key, a cover, a cost or a store that throws rejects the entry. The in-flight bounds then get their units back.
   * - The entry of a call with units of an in-flight bound has a release. A call with no such units has none.
   */
  enter(call: LimitedCall): Promise<CallEntry>;
}

/** The options of `callLimiter()`. */
export interface CallLimiterOptions {
  /** The clock of the local store: give the clock of the server. */
  readonly clock: Clock;
  /** The stores that the replicas share, by the name of their dependency. */
  readonly stores?: Readonly<Record<string, LimiterStore>> | undefined;
  /**
   * This function gets each failed release: the name of the limit and the error. The units of that
   * release count until their lease ends. The server writes a warning. The default calls `console.warn`.
   */
  readonly onReleaseFailure?: ((limit: string, error: unknown) => void) | undefined;
}

/** The units that one call holds in one in-flight bound: the decision of the take, with its key. */
interface Held {
  readonly limiter: KeyedLimiter;
  readonly key: string;
  readonly decision: Decision;
}

/** The default report of a failed release. */
function warnReleaseFailure(limit: string, error: unknown): void {
  const text = errorMessage(error);
  writeLog(undefined, "warn", "A limit cannot release the units of a call", { limit, error }, `[callLimiter] The limit ${limit} cannot release the units of a call: ${text}. The units count until their lease ends.`);
}

/** The metadata key of the wait of a refusal, in milliseconds (the same key as `retry-after` of wire v1). */
const RETRY_AFTER = "retry-after";

/** This function tells if a key is a list of parts. */
function isPartList(key: CallLimitKey): key is readonly CallLimitKeyPart[] {
  return Array.isArray(key);
}

/** The value of one part of a key, or undefined. */
function partValue(part: CallLimitKeyPart, call: LimitedCall): string | undefined {
  if (part === "principal") return call.principal?.id;
  if (part === "route") return call.route;
  const value = call.principal?.claims?.[part.claim];
  return typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : undefined;
}

/** The text of one part of a key, for the declaration of the service. */
function partName(part: CallLimitKeyPart): string {
  return typeof part === "string" ? part : part.claim;
}

/** This function gives the function of the key of a limit. A list of parts gives the JSON of the values. */
function keyFunction(key: CallLimitKey): (call: LimitedCall) => string | undefined {
  if (typeof key === "function") return key;
  const parts = isPartList(key) ? key : [key];
  if (parts.length === 0) throw new Error("A key of a limit needs one part or more");
  return (call) => {
    const values: string[] = [];
    for (const part of parts) {
      const value = partValue(part, call);
      if (value === undefined) return undefined;
      values.push(value);
    }
    return values.length === 1 ? values[0] : JSON.stringify(values);
  };
}

/** The text of the key of a limit, for the declaration of the service. */
function keyNameOf(limit: CallLimit): string {
  if (limit.keyName !== undefined) return limit.keyName;
  if (typeof limit.key === "function") return "call";
  return (isPartList(limit.key) ? limit.key : [limit.key]).map(partName).join("+");
}

/** This function gives the function that tells if a limit covers a call. */
function coversFunction(covers: CallLimit["covers"]): (call: LimitedCall) => boolean {
  if (covers === undefined) return () => true;
  if (typeof covers === "function") return covers;
  const { writes, routes } = covers;
  const routeRule = routes === undefined ? undefined : exposePatterns(routes);
  return (call) => (writes === undefined || call.writes === writes) && (routeRule === undefined || routeRule(call.path));
}

/** This function gives the store of a limit: the local store, or the shared store of its dependency. */
function storeOf(limit: CallLimit, local: LimiterStore, stores: Readonly<Record<string, LimiterStore>>): LimiterStore {
  const spec = limit.store as LimiterStoreSpec | undefined;
  if (spec === undefined || spec.kind !== "shared") return local;
  const store = Object.prototype.hasOwnProperty.call(stores, spec.dependency) ? stores[spec.dependency] : undefined;
  if (store === undefined) {
    throw new Error(`The limit ${limit.name} keeps its counts in the shared store ${spec.dependency}, and limitStores has no store with that name`);
  }
  return store;
}

/**
 * This function gives the cost of each call for a limit. It refuses a fixed cost that is not a whole
 * number of 1 or more. The limiter refuses such a cost of a function at the take.
 */
function costFunction(limit: CallLimit): (call: LimitedCall) => number | undefined {
  const { cost } = limit;
  if (cost === undefined) return () => undefined;
  if (typeof cost === "function") return cost;
  if (!Number.isSafeInteger(cost) || cost < 1) throw new Error(`The cost of the limit ${limit.name} is a whole number of 1 or more, not ${String(cost)}`);
  return () => cost;
}

/**
 * This function makes the runtime of the limits of a server: one keyed limiter for each limit. The
 * local limits share one memory store on the clock of the options. It refuses two limits with one
 * name, a limit with a problem in its spec, and a shared store that `stores` does not have.
 */
export function callLimiter(limits: readonly CallLimit[], options: CallLimiterOptions): CallLimiter {
  const local = memoryStore(options.clock);
  const stores = options.stores ?? {};
  const names = new Set<string>();
  const entries = limits.map((limit) => {
    if (names.has(limit.name)) throw new Error(`Two limits have the name ${limit.name}: the name of a limit is unique`);
    names.add(limit.name);
    const keyOf = keyFunction(limit.key);
    const covers = coversFunction(limit.covers);
    const costOf = costFunction(limit);
    // A limit from a file can give the text "false": the check refuses it, so the limit does not count more than it says
    if (limit.nested !== undefined && typeof limit.nested !== "boolean") {
      throw new Error(`The field nested of the limit ${limit.name} is true, false or absent, not ${JSON.stringify(limit.nested)}`);
    }
    const limiter = keyedLimiter(limit.name, { key: keyNameOf(limit), policy: limit.policy, store: limit.store, evict: limit.evict }, storeOf(limit, local, stores));
    // A limit without the field takes the units of the nested calls too
    return { limiter, keyOf, covers, costOf, nested: limit.nested !== false };
  });
  const onReleaseFailure = options.onReleaseFailure ?? warnReleaseFailure;
  // Each release starts before the first await: a memory store gives the units back at once
  const releaseAll = async (held: readonly Held[]): Promise<void> => {
    if (held.length === 0) return;
    const results = await Promise.allSettled(held.map(({ limiter, key, decision }) => limiter.release(key, decision)));
    results.forEach((result, index) => {
      if (result.status === "rejected") onReleaseFailure(held[index]!.limiter.name, result.reason);
    });
  };
  return {
    limiters: entries.map((entry) => entry.limiter),
    coversNested: entries.some((entry) => entry.nested),
    async enter(call) {
      const held: Held[] = [];
      try {
        for (const { limiter, keyOf, covers, costOf, nested } of entries) {
          if (call.depth > 0 && !nested) continue;
          if (!covers(call)) continue;
          const key = keyOf(call);
          if (key === undefined) continue;
          const decision = await limiter.take(key, costOf(call));
          if (!decision.allowed) {
            // The refused call does not run: the in-flight bounds before the refusal get their units back
            await releaseAll(held);
            return { refused: { limit: limiter.name, refused: decision } };
          }
          // A rate policy gives no lease: only an in-flight bound holds units until the end of the call
          if (decision.lease !== undefined) held.push({ limiter, key, decision });
        }
      } catch (error) {
        // A second release of a decision gives back nothing, thus this release after a failed one is safe
        await releaseAll(held);
        throw error;
      }
      if (held.length === 0) return {};
      let released: Promise<void> | undefined;
      return { release: () => (released ??= releaseAll(held)) };
    },
  };
}

/** The place of a nested call for the limits: its depth (1 or more) and its input. */
export interface NestedPlace {
  readonly depth: number;
  readonly input: unknown;
}

/**
 * This function gives the facts of a call for the limits: its procedure, its effects, its principal
 * and its request. Without a nested place, the call is the call of the caller: the depth 0, with the
 * payload of the request as its input.
 */
export function limitedCall(procedure: { readonly path: ProcedurePath; readonly metadata?: unknown }, request: ServerRequest<unknown>, nested?: NestedPlace): LimitedCall {
  const effects = effectsOf(procedure);
  return {
    path: procedure.path,
    route: pathToKey(procedure.path),
    effects,
    writes: !isReadOnly(effects),
    principal: request.principal,
    request,
    depth: nested?.depth ?? 0,
    input: nested ? nested.input : request.payload,
  };
}

/**
 * This function gives the response of a refused call. A wait refusal is `RATE_LIMITED`, retryable,
 * with the wait in `retry-after` (milliseconds) and the cause in `reason`. A capacity refusal is
 * `PAYLOAD_TOO_LARGE`, not retryable, with `units` and `capacity`. The failure of a store stays on the server.
 * The text `what` names the refused call in the message.
 */
export function rateLimitedResponse(id: string, refusal: CallLimitRefusal, what = "the call"): ServerResponse<unknown> {
  const { limit, refused } = refusal;
  if (refused.cause === "capacity") {
    return {
      id,
      status: {
        type: "error",
        code: "PAYLOAD_TOO_LARGE",
        message: `The limit ${limit} of the host refuses ${what}: it costs ${String(refused.units)} units, over the capacity of ${String(refused.capacity)}`,
        retryable: false,
      },
      metadata: { reason: refused.cause, units: refused.units, capacity: refused.capacity },
    };
  }
  const waitMs = millisecondsIn(refused.retryAfter);
  const seconds = retryAfterSeconds(refused.retryAfter);
  return {
    id,
    status: {
      type: "error",
      code: "RATE_LIMITED",
      message: `The limit ${limit} of the host refuses ${what} (${refused.cause}): retry after ${seconds} s`,
      retryable: true,
    },
    metadata: { [RETRY_AFTER]: waitMs, reason: refused.cause },
  };
}

/** The facts of a call target that the limits read: a procedure, or the method of a handler of `register()`. */
export type LimitTarget = { readonly path: ProcedurePath; readonly metadata?: unknown };

/** The facts of a nested call that the limits read: its procedure, its path, its depth and its input. */
export interface NestedLimitTarget extends NestedPlace {
  readonly path: ProcedurePath;
  readonly procedure: LimitTarget;
}

/**
 * The admission of a call by the limits: the refusal, or the call goes in. A call that holds units
 * of an in-flight bound also gets their release (CLI-132).
 */
export type LimitAdmission =
  | { readonly refusal: ServerResponse<unknown>; readonly release?: undefined }
  | { readonly refusal?: undefined; readonly release?: CallLimitRelease | undefined };

/**
 * The limits of a server, as the engine reads them (CLI-40). `serverLimits()` makes them from the
 * declarations. The engine imports only this interface, so a server without limits loads no limiter.
 */
export interface ServerLimits {
  /** The keyed limiters, in the sequence of the limits. */
  readonly limiters: readonly KeyedLimiter[];
  /** True when a limit takes the units of the nested calls. */
  readonly coversNested: boolean;
  /**
   * The limits of a call at the door: the refusal, or the admission with the release of the units
   * of the in-flight bounds (CLI-132). A key or a cover function that throws gives
   * `INTERNAL_ERROR`, so a defect of a limit does not let a call in.
   */
  admit(target: LimitTarget, request: ServerRequest<unknown>): Promise<LimitAdmission>;
  /**
   * The limits of a nested call: the units of each limit without `nested: false` that covers it.
   * The method throws a refusal as a `CallLimitError`, so the error has the code, the wait and the
   * metadata of a refusal at the door. A key or a cover function that throws gives
   * `INTERNAL_ERROR`. The invocation calls the release at the end of the nested call (CLI-132).
   */
  admitNested(target: NestedLimitTarget, request: ServerRequest<unknown>): Promise<CallLimitRelease | undefined>;
}

/** This function gives an error with the code of a defect of the server. */
function internalError(message: string): Error {
  return Object.assign(new Error(message), { code: "INTERNAL_ERROR" });
}

/**
 * This function makes the limits of a server from their declarations: one keyed limiter for each
 * limit, on the clock of the server (CLI-40). `ProcedureServer` calls it for its option `limits`.
 *
 * @example
 * ```typescript
 * const server = new ServerEngine({ limits: serverLimits([{ name: "calls", key: "principal", limit }], { clock }) });
 * ```
 */
export function serverLimits(limits: readonly CallLimit[], options: CallLimiterOptions): ServerLimits {
  const limiter = callLimiter(limits, options);
  return {
    limiters: limiter.limiters,
    coversNested: limiter.coversNested,
    async admit(target, request) {
      try {
        const entry = await limiter.enter(limitedCall(target, request));
        return entry.refused ? { refusal: rateLimitedResponse(request.id, entry.refused) } : { release: entry.release };
      } catch (error) {
        return { refusal: errorResponse(request.id, internalError(`The limits of the server cannot admit the call: ${errorMessage(error)}`), request) };
      }
    },
    async admitNested(target, request) {
      const name = pathToKey(target.path);
      let entry: CallEntry;
      try {
        entry = await limiter.enter(limitedCall(target.procedure, request, target));
      } catch (error) {
        throw internalError(`The limits of the server cannot admit the nested call of ${name}: ${errorMessage(error)}`);
      }
      if (entry.refused) throw new CallLimitError(rateLimitedResponse(request.id, entry.refused, `the nested call of ${name}`));
      return entry.release;
    },
  };
}
