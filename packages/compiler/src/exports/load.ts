/**
 * The loader of an exports manifest: a procedure module from the manifest and the functions of
 * the package. The module works in a browser.
 */

import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import type * as z from "zod";
import {
  closeValue,
  defineModule,
  defineProcedure,
  handleModule,
  HANDLE_KEYWORD,
  handleScopeOf,
  InvocationError,
  isHandleRef,
  lazySchema,
  type AnyProcedure,
  type Effects,
  type HandleRef,
  type ProcedureContext,
  type ProcedureModule,
} from "@procedures/client/browser";
import type { ExportProcedure, ExportsConstruct, ExportsJsonSchema, ExportsManifest } from "./types.js";
import { CODEC_KEYWORD, CONSTRUCT_KEYWORD, EXPORTS_MANIFEST_FORMAT } from "./types.js";
import { argumentsOf, isPromiseLike, secondCallOf, type Maker, type PackageFunction } from "./arguments.js";
import { codecDecoder, errorFieldsOf, MAX_ITERATED_ITEMS } from "./codecs.js";
import { withDefinitions, zodOf } from "./definitions.js";
import { handleKindsOf, isPure } from "./handles.js";
import { jsonValue, type JsonContext } from "./json.js";
import { reachesProgram, registerOperator, withSubPrograms } from "./programs.js";

export { jsonValue } from "./json.js";

/** The scope of the spans of this loader. */
const LOADER_SCOPE = "@procedures/compiler";

/** The name of the span of one load of the functions of a package. */
export const LOAD_SPAN = "exports.load";

/** The attributes of the loader. `package` is on the span of a load. `items` is the count of a lazy sequence, on the span of the call. */
export const LOADER_ATTRIBUTES = { package: "procedures.package", items: "procedures.items" } as const;

/** The functions of a package: its module object, for example `await import("@mark1russell7/rational")`. */
export type ExportsFunctions = Readonly<Record<string, unknown>>;

/**
 * The functions of a package, or a function that loads them. A loader keeps a package and its
 * dependencies out of the process until the first call of one of its procedures.
 */
export type ExportsFunctionsSource = ExportsFunctions | (() => Promise<ExportsFunctions>);

/** The options of `exportsModule()`. */
export interface ExportsModuleOptions {
  /** The name of the module. The default is the package of the manifest, with its entry. */
  readonly name?: string;
}

/**
 * This function gives a procedure module from an exports manifest and the functions of its
 * package, for example `exportsModule(manifest, await import("@mark1russell7/rigor-statistics"))`.
 * Each procedure gives the properties of its input to its function in the order of `params`.
 * A call at a sub-program position of the input becomes a function (`./programs.ts`). The value
 * of a constructed input comes from its function of the package, before each call. The value of a
 * codec, for example a bigint, comes from its JSON form (`./codecs.ts`). The object of a handle
 * input comes from the handle scope of the caller, and the object of a handle output goes into it
 * (`./handles.ts`). Then the module brings `handleModule`, for `handle.list` and `handle.close`.
 *
 * The function throws when the manifest names a function that the package does not export: then
 * the manifest is older or newer than the package.
 *
 * In place of the functions, the function takes a loader, for example
 * `() => import("@mark1russell7/sqlite")`. The first call of a procedure starts the loader one time,
 * and the check of the names occurs then. A failed load does not stay: the next call loads again.
 * A procedure of a loader is not an operator of a sub-program, because an operator gives its
 * value at once.
 */
export function exportsModule(manifest: ExportsManifest, functions: ExportsFunctionsSource, options: ExportsModuleOptions = {}): ProcedureModule {
  if (manifest.format !== EXPORTS_MANIFEST_FORMAT) {
    throw new Error(`The manifest has the format ${String(manifest.format)}: this loader reads ${EXPORTS_MANIFEST_FORMAT}`);
  }
  const named = new Set(manifest.procedures.flatMap((procedure) => [procedure.name, ...constructsOf(procedure).flatMap((construct) => (construct ? [construct.function] : []))]));
  const source = typeof functions === "function" ? loadOnce(functions, named, manifest.package) : checked(functions, named, manifest.package);
  const procedures: AnyProcedure[] = manifest.procedures.map((procedure) => procedureOf(procedure, source, manifest.$defs));
  const name = options.name ?? (manifest.entry === "." ? manifest.package : `${manifest.package}/${manifest.entry.replace(/^\.\//, "")}`);
  const handles = manifest.procedures.some((procedure) => usesHandles(procedure));
  return defineModule(name, procedures, handles ? [handleModule] : []);
}

