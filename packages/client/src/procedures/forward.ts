/**
 * The procedures of a running peer, forwarded.
 *
 * A peer with a state, for example a daemon, keeps its procedures in its own process. A host does
 * not load a second copy of them. It reads the manifest of the peer, and it makes a stub for each
 * entry. The handler of a stub sends the call to the peer. The peer examines the input with its own
 * schemas and applies its own policy. The stub gives the JSON Schemas of the entry to a tool list,
 * and the declared effects of the entry to the policy of the host.
 */

import { pathToKey, type AnyProcedure, type ProcedureContext, type ProcedureModule, type ProcedurePath } from "./types.js";
import type { JsonSchema, JsonSchemaSource, StandardSchemaV1 } from "./schema.js";
import type { ProcedureEntry, ProcedureManifest, ToolDescription } from "./manifest.js";
import { cautiousHintsOf } from "./hints.js";

/**
 * The namespaces of each host: a forwarded module leaves them out, unless `namespaces` names them.
 * The handles of a host are its own (`handle`), so a peer does not forward them.
 */
export const HOST_NAMESPACES: readonly string[] = Object.freeze(["client", "procedure", "handle"]);

/** The function that sends one call to the peer and gives its result: the last item of a stream. */
export type ForwardCall = (path: ProcedurePath, input: unknown, signal: AbortSignal | undefined) => Promise<unknown>;

/** The options of `forwardedModule`. */
export interface ForwardOptions {
  /** The name of the module. */
  readonly name: string;
  /** The namespaces to forward. The default is each namespace of the manifest except `HOST_NAMESPACES`. */
  readonly namespaces?: readonly string[] | undefined;
  /** A path in front of each local path. With `["peer"]`, the entry `jobs.list` becomes `peer.jobs.list` here. */
  readonly prefix?: ProcedurePath | undefined;
}

/** A schema that accepts each value: the peer examines the value. Its JSON Schema is the schema of the entry. */
function forwardedSchema(json: JsonSchema | undefined): StandardSchemaV1 & JsonSchemaSource {
  return {
    "~standard": { version: 1, vendor: "procedures-forward", validate: (value: unknown) => ({ value }) },
    ...(json ? { "~jsonSchema": json } : {}),
  };
}

/** This function tells if the module forwards an entry. */
function forwards(entry: ProcedureEntry, namespaces: readonly string[] | undefined): boolean {
  // A stream without an end has no last item, so a call of it does not end
  if (entry.unboundedStream === true || !entry.hasHandler) return false;
  const namespace = entry.path[0] ?? "";
  return namespaces ? namespaces.includes(namespace) : !HOST_NAMESPACES.includes(namespace);
}

/** This function tells if a value of a manifest is a list of field names. */
function isFieldList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((field) => typeof field === "string");
}

/** This function tells if the untrusted fields of an entry are readable: absent, or a list of names in a record. */
function isReadable(tool: unknown): boolean {
  if (tool === undefined) return true;
  if (tool === null || typeof tool !== "object" || Array.isArray(tool)) return false;
  const { untrusted } = tool as { untrusted?: unknown };
  return untrusted === undefined || isFieldList(untrusted);
}

/**
 * The tool metadata of an entry. The manifest is data of another process, possibly of a newer
 * version. Thus a field with a wrong form stays out, and one bad entry does not stop the host.
 */
function toolOf(tool: ToolDescription | undefined): ToolDescription {
  if (tool === null || typeof tool !== "object") return {};
  const { title, taskSupport, untrusted } = tool;
  const toolHints = cautiousHintsOf(tool.toolHints);
  return {
    ...(typeof title === "string" ? { title } : {}),
    ...(taskSupport === "optional" || taskSupport === "required" ? { taskSupport } : {}),
    ...(untrusted !== undefined && isFieldList(untrusted) ? { untrusted } : {}),
    ...(toolHints !== undefined ? { toolHints } : {}),
  };
}

/**
 * The stub of one entry. Its handler sends the call to the path of the entry on the peer. Without
 * its untrusted fields, text from outside has no envelope. Thus each call of an entry
 * whose list of them is unreadable is an error, and the other entries of the peer work.
 */
function stubOf(entry: ProcedureEntry, call: ForwardCall, prefix: ProcedurePath): AnyProcedure {
  const remote = [...entry.path];
  const readable = isReadable(entry.tool);
  return {
    path: [...prefix, ...remote],
    input: forwardedSchema(entry.input),
    output: forwardedSchema(entry.output),
    metadata: {
      ...(entry.description !== undefined ? { description: entry.description } : {}),
      ...(entry.tags !== undefined ? { tags: [...entry.tags] } : {}),
      ...(entry.effects !== undefined ? { effects: entry.effects } : {}),
      ...(entry.deprecated === true ? { deprecated: true } : {}),
      ...(entry.cli ?? {}),
      // The title, the task support, the untrusted fields and the hints: the tool is the same tool on this host
      ...toolOf(entry.tool),
      forwarded: pathToKey(remote),
    },
    handler: async (input: unknown, ctx?: ProcedureContext) => {
      if (!readable) throw new Error(`The manifest entry ${pathToKey(remote)} has untrusted fields that this version cannot read`);
      return call(remote, input, ctx?.signal);
    },
  } as AnyProcedure;
}

/**
 * This function makes a module of stubs from the manifest of a peer. A stub has the description, the
 * schemas, the effects, the command-line metadata and the tool metadata of its entry. Its metadata
 * `forwarded` gives the key of the entry on the peer. The module leaves out each stream without an
 * end and each entry without a handler.
 */
export function forwardedModule(manifest: ProcedureManifest, call: ForwardCall, options: ForwardOptions): ProcedureModule {
  const prefix = [...(options.prefix ?? [])];
  return {
    name: options.name,
    procedures: manifest.procedures.filter((entry) => forwards(entry, options.namespaces)).map((entry) => stubOf(entry, call, prefix)),
  };
}
