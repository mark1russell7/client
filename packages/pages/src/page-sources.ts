/**
 * The sources of a page, with the read rule before each read.
 *
 * - The host gives one `PageSource` for each kind of source. It tells the workspaces that the rows of a request come from.
 * - The rule runs on the request with the value of each argument, because an argument can name a workspace.
 * - The kind `procedure` starts only a read procedure with the flag for pages, as an action of a page does.
 * - A cached output has a key with the class of rights of the reader. A source with a cache does not get the caller,
 *   only that class. Thus its output cannot depend on a right that the key does not hold.
 * - The expose rule of the call applies to each procedure too. Thus a page starts no procedure that its caller cannot call.
 * - The rules run before the cache. A hit of the cache opens nothing.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import type { Fields } from "@mark1russell7/optional/read";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { callRefusal, type ProcedureLookup } from "@mark1russell7/render-page";
import { resolveArgs, type Binding, type SourceRequest } from "@mark1russell7/splay/bind";
import { withinBudget } from "./draw.js";
import { exposeRefusal, PROCEDURE_SOURCE, type ExposeRule } from "./expose.js";
import { sourceRefusal, type PageRights } from "./page-rights.js";
import { observedSource, recordQuestionFailure } from "./telemetry.js";

/** The reader of a source with a cache: only the class of rights. */
export interface ClassReader {
  /** The class of rights: each workspace that the caller and the page read. */
  readonly workspaces: readonly string[];
}

/** The reader of a source with no cache. */
export interface CallerReader extends ClassReader {
  /** This function calls a procedure as the caller, through the client of the call. */
  readonly call: (name: string, input: unknown) => Promise<unknown>;
}

/**
 * The workspaces that the rows of a request come from. No workspace means that the rule refuses the request.
 *
 * `pages.read` also asks for an action whose input needs the event. That request has only the fixed arguments.
 */
export type WorkspacesOf = (request: SourceRequest) => readonly string[] | Promise<readonly string[]>;

/** One kind of source of the pages of a host. */
export type PageSource =
  | { readonly workspaces: WorkspacesOf; readonly cached?: false; readonly read: (request: SourceRequest, reader: CallerReader) => unknown }
  | { readonly workspaces: WorkspacesOf; readonly cached: true; readonly read: (request: SourceRequest, reader: ClassReader) => unknown };

/** The cache of the outputs of the sources. The host sets its size and the age of its entries. */
export interface PageCache {
  /** This function gives the entry of a key, or `undefined`. */
  readonly get: (key: string) => { readonly output: unknown } | undefined | Promise<{ readonly output: unknown } | undefined>;
  /** This function keeps the entry of a key. */
  readonly set: (key: string, entry: { readonly output: unknown }) => unknown;
}

/** The things that a read of a source needs. */
export interface SourceHost {
  readonly sources: Readonly<Record<string, PageSource>>;
  readonly cache?: PageCache | undefined;
  readonly procedures: ProcedureLookup;
  readonly rights: PageRights;
  /** The expose rule of the call. With no rule, the caller can call each procedure. */
  readonly expose: ExposeRule;
  /** The time budget of each read, and of the question for the workspaces of a source, in milliseconds. */
  readonly budgetMs: number;
  readonly call: CallerReader["call"];
}

/**
 * This function gives the source of the kind `procedure`. It calls the procedure as the caller, so the checks of that
 * procedure run too. The host tells the workspaces of each request, for example from the input.
 *
 * ```ts
 * procedureSource((request) => [String(request.args["workspace"])]);
 * ```
 */
export function procedureSource(workspaces: WorkspacesOf): PageSource {
  return { workspaces, read: (request, reader) => reader.call(request.name, request.args) };
}

/**
 * This function gives the key of a cached output. The key holds the class of rights of the reader, so a caller with
 * other rights does not get the output. It is a hash, so a cache shows no argument in its keys.
 */
export function sourceCacheKey(workspaces: readonly string[], request: SourceRequest): string {
  return canonicalHash({ rights: [...new Set(workspaces)].sort(), kind: request.kind, name: request.name, args: request.args });
}

/** This function applies the rules of the kind, of the caller and of the procedure. It gives the words of the refusal, or `undefined`. */
export function kindRefusal(request: SourceRequest, host: SourceHost): string | undefined {
  if (!Object.hasOwn(host.sources, request.kind)) return "this host has no source of this kind for a page";
  return exposeRefusal(request, host.expose) ?? (request.kind === PROCEDURE_SOURCE ? callRefusal(request.name, host.procedures) : undefined);
}

/**
 * This function asks the source for the workspaces of a request. Call `kindRefusal` first. A question that fails gives
 * the words of a refusal and a log record.
 */
export async function requestWorkspaces(request: SourceRequest, host: SourceHost): Promise<Result<readonly string[], string>> {
  const source = host.sources[request.kind]!;
  try {
    return ok(await withinBudget(() => source.workspaces(request), host.budgetMs, "The question for the workspaces of a source"));
  } catch (error) {
    // The message of the error can hold private data, so the log record has only its type
    recordQuestionFailure(request.kind, error);
    return err("the host cannot tell the workspace of this source");
  }
}

/** This function applies the rules to a request. It gives the words of the refusal, or `undefined` when the read is open. */
export async function requestRefusal(request: SourceRequest, host: SourceHost): Promise<string | undefined> {
  const refusal = kindRefusal(request, host);
  if (refusal !== undefined) return refusal;
  const workspaces = await requestWorkspaces(request, host);
  return workspaces.tag === "err" ? workspaces.error : sourceRefusal(host.rights, workspaces.value);
}

/** This function gives the request of a binding that the rules open, or the words of the refusal. */
export async function bindingRequest(binding: Binding, state: Fields, host: SourceHost): Promise<Result<SourceRequest, string>> {
  const args = resolveArgs(binding.source.args, { state });
  if (args.tag === "err") return err("an argument of the source has no value");
  const request: SourceRequest = { kind: binding.source.kind, name: binding.source.name, args: args.value };
  const refusal = await requestRefusal(request, host);
  return refusal === undefined ? ok(request) : err(refusal);
}

/**
 * This function reads the source of a request that the rules opened, from the cache or from the source. Call
 * `requestRefusal` first. It gives one span for each read. The time budget includes the cache, so a cache with no answer
 * gives a failed read.
 */
export function readOpenSource(request: SourceRequest, host: SourceHost): Promise<unknown> {
  const source = host.sources[request.kind]!;
  const { workspaces } = host.rights;
  const read = async (cacheState: (state: "hit" | "miss") => void): Promise<unknown> => {
    if (source.cached !== true) return source.read(request, { workspaces, call: host.call });
    const key = sourceCacheKey(workspaces, request);
    const kept = await host.cache?.get(key);
    if (kept !== undefined) {
      cacheState("hit");
      return kept.output;
    }
    if (host.cache !== undefined) cacheState("miss");
    const output = await source.read(request, { workspaces });
    await host.cache?.set(key, { output });
    return output;
  };
  return observedSource(request.kind, (cacheState) => withinBudget(() => read(cacheState), host.budgetMs, "The read of a source"));
}