/** The functions of a package, after the check that it exports each function of the manifest. */
function checked(functions: ExportsFunctions, named: ReadonlySet<string>, pkg: string): ExportsFunctions {
  const missing = [...named].filter((name) => typeof functions[name] !== "function");
  if (missing.length > 0) throw new Error(`The package ${pkg} does not export the functions ${missing.join(", ")} of its manifest`);
  return functions;
}

/**
 * This function gives a loader that loads the functions one time, and checks them. A failed load
 * does not stay, so the next call loads again. Each load is a span, because the first call of a
 * package pays for it.
 */
function loadOnce(load: () => Promise<ExportsFunctions>, named: ReadonlySet<string>, pkg: string): () => Promise<ExportsFunctions> {
  let loading: Promise<ExportsFunctions> | undefined;
  return () => {
    if (loading !== undefined) return loading;
    const current = trace.getTracer(LOADER_SCOPE).startActiveSpan(LOAD_SPAN, { kind: SpanKind.INTERNAL, attributes: { [LOADER_ATTRIBUTES.package]: pkg } }, async (span) => {
      try {
        return checked(await load(), named, pkg);
      } catch (error) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        span.setAttribute("error.type", error instanceof Error ? error.name : "_OTHER");
        throw error;
      } finally {
        span.end();
      }
    });
    loading = current;
    current.catch(() => {
      if (loading === current) loading = undefined;
    });
    return current;
  };
}

/** The JSON Schema of the input of a procedure, with the definitions that it refers to. */
export function exportInputSchema(manifest: ExportsManifest, procedure: ExportProcedure): ExportsJsonSchema {
  return withDefinitions(procedure.input, manifest.$defs);
}

/** The JSON Schema of the output of a procedure, with the definitions that it refers to. */
export function exportOutputSchema(manifest: ExportsManifest, procedure: ExportProcedure): ExportsJsonSchema {
  return withDefinitions(procedure.output, manifest.$defs);
}

/** The abort signal of a call. */
type Signal = NonNullable<ProcedureContext["signal"]>;

/** The function of a procedure, and the function that makes the value of each constructed input. */
interface Bound {
  readonly fn: PackageFunction;
  readonly makers: readonly (Maker | undefined)[];
}

/** The schema of a value from its JSON Schema and the definitions of the manifest. The first use builds it. */
function schemaOf(schema: ExportsJsonSchema, defs: ExportsManifest["$defs"]): z.ZodType {
  return lazySchema(() => zodOf(schema, defs));
}

function procedureOf(procedure: ExportProcedure, source: ExportsFunctions | (() => Promise<ExportsFunctions>), defs: ExportsManifest["$defs"]): AnyProcedure {
  // A host loads each function of a package and calls few of them, so the first use builds a schema
  const input = schemaOf(procedure.input, defs);
  const output = schemaOf(procedure.output, defs);
  const programs = reachesProgram(procedure.input, defs);
  // The function, and the function that makes the value of each parameter with a constructed input
  const bind = (functions: ExportsFunctions): Bound => ({
    fn: functions[procedure.name] as PackageFunction,
    makers: constructsOf(procedure).map((construct) =>
      construct === undefined ? undefined : { make: functions[construct.function] as PackageFunction, params: construct.params, ...(construct.result === undefined ? {} : { result: construct.function }) },
    ),
  });
  // A loader binds the functions at the first call
  const eager = typeof source === "function" ? undefined : bind(source);
  let bound = eager;
  // The decoded form of each codec of the input, for example a bigint for its decimal string
  const decode = codecDecoder(procedure.input, defs);
  // The output of a lazy sequence is the list of its items
  const iterated = procedure.output[CODEC_KEYWORD] === "iterated";
  const callWith = (functions: Bound, record: Record<string, unknown>, signal?: Signal): unknown => {
    const decoded = decode === undefined ? record : (decode(record) as Record<string, unknown>);
    const first = functions.fn(...argumentsOf(procedure, decoded, functions.makers));
    const made = procedure.secondCall === undefined ? first : secondCallOf(procedure, first, decoded, functions.makers);
    if (!iterated) return made;
    return isPromiseLike(made) ? made.then((given) => itemsOf(procedure, given, signal)) : itemsOf(procedure, made, signal);
  };
  const call = async (record: Record<string, unknown>, signal?: Signal): Promise<unknown> => {
    bound ??= bind(await (source as () => Promise<ExportsFunctions>)());
    return callWith(bound, record, signal);
  };
  // The kind of each handle input, and the kind of a handle output
  const properties = (procedure.input["properties"] ?? {}) as Record<string, ExportsJsonSchema>;
  const handleInputs = Object.entries(properties).flatMap(([name, schema]) => {
    const kinds = handleKindsOf(schema);
    return kinds === undefined ? [] : [[name, kinds] as const];
  });
  // The kind of the object of an output is the kind of its class: one kind
  const outputKinds = handleKindsOf(procedure.output);
  if (outputKinds !== undefined && outputKinds.length !== 1) {
    throw new Error(`The output of ${procedure.name} has the handle kinds ${outputKinds.join(", ")}: an output has one kind`);
  }
  const handleOutput = outputKinds?.[0];
  // The first output reads the schema for the fields of its errors
  let context: JsonContext | undefined;
  const outputOf = (made: unknown): unknown => {
    if (context === undefined) {
      const errorFields = errorFieldsOf(procedure.output, defs);
      context = { procedure, ...(errorFields === undefined ? {} : { errorFields }) };
    }
    return jsonValue(made, context);
  };
  const defined = defineProcedure({
    path: [...procedure.path],
    input,
    output,
    metadata: {
      ...(procedure.description !== undefined ? { description: procedure.description } : {}),
      ...(procedure.effects !== undefined ? { effects: procedure.effects } : {}),
      ...(procedure.fsRoot !== undefined ? { fsRoot: procedure.fsRoot } : {}),
    },
    handler: async (value: unknown, ctx?: ProcedureContext) => {
      let record = (value ?? {}) as Record<string, unknown>;
      if (programs) record = (await withSubPrograms(record, procedure.input, defs, procedure.path, ctx)) as Record<string, unknown>;
      // A union of a handle and a list takes the list as it is, so a call with no handle needs no scope.
      // The inline form of a record is an object too: only an object with the one key `handle` is a handle
      const refs = handleInputs.filter(([name]) => isHandleRef(record[name]) && Object.keys(record[name] as object).length === 1);
      const given = record;
      if (refs.length > 0) {
        const scope = handleScopeOf(ctx);
        record = { ...record };
        for (const [name, kinds] of refs) record[name] = scope.get(record[name] as HandleRef, kinds);
      }
      if (handleOutput === undefined) {
        const made = await call(record, ctx?.signal);
        if (iterated) trace.getActiveSpan()?.setAttribute(LOADER_ATTRIBUTES.items, (made as unknown[]).length);
        return outputOf(made);
      }
      // The scope must exist before the call, so a call with no scope opens no object
      const scope = handleScopeOf(ctx);
      const made = await call(record, ctx?.signal);
      // The function can give an object of its input. The caller holds this object, so it keeps the one handle
      const held = refs.find(([name]) => record[name] === made);
      if (held !== undefined) {
        ctx?.signal?.throwIfAborted();
        return given[held[0]];
      }
      if (made === undefined || made === null) return null;
      try {
        // After an abort, no caller gets the handle
        ctx?.signal?.throwIfAborted();
        return scope.open(handleOutput, made);
      } catch (error) {
        // The caller has no handle of the object, so this call still owns it
        await closeRefused(made);
        throw error;
      }
    },
  }) as AnyProcedure;
  // A sub-program calls a pure function that gives its value at once, and that takes no sub-program.
  // A handle in a union with an iterable list reads the scope only for a handle, so the operator takes the list
  const operatorInput = operatorInputSchema(procedure.input, handleInputs);
  const operatorEffects = handleInputs.length === 0 ? procedure.effects : withoutHandleReads(procedure.effects);
  if (eager !== undefined && !programs && operatorInput !== undefined && handleOutput === undefined && procedure.async !== true && isPure(operatorEffects)) {
    const listInput = operatorInput === procedure.input ? input : schemaOf(operatorInput, defs);
    registerOperator(defined.handler as object, { path: procedure.path, input: listInput, call: (record) => outputOf(callWith(eager, record)) });
  }
  return defined;
}

/**
 * This function closes an object that no handle holds. An error of the close goes to the span of the
 * call. Thus the caller gets the reason of the refusal, and not this second error.
 */
async function closeRefused(made: unknown): Promise<void> {
  try {
    await closeValue(made);
  } catch (error) {
    trace.getActiveSpan()?.recordException(error instanceof Error ? error : String(error));
  }
}

/**
 * The input schema of the operator of a procedure. A sub-program has no handle scope. So each handle
 * input keeps only the other members of its union, and one of them must be an iterable list. The
 * result is undefined when a handle input has no such list.
 */
function operatorInputSchema(input: ExportsJsonSchema, handleInputs: ReadonlyArray<readonly [string, readonly string[]]>): ExportsJsonSchema | undefined {
  if (handleInputs.length === 0) return input;
  const properties = { ...((input["properties"] ?? {}) as Record<string, ExportsJsonSchema>) };
  for (const [name] of handleInputs) {
    const { anyOf, ...rest } = properties[name] ?? {};
    if (!Array.isArray(anyOf)) return undefined;
    const others = (anyOf as ExportsJsonSchema[]).filter((member) => !(HANDLE_KEYWORD in member));
    if (!others.some((member) => member[CODEC_KEYWORD] === "iterable")) return undefined;
    properties[name] = others.length === 1 ? { ...rest, ...others[0] } : { ...rest, anyOf: others };
  }
  return { ...input, properties };
}

/** The effects without the read of the handle scope. */
function withoutHandleReads(effects: Effects | undefined): Effects | undefined {
  return effects?.reads === undefined ? effects : { ...effects, reads: effects.reads.filter((name) => name !== "handles") };
}

/** True when a procedure takes or gives a handle. */
function usesHandles(procedure: ExportProcedure): boolean {
  const properties = (procedure.input["properties"] ?? {}) as Record<string, ExportsJsonSchema>;
  return handleKindsOf(procedure.output) !== undefined || Object.values(properties).some((schema) => handleKindsOf(schema) !== undefined);
}

/**
 * The construct of each parameter, in the order of the parameters and then of the parameters of
 * the second call: undefined for a JSON input.
 */
function constructsOf(procedure: ExportProcedure): (ExportsConstruct | undefined)[] {
  const properties = (procedure.input["properties"] ?? {}) as Record<string, ExportsJsonSchema | undefined>;
  return [...procedure.params, ...(procedure.secondCall ?? [])].map((name) => properties[name]?.[CONSTRUCT_KEYWORD] as ExportsConstruct | undefined);
}

/**
 * The items of a lazy sequence, up to the `maxItems` of the output. A sequence with more items is an
 * error, because a short list looks like the full result. The end of the read closes the generator,
 * also after an error.
 *
 * A caller that aborts the call stops the read of an async sequence between two items. A sequence that
 * is not async gives its items in one turn of the event loop, and no abort occurs in that turn. So only
 * an abort before the read stops it, and the limit of the items ends it.
 */
function itemsOf(procedure: ExportProcedure, sequence: unknown, signal: Signal | undefined): unknown[] | Promise<unknown[]> {
  const limit = typeof procedure.output["maxItems"] === "number" ? procedure.output["maxItems"] : MAX_ITERATED_ITEMS;
  const items: unknown[] = [];
  const add = (item: unknown): void => {
    signal?.throwIfAborted();
    if (items.length >= limit) {
      throw new InvocationError("OUTPUT_VALIDATION_ERROR", `The function ${procedure.name} gives more than ${limit} items. Give it a smaller input, or limit the sequence first`, [...procedure.path]);
    }
    items.push(item);
  };
  if (procedure.async === true && sequence !== null && typeof sequence === "object" && Symbol.asyncIterator in sequence) {
    return (async () => {
      for await (const item of sequence as AsyncIterable<unknown>) add(item);
      return items;
    })();
  }
  for (const item of sequence as Iterable<unknown>) add(item);
  return items;
}

