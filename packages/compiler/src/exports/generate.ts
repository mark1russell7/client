/**
 * The generator of an exports manifest: the procedures of a package from its declaration files.
 *
 * It reads the entry `.d.ts` file of a package with the type checker of TypeScript. It gives a
 * procedure for each public function whose inputs and output are JSON, or have a codec
 * (`./codecs.ts`). An instance of a class at the top of a parameter or of the output is a handle
 * (`./handles.ts`). The schemas come from the types, and the descriptions come from the doc comments.
 *
 * TypeScript 7 has no compiler API in JavaScript. So this module reads the compiler API of
 * TypeScript 5 as the package `typescript-api` (`npm:typescript@^5.9.3`), as the site of this
 * repository does. A user of this entry installs that package. The end of this shortcut: the
 * stable API of TypeScript 7.
 */

import ts from "typescript-api";
import type * as TS from "typescript-api";
import { escapeRegExp } from "@mark1russell7/text";
import { editDistance } from "@mark1russell7/text/typo";
import type { Effects, FsRootRules } from "@procedures/client/browser";
import { HANDLE_KEYWORD, handleSchema } from "@procedures/client/browser";
import { BIGINT_PATTERN, MAX_ITERATED_ITEMS, errorSchema, nonFiniteNumberSchema } from "./codecs.js";
import { TYPED_ARRAYS } from "./typed-arrays.js";
import { mergeEqualDefinitions, rewritten } from "./dedupe.js";
import { handleKindsOf, withHandleEffects } from "./handles.js";
import { SourceFileStore } from "./source-files.js";
import {
  CODEC_KEYWORD,
  CONSTRUCT_KEYWORD,
  EXPORTS_MANIFEST_FORMAT,
  PROGRAM_KEYWORD,
  TYPED_ARRAY_KEYWORD,
  type ExportsCodec,
  type ExportExemption,
  type ExportProcedure,
  type ExportsConstruct,
  type ExportsJsonSchema,
  type ExportsManifest,
  type ExportsProgram,
} from "./types.js";

/** The data that a package adds to the generated manifest: the overlay. */
export interface ExportsOverlay {
  /** The effects of each procedure. Absent: unknown. A package of pure functions gives `{ reads: [], writes: [] }`. */
  readonly effects?: Effects;
  /**
   * The rules of each procedure under the root of a host: the inputs that name a file or a folder.
   * An empty object confines a procedure that names no path, for example one that reads a handle.
   */
  readonly fsRoot?: FsRootRules;
  /** The changes for single functions, by the name of the export. */
  readonly functions?: Readonly<Record<string, ExportsFunctionOverlay>>;
  /**
   * The function that makes a constructed input, by the name of its type, for example
   * `{ "Random": "random" }`. It is necessary only when more than one pure function gives the type.
   */
  readonly constructors?: Readonly<Record<string, string>>;
  /**
   * True: each number of the manifest has the codec `non-finite`. Then an input and an output hold
   * `Infinity`, `-Infinity` and `NaN` as the strings of their names. Absent: a number is finite.
   */
  readonly nonFinite?: boolean;
}

/** The overlay of one function. */
export interface ExportsFunctionOverlay {
  /** The effects of this function, in place of the effects of the package. */
  readonly effects?: Effects;
  /** The rules of this function under the root of a host, in place of the rules of the package. */
  readonly fsRoot?: FsRootRules;
  /** The reason why this function has no procedure. */
  readonly exempt?: string;
  /**
   * The index of the signature that the procedure has, for a function with two or more signatures.
   * The first signature of the declarations has the index 0. Absent: such a function is exempt.
   */
  readonly signature?: number;
  /**
   * The parameters of the type `unknown` that take an error. Each one gets the codec `error`, so the
   * function gets an `Error` and not a plain object.
   */
  readonly errors?: readonly string[];
}

/** The options of `generateExportsManifest()`. */
export interface GenerateExportsOptions {
  /** The path of the entry declaration file, for example `node_modules/<package>/build/index.d.ts`. */
  readonly declarations: string;
  /** The npm name of the package. */
  readonly package: string;
  /** The version of the package. */
  readonly version?: string;
  /** The entry of the package. The default is `.`. */
  readonly entry?: string;
  /** The first segments of the path of each procedure. */
  readonly namespace: readonly string[];
  /** The data that the package adds. */
  readonly overlay?: ExportsOverlay;
}

/** A type that is not JSON: the reason and the type, for the exemption. */
class NotJson extends Error {
  readonly what: string;
  readonly isFunction: boolean;
  /** The names of the properties from the parameter or the output to the type. */
  readonly path: readonly string[];
  constructor(what: string, isFunction: boolean, path: readonly string[] = []) {
    super(what);
    this.what = what;
    this.isFunction = isFunction;
    this.path = path;
  }

  /** The same error, one property deeper. */
  inside(property: string): NotJson {
    return new NotJson(this.what, this.isFunction, [property, ...this.path]);
  }

  /** The text of the exemption, for example `options.compare: (a: number) => number`. */
  detail(root?: string): string {
    const path = root === undefined ? this.path : [root, ...this.path];
    return path.length ? `${path.join(".")}: ${this.what}` : this.what;
  }
}

/** A public function with one signature. */
interface Candidate {
  readonly name: string;
  readonly signature: TS.Signature;
  /** True when the overlay says that the function has no procedure. */
  readonly exempt: boolean;
}

/** A pure function of the package that gives a type that is not JSON: it makes a constructed input. */
interface Factory {
  readonly name: string;
  readonly signature: TS.Signature;
  /** True when the overlay says that the function has no procedure. */
  readonly exempt: boolean;
  /** True when the function gives a `Result` whose value has the type. */
  readonly result?: true;
}

/** The JSON input of a factory: the schema of a constructed input, and the call that makes the value. */
interface FactoryInput {
  readonly schema: ExportsJsonSchema;
  readonly construct: ExportsConstruct;
}

/** The deepest schema that the generator makes. A deeper type fails closed. */
const MAX_DEPTH = 64;

/** The fewest times that a name occurs on the way to the deepest level, for a type that holds itself and grows. */
const GROWS_AFTER = 4;

/** The pattern of the property name that JavaScript makes from a number, with no start and no end. */
const NUMBER_KEY = "(?:-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:e[+-][0-9]+)?|-?Infinity|NaN)";

/** The most types that the walk of `holdsItself()` reads. */
const MAX_WALKED_TYPES = 5_000;

/**
 * The schema of each JSON value but null. In TypeScript, the type `{}` takes each value but null and
 * undefined, and `NonNullable<T>` is `T & {}`. The schema lists the types, because zod cannot read `not`.
 */
const NOT_NULL: ExportsJsonSchema = { type: ["boolean", "number", "string", "array", "object"] };

/** The names of the global object types that have no JSON form. */
const NOT_JSON_GLOBALS = new Set([
  "Date", "Map", "Set", "ReadonlyMap", "ReadonlySet", "WeakMap", "WeakSet", "WeakRef", "RegExp", "Promise", "Error",
  "ArrayBuffer", "SharedArrayBuffer", "DataView", "Uint8Array", "Uint8ClampedArray", "Int8Array",
  "Uint16Array", "Int16Array", "Uint32Array", "Int32Array", "Float32Array", "Float64Array",
  "BigInt64Array", "BigUint64Array", "ReadableStream", "WritableStream", "AbortSignal",
  "AbortController", "Blob", "URL", "Iterator", "IterableIterator", "Generator", "AsyncGenerator",
  "AsyncIterable", "AsyncIterableIterator", "Iterable", "Symbol",
]);

/** The codec of each global type that has one, by the name of the type. */
const CODEC_TYPES: ReadonlyMap<string, ExportsCodec> = new Map([
  ["Map", "map"],
  ["ReadonlyMap", "map"],
  ["Set", "set"],
  ["ReadonlySet", "set"],
  ["Iterable", "iterable"],
  ["Date", "date"],
  ["Error", "error"],
  // Bytes (a Uint8Array) are a typed array too: a list of integers from 0 to 255
  ...[...TYPED_ARRAYS.keys()].map((name) => [name, "typed-array"] as const),
]);

/**
 * The global types of a lazy sequence. At the top of an output, the procedure gives the list of the
 * items, up to a limit. The second type argument of a generator is the value at its end.
 */
const ITERATED_TYPES: ReadonlyMap<string, { readonly isAsync: boolean; readonly gives: boolean }> = new Map([
  ["Iterable", { isAsync: false, gives: false }],
  ["IterableIterator", { isAsync: false, gives: false }],
  ["Generator", { isAsync: false, gives: true }],
  ["AsyncIterable", { isAsync: true, gives: false }],
  ["AsyncIterableIterator", { isAsync: true, gives: false }],
  ["AsyncGenerator", { isAsync: true, gives: true }],
]);

/** The options of the TypeScript program of a declaration file. */
const COMPILER_OPTIONS: TS.CompilerOptions = {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  // The types of Node.js resolve the node: modules, for example DatabaseSync of node:sqlite
  types: ["node"],
};

/** The parsed files of all manifests of this process that start from a declaration file. */
export const SOURCE_FILES: SourceFileStore = new SourceFileStore(COMPILER_OPTIONS);

/**
 * The options of the program of a TypeScript source file. The file can be the input of a bundler, so its
 * imports can have no file extension. The resolution of a bundler reads that form, and the forms with
 * `.js` and `.ts`.
 */
const SOURCE_OPTIONS: TS.CompilerOptions = {
  ...COMPILER_OPTIONS,
  module: ts.ModuleKind.Preserve,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  allowImportingTsExtensions: true,
};

/** The parsed files of the manifests that start from a source file. A store has one set of options. */
const BUNDLER_FILES = new SourceFileStore(SOURCE_OPTIONS);

/** This function gives the options and the parsed files of an entry. A declaration file resolves as Node.js does. */
function programOf(entry: string): { readonly options: TS.CompilerOptions; readonly files: SourceFileStore } {
  return /\.d\.[cm]?ts$/.test(entry) ? { options: COMPILER_OPTIONS, files: SOURCE_FILES } : { options: SOURCE_OPTIONS, files: BUNDLER_FILES };
}

/**
 * This function reads the entry declaration file of a package and gives its exports manifest.
 * The order of the procedures and of the exemptions is the order of the names, so the output is
 * the same on each run.
 */
export function generateExportsManifest(options: GenerateExportsOptions): ExportsManifest {
  // Node.js resolves the imports of a package from its real path, not from a link to it: a link of
  // pnpm in node_modules has no sibling packages. So the program reads the real path.
  const absolute = ts.sys.resolvePath(options.declarations);
  const resolved = (ts.sys.realpath?.(absolute) ?? absolute).split("\\").join("/");
  // The folder of the declarations is the current folder, so the type roots are the folders above it
  const { options: compilerOptions, files } = programOf(resolved);
  const host = files.hostIn(resolved.slice(0, resolved.lastIndexOf("/")));
  const program = ts.createProgram({ rootNames: [resolved], options: compilerOptions, host });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(resolved);
  if (!source) throw new Error(`The declaration file ${options.declarations} is not readable`);
  const moduleSymbol = checker.getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(`The declaration file ${options.declarations} is not a module`);

  const defs = new Map<string, ExportsJsonSchema>();
  const defNames = new Map<TS.Type, string>();
  /** The types with an answer of `holdsItself()`. A walk of a large type is not free. */
  const selfHolding = new Map<TS.Type, boolean>();
  /** The types from the parameter or the output to the type that `schemaOf()` reads at this time. */
  const walked: TS.Type[] = [];
  /** The names of the types that the generator looked for in `overlay.constructors`. */
  const askedTypes = new Set<string>();
  const procedures: ExportProcedure[] = [];
  const exempt: ExportExemption[] = [];
  const classes: string[] = [];
  let values = 0;
  let types = 0;
  const overlay = options.overlay ?? {};

  const exports = [...checker.getExportsOfModule(moduleSymbol)].sort((a, b) => compare(a.name, b.name));
  const candidates = candidatesOf(exports);
  const factories = factoriesOf(candidates);
  // The classes that a function of the package takes or gives at the top: the kinds of its handles
  const handleClasses = handleClassesOf(candidates);
  // The records of the package that a function gives and a function takes, and that are not JSON in
  // an output, with their kinds: each one is a handle too
  const recordHandles = recordHandlesOf(candidates);
  // A factory whose input reaches its own type has no input: null
  const factoryInputs = new Map<Factory, FactoryInput | null>();
  for (const exported of exports) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const name = exported.name;
    // A re-export whose module does not resolve has no declaration. It fails closed, as a function
    if (exported.flags & ts.SymbolFlags.Alias && !symbol.declarations?.length) {
      exempt.push({ name, reason: "unresolved", detail: "the export does not resolve, for example its module is not installed" });
      continue;
    }
    if (symbol.flags & ts.SymbolFlags.Class) {
      classes.push(name);
      continue;
    }
    const isFunction = (symbol.flags & ts.SymbolFlags.Function) !== 0;
    const isValue = (symbol.flags & ts.SymbolFlags.Variable) !== 0;
    if (!isFunction && !isValue) {
      if (symbol.flags & (ts.SymbolFlags.Type | ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Enum)) types++;
      continue;
    }
    const type = checker.getTypeOfSymbolAtLocation(symbol, source);
    const signatures = signaturesOf(name, type);
    if (signatures.length === 0) {
      values++;
      continue;
    }
    const functionOverlay = overlay.functions?.[name];
    if (functionOverlay?.exempt !== undefined) {
      exempt.push({ name, reason: "overlay", detail: functionOverlay.exempt });
      continue;
    }
    if (signatures.length > 1) {
      exempt.push({ name, reason: "overload", detail: `${signatures.length} signatures` });
      continue;
    }
    const signature = signatures[0]!;
    const result = procedureOf(name, symbol, signature);
    if ("reason" in result) {
      exempt.push(result);
      continue;
    }
    // A procedure with a handle reads or writes the handle scope of its caller
    const properties = (result.input["properties"] ?? {}) as Record<string, ExportsJsonSchema>;
    const takes = Object.values(properties).some((schema) => handleKindsOf(schema) !== undefined);
    const effects = withHandleEffects(functionOverlay?.effects ?? overlay.effects, takes, handleKindsOf(result.output) !== undefined);
    const fsRoot = functionOverlay?.fsRoot ?? overlay.fsRoot;
    if (fsRoot !== undefined) checkRootInputs(name, fsRoot, result);
    procedures.push({ ...result, ...(effects ? { effects } : {}), ...(fsRoot !== undefined ? { fsRoot } : {}) });
  }

  checkOverlayNames("functions", Object.keys(overlay.functions ?? {}), exports.map((exported) => exported.name));
  checkOverlayNames("constructors", Object.keys(overlay.constructors ?? {}), [...askedTypes]);

  // Equal definitions merge into one, and the references of the procedures follow
  const merged = mergeEqualDefinitions(new Map(reachedDefinitions(defs, procedures)));
  const resolve = (name: string): string => merged.merged.get(name) ?? name;
  return {
    format: EXPORTS_MANIFEST_FORMAT,
    package: options.package,
    ...(options.version !== undefined ? { version: options.version } : {}),
    entry: options.entry ?? ".",
    namespace: [...options.namespace],
    $defs: Object.fromEntries([...merged.defs].sort(([a], [b]) => compare(a, b))),
    procedures: merged.merged.size === 0 ? procedures : (rewritten(procedures, resolve) as ExportProcedure[]),
    exempt,
    others: { classes, values, types },
  };

  /**
   * The call signatures of an export. When the overlay names one signature of a function, that
   * signature is the only one. It throws when the function does not have the signature.
   */
  function signaturesOf(name: string, type: TS.Type): readonly TS.Signature[] {
    const all = type.getCallSignatures();
    const index = overlay.functions?.[name]?.signature;
    if (index === undefined) return all;
    const chosen = all[index];
    if (chosen === undefined || all.length < 2) {
      throw new Error(`The overlay of ${name} names the signature ${index}, but the function has ${all.length} signature${all.length === 1 ? "" : "s"}`);
    }
    return [chosen];
  }

  function procedureOf(name: string, symbol: TS.Symbol, signature: TS.Signature): ExportProcedure | ExportExemption {
    const errors = new Set(overlay.functions?.[name]?.errors ?? []);
    const omitted: string[] = [];
    const generics = (signature.getTypeParameters() ?? []).map((parameter) => parameter.symbol.name);
    const params: string[] = [];
    const secondCall: string[] = [];
    const properties: Record<string, ExportsJsonSchema> = {};
    const required: string[] = [];
    let rest: string | undefined;
    const problem = addParameters(signature, params, false);
    if (problem !== undefined) return problem;

    let returnType = signature.getReturnType();
    let isAsync = false;
    const awaited = promisedType(returnType);
    if (awaited) {
      returnType = awaited;
      isAsync = true;
    }
    // A function that gives a function: the procedure takes the inputs of the two calls, and it gives
    // the result of the second call
    const given = givenSignature(returnType);
    if (given !== undefined) {
      const secondProblem = addParameters(given, secondCall, true);
      if (secondProblem !== undefined) return secondProblem;
      returnType = given.getReturnType();
      const secondAwaited = promisedType(returnType);
      if (secondAwaited) {
        returnType = secondAwaited;
        isAsync = true;
      }
    }
    if (errors.size > 0) throw new Error(`The overlay of ${name} names the errors ${[...errors].join(", ")}, but the function has no parameters with these names`);
    let output: ExportsJsonSchema;
    // A record handle is a handle in the scope of the caller
    const record = recordHandleSchemaOf(returnType, true);
    if (record !== undefined) output = record;
    else {
      try {
        // A lazy sequence at the top is the list of its items. The loader reads them, up to the limit
        const iterated = iteratedType(returnType);
        if (iterated !== undefined) {
          output = { type: "array", items: schemaOf(iterated.items, true), maxItems: MAX_ITERATED_ITEMS, [CODEC_KEYWORD]: "iterated" };
          isAsync ||= iterated.isAsync;
        } else output = returnType.flags & (ts.TypeFlags.Void | ts.TypeFlags.Undefined) ? { type: "null" } : schemaOf(returnType, true);
      } catch (error) {
        if (!(error instanceof NotJson)) throw error;
        // An instance of a class is a handle in the scope of the caller
        const handle = handleSchemaOf(returnType, true);
        if (handle === undefined) return { name, reason: "output-not-json", detail: secondDetail(given, error.detail()) };
        output = handle;
      }
    }
    // A named type serves inputs and outputs, so a function in it can reach an output as a sub-program
    const programAt = programPath(output);
    if (programAt !== undefined) return { name, reason: "output-not-json", detail: secondDetail(given, programAt ? `${programAt}: a function` : "a function") };
    // In the same way, an Iterable in a named type can reach an output
    const iterableAt = iterablePath(output);
    if (iterableAt !== undefined) return { name, reason: "output-not-json", detail: secondDetail(given, iterableAt ? `${iterableAt}: Iterable` : "Iterable") };

    // The doc comment of a function with two or more signatures joins the comments of all of them
    const chosen = overlay.functions?.[name]?.signature !== undefined ? text(signature.getDocumentationComment(checker)) : "";
    const own = firstParagraph(chosen !== "" ? chosen : text(symbol.getDocumentationComment(checker)));
    const second =
      given === undefined
        ? ""
        : secondCall.length
          ? `The procedure calls the function that it gives with the inputs ${secondCall.join(", ")}, and gives the result.`
          : "The procedure calls the function that it gives one time, and gives the result.";
    const description = [own, second].filter((part) => part !== "").join(" ");
    return {
      name,
      path: [...options.namespace, name],
      ...(description ? { description } : {}),
      params,
      ...(rest !== undefined ? { rest } : {}),
      ...(given !== undefined ? { secondCall } : {}),
      input: { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false },
      output,
      ...(isAsync ? { async: true as const } : {}),
      ...(generics.length ? { generics } : {}),
      ...(omitted.length ? { omitted } : {}),
    };

    /**
     * This function adds the inputs of the parameters of a signature, and `into` gets their names in
     * order. For the function that the function gives (`second`), a rest parameter and a name that
     * the input already has are problems. The result is the exemption of a problem, or undefined.
     */
    function addParameters(of: TS.Signature, into: string[], second: boolean): ExportExemption | undefined {
      for (const [index, parameter] of of.getParameters().entries()) {
        const exemption = addParameter(parameter, index, into, second);
        if (exemption !== undefined) {
          return second ? { name, reason: "output-not-json", detail: `the function that it gives: ${exemption.detail}` } : exemption;
        }
      }
      return undefined;
    }

    function addParameter(parameter: TS.Symbol, index: number, into: string[], second: boolean): ExportExemption | undefined {
      const parameterDeclaration = parameter.valueDeclaration;
      if (!parameterDeclaration || !ts.isParameter(parameterDeclaration)) {
        return { name, reason: "input-not-json", detail: `the parameter ${parameter.name} has no declaration` };
      }
      const parameterName = ts.isIdentifier(parameterDeclaration.name) ? parameterDeclaration.name.text : `arg${index}`;
      if (second && parameterDeclaration.dotDotDotToken) {
        return { name, reason: "output-not-json", detail: `the rest parameter ${parameterName}` };
      }
      if (second && Object.hasOwn(properties, parameterName)) {
        return { name, reason: "output-not-json", detail: `the parameter ${parameterName}, which has the name of a parameter of the function` };
      }
      const parameterType = checker.getTypeOfSymbolAtLocation(parameter, parameterDeclaration);
      const optional = checker.isOptionalParameter(parameterDeclaration) || parameterDeclaration.dotDotDotToken !== undefined;
      let schema: ExportsJsonSchema;
      let narrowed = false;
      try {
        // The overlay names a parameter that takes an error: its type tells only `unknown`
        if (errors.delete(parameterName)) {
          if (!(parameterType.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.Any))) {
            throw new Error(`The overlay of ${name} names the error ${parameterName}, but its type is ${checker.typeToString(parameterType)}, not unknown`);
          }
          properties[parameterName] = { ...errorSchema(), ...(parameterText(parameter) ? { description: parameterText(parameter) } : {}) };
          into.push(parameterName);
          if (!optional) required.push(parameterName);
          return undefined;
        }
        // A record handle, also a member of a union, takes its record from the scope of the caller.
        // In an input, the JSON form of the record has a sub-program for each function
        const record = recordInputSchema(parameterType);
        // An iterable takes a list, or a handle of an iterable class of the package
        schema = record ?? iterableInputSchema(parameterType, schemaOf(parameterType, false));
        // The note of the members that the procedure does not take stays after the text of the parameter
        narrowed = record?.["description"] !== undefined;
      } catch (error) {
        if (!(error instanceof NotJson)) throw error;
        // An instance of a class has a state: it is a handle in the scope of the caller
        const handle = error.isFunction ? undefined : handleSchemaOf(parameterType, false);
        // Another value that is not JSON can come from a pure function of the package: a constructed input.
        // A class gets one only when overlay.constructors names its factory
        const constructed = error.isFunction || (handle !== undefined && !constructorNamed(parameterType)) ? undefined : constructedSchema(parameterType);
        // Else an interface takes a handle of each class of the package that it accepts
        const accepted = error.isFunction || handle !== undefined || constructed !== undefined ? undefined : interfaceHandleSchema(parameterType);
        const handleOrAccepted = handle ?? accepted;
        // Else a union takes its members that are JSON, for example the number of `number | Date`
        const made = (constructed !== undefined && !("problem" in constructed)) || (constructed === undefined && handleOrAccepted !== undefined);
        const members = made ? undefined : jsonMembersSchema(parameterType);
        // Else an options object takes its other properties: the call never gives the optional property that is not JSON
        const partial = made || members !== undefined ? undefined : withoutOptional(parameterType);
        if (constructed !== undefined && !("problem" in constructed)) schema = constructed;
        else if (constructed === undefined && handleOrAccepted !== undefined) schema = handleOrAccepted;
        else if (members !== undefined) {
          schema = members.schema;
          // The options of a member that is an options object: the call never gives them
          for (const property of members.omitted) omitted.push(`${parameterName}.${property}`);
          narrowed = true;
        } else if (partial !== undefined) {
          const names = partial.omitted.map((property) => `${parameterName}.${property}`);
          omitted.push(...names);
          schema = { ...partial.schema, description: `The procedure does not take ${names.join(", ")}: ${names.length === 1 ? "it is" : "they are"} not JSON.` };
          narrowed = true;
        } else if (optional && !second && parameterDeclaration.dotDotDotToken === undefined && constructed === undefined) {
          // Else the call leaves an optional parameter out. Its place in `params` stays, for the parameters after it
          omitted.push(parameterName);
          into.push(parameterName);
          return undefined;
        } else {
          const problem = constructed !== undefined ? `. ${constructed.problem}` : "";
          return {
            name,
            reason: error.isFunction ? "function-parameter" : "input-not-json",
            detail: `${error.detail(parameterName)}${problem}`,
          };
        }
      }
      properties[parameterName] = described(schema, parameterText(parameter), narrowed);
      if (parameterDeclaration.dotDotDotToken) rest = parameterName;
      else into.push(parameterName);
      if (!optional) required.push(parameterName);
      return undefined;
    }
  }

  /**
   * The one signature of a function that a function gives, or undefined for another type. The given
   * function has one signature with no type parameter, and no construct signature and no property.
   */
  function givenSignature(type: TS.Type): TS.Signature | undefined {
    if (!(type.flags & ts.TypeFlags.Object)) return undefined;
    const signatures = type.getCallSignatures();
    if (signatures.length !== 1 || type.getConstructSignatures().length > 0 || checker.getPropertiesOfType(type).length > 0) return undefined;
    return signatures[0]!.getTypeParameters()?.length ? undefined : signatures[0];
  }

  /** The detail of an output exemption: for a given function, the detail of its result. */
  function secondDetail(given: TS.Signature | undefined, detail: string): string {
    return given === undefined ? detail : `the result of the function that it gives: ${detail}`;
  }

  /**
   * The type of the items of a lazy sequence, or undefined for another type. A generator with a value
   * at its end fails closed, because a list of the items loses that value.
   */
  function iteratedType(type: TS.Type): { readonly items: TS.Type; readonly isAsync: boolean } | undefined {
    const symbol = type.getSymbol();
    const kind = symbol === undefined || !isGlobal(symbol) ? undefined : ITERATED_TYPES.get(symbol.name);
    if (kind === undefined || !((type as TS.ObjectType).objectFlags & ts.ObjectFlags.Reference)) return undefined;
    const [items, end] = checker.getTypeArguments(type as TS.TypeReference);
    if (items === undefined) return undefined;
    const nothing = ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Void | ts.TypeFlags.Undefined;
    if (kind.gives && end !== undefined && !(end.flags & nothing)) throw new NotJson(`${symbol!.name} with the value ${checker.typeToString(end)} at its end`, false);
    return { items, isAsync: kind.isAsync };
  }

  function promisedType(type: TS.Type): TS.Type | undefined {
    const symbol = type.getSymbol();
    if (symbol?.name !== "Promise" && symbol?.name !== "PromiseLike") return undefined;
    const [awaited] = checker.getTypeArguments(type as TS.TypeReference);
    return awaited;
  }

  /**
   * This function gives the type of the value of a `Result`. A `Result` is the union of an `Ok` and
   * an `Err`, each with its `tag`. The function gives undefined for another type.
   */
  function resultValue(type: TS.Type): TS.Type | undefined {
    if (!type.isUnion() || type.types.length !== 2) return undefined;
    const tagged = (tag: string, field: string): TS.Type | undefined => {
      for (const member of type.types) {
        const properties = checker.getPropertiesOfType(member);
        const [tagOf, valueOf] = ["tag", field].map((name) => properties.find((property) => property.name === name));
        if (properties.length !== 2 || tagOf === undefined || valueOf === undefined) continue;
        const literal = checker.getTypeOfSymbolAtLocation(tagOf, source!);
        if (literal.isStringLiteral() && literal.value === tag) return checker.getTypeOfSymbolAtLocation(valueOf, source!);
      }
      return undefined;
    };
    return tagged("err", "error") === undefined ? undefined : tagged("ok", "value");
  }

  /**
   * This function gives the schema with its own doc text. A text that the generator wrote, for example
   * how to give a function as data, stays after the own text.
   */
  function described(schema: ExportsJsonSchema, own: string, narrowed = false): ExportsJsonSchema {
    if (own === "") return schema;
    const generated = narrowed || PROGRAM_KEYWORD in schema || CONSTRUCT_KEYWORD in schema || HANDLE_KEYWORD in schema;
    const description = generated && schema["description"] !== undefined ? `${own} ${String(schema["description"])}` : own;
    return { ...schema, description };
  }

  /** The public functions with one signature: the functions that can make a value or that tell the handles of the package. */
  function candidatesOf(all: readonly TS.Symbol[]): Candidate[] {
    return all.flatMap((exported): Candidate[] => {
      const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      if (!symbol.declarations?.length || !(symbol.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable))) return [];
      const [signature, ...more] = signaturesOf(exported.name, checker.getTypeOfSymbolAtLocation(symbol, source!));
      if (signature === undefined || more.length > 0) return [];
      return [{ name: exported.name, signature, exempt: overlay.functions?.[exported.name]?.exempt !== undefined }];
    });
  }

  /**
   * The factories of the package, by the type that they give. A factory is a public function with
   * one signature and no type parameter. Its effects are pure, and it gives an object at once.
   * A function that gives a `Result` of the object is a factory only when no function gives the
   * object itself. `constructedSchema()` uses a function with an exemption of the overlay only when
   * `overlay.constructors` names it, because a caller must not reach it.
   */
  function factoriesOf(all: readonly Candidate[]): Map<TS.Type, Factory[]> {
    const found = new Map<TS.Type, Factory[]>();
    const checked = new Map<TS.Type, Factory[]>();
    for (const { name, signature, exempt: kept } of all) {
      if (signature.getTypeParameters()?.length) continue;
      if (!isPure(overlay.functions?.[name]?.effects ?? overlay.effects)) continue;
      const given = signature.getReturnType();
      const value = resultValue(given);
      const made = value ?? given;
      if (!(made.flags & ts.TypeFlags.Object) || promisedType(made) !== undefined) continue;
      const into = value === undefined ? found : checked;
      into.set(made, [...(into.get(made) ?? []), { name, signature, exempt: kept, ...(value === undefined ? {} : { result: true as const }) }]);
    }
    for (const [made, results] of checked) if (!found.has(made)) found.set(made, results);
    return found;
  }

  /**
   * The schema of a constructed input: the JSON input of the one factory that gives the type of the
   * parameter. The result is undefined when no factory gives the type. It is a problem when more
   * than one factory gives it and the overlay does not name one.
   */
  function constructedSchema(type: TS.Type): ExportsJsonSchema | { readonly problem: string } | undefined {
    // An optional parameter has the type `T | undefined`
    const defined = type.isUnion() ? type.types.filter((member) => !(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void))) : [type];
    if (defined.length !== 1) return undefined;
    const made = defined[0]!;
    const named = constructorOf(made);
    const typeName = checker.typeToString(made);
    const makers = (factories.get(made) ?? []).filter((factory) => (!factory.exempt || factory.name === named) && factoryInput(factory) !== undefined);
    if (makers.length === 0) return undefined;
    const factory = named === undefined ? (makers.length === 1 ? makers[0] : undefined) : makers.find((candidate) => candidate.name === named);
    if (factory === undefined) {
      return {
        problem:
          named === undefined
            ? `The functions ${makers.map((candidate) => candidate.name).join(", ")} give ${typeName}: overlay.constructors names one`
            : `overlay.constructors names ${named} for ${typeName}, but ${named} is not a pure function that gives it from JSON`,
      };
    }
    const { schema, construct } = factoryInput(factory)!;
    const call = `${factory.name}(${construct.params.join(", ")})`;
    return { ...schema, description: `The input of ${factory.name}: the procedure makes the ${typeName} with ${call} before the call.`, [CONSTRUCT_KEYWORD]: construct };
  }

  /** The name of the factory of a type in `overlay.constructors`, or undefined. The function records that the generator looked for the type. */
  function constructorOf(type: TS.Type): string | undefined {
    const typeName = checker.typeToString(type);
    askedTypes.add(typeName);
    return overlay.constructors?.[typeName];
  }

  /** True when `overlay.constructors` names a factory for the type, without `undefined` and `null`. */
  function constructorNamed(type: TS.Type): boolean {
    const members = type.isUnion() ? type.types : [type];
    const defined = members.filter((member) => !(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void | ts.TypeFlags.Null)));
    return defined.length === 1 && constructorOf(defined[0]!) !== undefined;
  }

  /**
   * The schema of a handle: the type is one instance of a class that is not a global
   * type. The result is undefined for another type. An optional parameter has `T | undefined`.
   * A member `null`, or `undefined` in an output, gives `anyOf` with `{ "type": "null" }`.
   */
  function handleSchemaOf(type: TS.Type, output: boolean): ExportsJsonSchema | undefined {
    const made = classInstance(type);
    return made === undefined ? undefined : nullable(type, handleSchema(made.kind), output);
  }

  /**
   * The schema of the handle of an input of an interface. The interface accepts each
   * class of `handleClasses` that is assignable to it, for example `DatabaseSync` for a
   * `SqlConnection`. The result is undefined when it accepts no class.
   */
  function interfaceHandleSchema(type: TS.Type): ExportsJsonSchema | undefined {
    const made = definedMember(type);
    if (made === undefined || !(made.flags & ts.TypeFlags.Object) || checker.getPropertiesOfType(made).length === 0) return undefined;
    if (made.getConstructSignatures().length > 0 || made.getCallSignatures().length > 0) return undefined;
    const accepted = [...handleClasses].filter(([instance]) => checker.isTypeAssignableTo(instance, made)).map(([, kind]) => kind);
    const kinds = [...new Set(accepted)].sort(compare);
    return kinds.length === 0 ? undefined : nullable(type, handleSchema(kinds), false);
  }

  /**
   * This function gives the members of a union in a canonical sequence. TypeScript keeps the members
   * in the sequence of its type ids. An id comes from the sequence in which the checker made the
   * types. Thus a change in a different part of the generator can change the sequence. The sequence
   * is important. The decoder of the codecs takes the first member that accepts a value. The names
   * of the definitions come in the sequence of the walk.
   *
   * The primitive types come first, in the sequence of `PRIMITIVES`. The number literals and the
   * bigint literals follow by value. Then come the string literals by code unit. The other types
   * come last, by the code units of their text. Members with the same key keep their sequence.
   */
  function canonicalMembers(members: readonly TS.Type[]): TS.Type[] {
    const keyed = members.map((member, index) => ({ member, index, ...memberKey(member) }));
    keyed.sort((a, b) => a.rank - b.rank || compareKeys(a.key, b.key) || a.index - b.index);
    return keyed.map(({ member }) => member);
  }

  /** The rank and the key of a member of a union, for `canonicalMembers`. */
  function memberKey(member: TS.Type): { rank: number; key: number | bigint | string } {
    const primitive = PRIMITIVES.findIndex((flag) => member.flags & flag);
    if (primitive >= 0) return { rank: 0, key: primitive };
    if (member.isNumberLiteral()) return { rank: 1, key: member.value };
    if (member.flags & ts.TypeFlags.BigIntLiteral) {
      const { negative, base10Value } = (member as TS.BigIntLiteralType).value;
      return { rank: 2, key: BigInt(`${negative ? "-" : ""}${base10Value}`) };
    }
    if (member.isStringLiteral()) return { rank: 3, key: member.value };
    return { rank: 4, key: checker.typeToString(member, undefined, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseFullyQualifiedType) };
  }

  /** The schema, or `anyOf` with `{ "type": "null" }` for a member `null`, or `undefined` in an output. */
  function nullable(type: TS.Type, schema: ExportsJsonSchema, output: boolean): ExportsJsonSchema {
    const members = type.isUnion() ? type.types : [type];
    const hasNull = members.some((member) => member.flags & ts.TypeFlags.Null);
    const hasUndefined = members.some((member) => member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void));
    return hasNull || (output && hasUndefined) ? { anyOf: [schema, { type: "null" }] } : schema;
  }

  /**
   * The one member of a type without `undefined`, `void` and `null`, or undefined for more than one.
   * A type parameter gives its constraint.
   */
  function definedMember(type: TS.Type): TS.Type | undefined {
    const members = type.isUnion() ? type.types : [type];
    const defined = members.filter((member) => !(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void | ts.TypeFlags.Null)));
    if (defined.length !== 1) return undefined;
    const made = defined[0]!;
    if (!made.isTypeParameter()) return made;
    const constraint = checker.getBaseConstraintOfType(made);
    return constraint === undefined || constraint === made ? undefined : definedMember(constraint);
  }

  /** The instance type and the kind of a class that is not a global type, or undefined for another type. */
  function classInstance(type: TS.Type): { readonly instance: TS.Type; readonly kind: string } | undefined {
    const made = definedMember(type);
    const symbol = made?.getSymbol();
    if (made === undefined || !symbol || !(symbol.flags & ts.SymbolFlags.Class) || isGlobal(symbol)) return undefined;
    // The type of the class itself (typeof C) has a construct signature: it is a function, not an instance
    if (made.getConstructSignatures().length > 0 || made.getCallSignatures().length > 0) return undefined;
    return { instance: made, kind: handleKind(symbol) };
  }

  /**
   * The classes that the functions of the package take or give at the top of a parameter or of the
   * output, with their kinds. Only a function with one signature and no exemption of the overlay counts.
   */
  function handleClassesOf(all: readonly Candidate[]): Map<TS.Type, string> {
    const found = new Map<TS.Type, string>();
    for (const { signature } of all.filter((candidate) => !candidate.exempt)) {
      const returned = signature.getReturnType();
      const parameters = signature.getParameters().flatMap((parameter) =>
        parameter.valueDeclaration ? [checker.getTypeOfSymbolAtLocation(parameter, parameter.valueDeclaration)] : [],
      );
      for (const type of [promisedType(returned) ?? returned, ...parameters]) {
        const made = classInstance(type);
        if (made !== undefined) found.set(made.instance, made.kind);
      }
    }
    return found;
  }

  /**
   * The record handles of the package, with their kinds. A record is an
   * interface or a type alias of an object. It is a handle when these conditions are true:
   *
   * - A function of the package gives the record at the top of its output.
   * - A function of the package takes the record at the top of a parameter, or as a member of a union.
   * - The record is not JSON in an output, for example because it holds a function.
   * - No pure factory of the package gives the record. Such a record gets a constructed input.
   *
   * A record that no function takes stays an exemption, because its handle serves no call. Each
   * instance of a generic record has the symbol of the record, so the record has one kind.
   */
  function recordHandlesOf(all: readonly Candidate[]): Map<TS.Symbol, string> {
    const given = new Map<TS.Symbol, TS.Type>();
    const taken = new Set<TS.Symbol>();
    for (const { signature } of all.filter((candidate) => !candidate.exempt)) {
      const returned = signature.getReturnType();
      const made = definedMember(promisedType(returned) ?? returned);
      const record = made === undefined ? undefined : recordSymbolOf(made);
      if (made !== undefined && record !== undefined && !given.has(record)) given.set(record, made);
      for (const parameter of signature.getParameters()) {
        if (!parameter.valueDeclaration) continue;
        const type = checker.getTypeOfSymbolAtLocation(parameter, parameter.valueDeclaration);
        for (const member of type.isUnion() ? type.types : [type]) {
          const defined = definedMember(member);
          const takenRecord = defined === undefined ? undefined : recordSymbolOf(defined);
          if (takenRecord !== undefined) taken.add(takenRecord);
        }
      }
    }
    // A record that a pure factory gives keeps its constructed input
    const constructed = new Set([...factories.keys()].flatMap((type) => recordSymbolOf(type) ?? []));
    const found = new Map<TS.Symbol, string>();
    for (const [symbol, made] of given) {
      if (taken.has(symbol) && !constructed.has(symbol) && !isJsonOutput(made)) found.set(symbol, handleKind(symbol));
    }
    return found;
  }

  /**
   * The symbol of a record: an interface or a type alias of an object. The object is not an array,
   * a function, a class or a global type. The result is undefined for another type.
   */
  function recordSymbolOf(type: TS.Type): TS.Symbol | undefined {
    if (!(type.flags & ts.TypeFlags.Object) || type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) return undefined;
    if (checker.isArrayType(type) || checker.isTupleType(type)) return undefined;
    const symbol = type.aliasSymbol ?? type.getSymbol();
    if (symbol === undefined || isGlobal(symbol) || symbol.flags & ts.SymbolFlags.Class) return undefined;
    return symbol.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias) ? symbol : undefined;
  }

  /**
   * True when the output schema of a type is JSON. The walk of the type throws no `NotJson`, and it
   * reaches no sub-program and no `Iterable`. The walk adds no definition to the manifest.
   */
  function isJsonOutput(type: TS.Type): boolean {
    const undo = checkpoint();
    try {
      const schema = schemaOf(type, true);
      return programPath(schema) === undefined && iterablePath(schema) === undefined;
    } catch (error) {
      if (!(error instanceof NotJson)) throw error;
      return false;
    } finally {
      undo();
    }
  }

  /**
   * This function gives a function that takes out each definition made after this time. A walk that
   * fails must leave no definition, because a finished definition can refer to one that is not there.
   * A map keeps the sequence of its keys, so the newer definitions are the last ones.
   */
  function checkpoint(): () => void {
    const [definitions, names] = [defs.size, defNames.size];
    return () => {
      for (const key of [...defs.keys()].slice(definitions)) defs.delete(key);
      for (const type of [...defNames.keys()].slice(names)) defNames.delete(type);
    };
  }

  /** The kind of a record handle, or undefined for another type. A type parameter gives its constraint. */
  function recordKindOf(type: TS.Type): string | undefined {
    const made = definedMember(type);
    const symbol = made === undefined ? undefined : recordSymbolOf(made);
    return symbol === undefined ? undefined : recordHandles.get(symbol);
  }

  /**
   * The schema of a record handle, or undefined for another type. A member
   * `null`, or `undefined` in an output, gives `anyOf` with `{ "type": "null" }`.
   */
  function recordHandleSchemaOf(type: TS.Type, output: boolean): ExportsJsonSchema | undefined {
    const kind = recordKindOf(type);
    return kind === undefined ? undefined : nullable(type, handleSchema(kind), output);
  }

  /**
   * The schema of a parameter whose type is a record handle, or a union with a record handle.
   * The other members that are JSON stay values, for example the list of
   * `Tree | readonly number[]`: then the schema is `anyOf` with the handle first. The loader takes
   * the record from the scope only for a value with the form of a handle. A member that is not JSON
   * drops out, as in `jsonMembersSchema()`. The result is undefined for a type with no record handle.
   */
  function recordInputSchema(type: TS.Type): ExportsJsonSchema | undefined {
    const kinds = new Set<string>();
    const records = new Map<TS.Symbol, TS.Type>();
    const values: TS.Type[] = [];
    const dropped: string[] = [];
    let hasNull = false;
    for (const member of type.isUnion() ? type.types : [type]) {
      const kind = recordKindOf(member);
      if (kind !== undefined) {
        kinds.add(kind);
        const made = definedMember(member);
        const record = made === undefined ? undefined : recordSymbolOf(made);
        if (made !== undefined && record !== undefined && !records.has(record)) records.set(record, made);
      } else if (member.flags & ts.TypeFlags.Null) hasNull = true;
      else if (!(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void))) {
        try {
          schemaOf(member, false);
          values.push(member);
        } catch (error) {
          if (!(error instanceof NotJson)) throw error;
          const symbol = member.aliasSymbol ?? member.getSymbol();
          dropped.push(symbol && !symbol.name.startsWith("__") ? symbol.name : checker.typeToString(member));
        }
      }
    }
    if (kinds.size === 0) return undefined;
    const handle = handleSchema([...kinds].sort(compare));
    const others = values.length === 0 ? [] : anyOfMembers(membersSchema(values, false));
    const inline = inlineRecordSchema(records, others);
    const schema = others.length === 0 && inline === undefined && !hasNull ? handle : { anyOf: [handle, ...(inline === undefined ? [] : [inline]), ...others, ...(hasNull ? [{ type: "null" }] : [])] };
    if (dropped.length === 0) return schema;
    const note = `The procedure does not take the members of the type that are not JSON: ${[...new Set(dropped)].sort(compare).join(", ")}.`;
    return { ...schema, description: typeof schema["description"] === "string" ? `${schema["description"]} ${note}` : note };
  }

  /**
   * The schema of a parameter with an `Iterable` type. A list is an iterable, and so is an object of
   * an iterable class. Thus the schema is `anyOf` with the handle of each iterable class of the
   * package first, then the list. The loader takes the object from the scope only for a value with
   * the form of a handle. The result is the list schema for another type, or for a package with no
   * iterable class.
   */
  function iterableInputSchema(type: TS.Type, list: ExportsJsonSchema): ExportsJsonSchema {
    const made = definedMember(type);
    const symbol = made?.getSymbol();
    if (made === undefined || symbol?.name !== "Iterable" || !isGlobal(symbol)) return list;
    const kinds = iterableKinds(made);
    if (kinds.length === 0) return list;
    return { anyOf: [handleSchema(kinds), ...anyOfMembers(list)] };
  }

  /**
   * The kinds of the classes of the package that an `Iterable` type takes. A class is iterable when
   * it has the method `[Symbol.iterator]`. When the type of the items holds a type parameter, the
   * type takes each iterable class. Else the instance type must be assignable to the iterable type.
   */
  function iterableKinds(iterable: TS.Type): string[] {
    const [items] = (iterable as TS.ObjectType).objectFlags & ts.ObjectFlags.Reference ? checker.getTypeArguments(iterable as TS.TypeReference) : [];
    const method = checker.getPropertiesOfType(iterable).find((property) => property.escapedName.toString().startsWith("__@iterator"));
    if (method === undefined) return [];
    const generic = items === undefined || hasTypeParameter(items, new Set());
    const kinds = new Set<string>();
    for (const [instance, kind] of handleClasses) {
      const iterates = checker.getPropertiesOfType(instance).some((property) => property.escapedName === method.escapedName);
      if (iterates && (generic || checker.isTypeAssignableTo(instance, iterable))) kinds.add(kind);
    }
    return [...kinds].sort(compare);
  }

  /** True when a type holds a type parameter: itself, a member, or a type argument. */
  function hasTypeParameter(type: TS.Type, seen: Set<TS.Type>): boolean {
    if (seen.has(type)) return false;
    seen.add(type);
    if (type.flags & ts.TypeFlags.TypeParameter) return true;
    if (type.isUnionOrIntersection()) return type.types.some((member) => hasTypeParameter(member, seen));
    if (!(type.flags & ts.TypeFlags.Object) || !((type as TS.ObjectType).objectFlags & ts.ObjectFlags.Reference)) return false;
    return checker.getTypeArguments(type as TS.TypeReference).some((argument) => hasTypeParameter(argument, seen));
  }

  /**
   * The inline form of a record handle: the JSON object of the record, with a sub-program for each
   * function field. It is the second form of an input, next to the handle. The result is undefined
   * when the form is not one clear member:
   *
   * - The input names more than one record: the loader cannot tell their inline forms apart.
   * - Another member of the input reaches a sub-program: the loader cannot know which one to open.
   * - The record is not JSON in an input, for example it holds a class instance.
   * - The inline form has no sub-program and no `Iterable`: then the record is not a handle for
   *   a reason that an input can give.
   */
  function inlineRecordSchema(records: ReadonlyMap<TS.Symbol, TS.Type>, others: readonly ExportsJsonSchema[]): ExportsJsonSchema | undefined {
    if (records.size !== 1 || others.some((other) => programPath(other) !== undefined)) return undefined;
    const [record] = [...records.values()];
    const undo = checkpoint();
    try {
      const schema = schemaOf(record!, false);
      if (programPath(schema) !== undefined || iterablePath(schema) !== undefined) return schema;
    } catch (error) {
      if (!(error instanceof NotJson)) throw error;
    }
    // The walk of a record that gives no inline form adds no definition to the manifest
    undo();
    return undefined;
  }

  /** The members of a schema with only `anyOf`, or the schema itself. */
  function anyOfMembers(schema: ExportsJsonSchema): ExportsJsonSchema[] {
    const members = schema["anyOf"];
    return Array.isArray(members) && Object.keys(schema).length === 1 ? (members as ExportsJsonSchema[]) : [schema];
  }

  /**
   * The kind of the handle of a class: its module and its name, for example `node:sqlite#DatabaseSync`.
   * The module is the name of an ambient module, the package of a file in `node_modules`, or the
   * nearest package above the file. A linked package of a workspace has no `node_modules` in its path.
   * So two packages that use the same class agree on its kind.
   */
  function handleKind(symbol: TS.Symbol): string {
    const declaration = symbol.declarations?.[0];
    for (let node: TS.Node | undefined = declaration; node !== undefined; node = node.parent) {
      if (ts.isModuleDeclaration(node) && ts.isStringLiteral(node.name)) return `${node.name.text}#${symbol.name}`;
    }
    const file = declaration?.getSourceFile().fileName.split("\\").join("/") ?? "";
    const at = file.lastIndexOf("/node_modules/");
    if (at < 0) {
      const owner = packageAbove(file);
      const isOwn = owner === undefined || owner.file === packageAbove(resolved)?.file;
      return `${isOwn ? options.package : owner.name}#${symbol.name}`;
    }
    const [first = "", second = ""] = file.slice(at + "/node_modules/".length).split("/");
    return `${first.startsWith("@") ? `${first}/${second}` : first}#${symbol.name}`;
  }

  /**
   * The JSON input of a factory: its parameters up to the first optional parameter that is not JSON.
   * The result is undefined when a parameter that is not optional is not JSON.
   */
  function factoryInput(factory: Factory): FactoryInput | undefined {
    if (factoryInputs.has(factory)) return factoryInputs.get(factory) ?? undefined;
    factoryInputs.set(factory, null);
    const params: string[] = [];
    const properties: Record<string, ExportsJsonSchema> = {};
    const required: string[] = [];
    for (const [index, parameter] of factory.signature.getParameters().entries()) {
      const declaration = parameter.valueDeclaration;
      if (!declaration || !ts.isParameter(declaration)) return undefined;
      // A rest parameter is optional, and a constructed input has no spread
      if (declaration.dotDotDotToken) break;
      const optional = checker.isOptionalParameter(declaration);
      let schema: ExportsJsonSchema;
      try {
        schema = schemaOf(checker.getTypeOfSymbolAtLocation(parameter, declaration), false);
      } catch (error) {
        if (!(error instanceof NotJson)) throw error;
        if (optional) break;
        return undefined;
      }
      const parameterName = ts.isIdentifier(declaration.name) ? declaration.name.text : `arg${index}`;
      properties[parameterName] = described(schema, parameterText(parameter));
      params.push(parameterName);
      if (!optional) required.push(parameterName);
    }
    const input: FactoryInput = {
      schema: { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false },
      construct: { function: factory.name, params, ...(factory.result === undefined ? {} : { result: true as const }) },
    };
    factoryInputs.set(factory, input);
    return input;
  }

  /**
   * The schema of a type. `output` is true for the output and its items: there an `undefined`
   * member gives `null`, as in JSON. A property with an `undefined` member is optional.
   */
  function schemaOf(type: TS.Type, output: boolean): ExportsJsonSchema {
    // A generic type can grow at each level, for example Nest<Nest<T>>: such a type fails closed
    if (walked.length >= MAX_DEPTH) throw new NotJson(deepType(), false);
    walked.push(type);
    try {
      return typeSchema(type, output);
    } finally {
      walked.pop();
    }
  }

  /** The text of a type at the depth limit: the named type that occurs again and again on the way, or only the limit. */
  function deepType(): string {
    const counts = new Map<TS.Symbol, number>();
    for (const type of walked) {
      const symbol = type.aliasSymbol ?? type.getSymbol();
      if (symbol !== undefined && !symbol.name.startsWith("__") && !isGlobal(symbol)) counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
    }
    const [most] = [...counts].sort(([, a], [, b]) => b - a);
    return most !== undefined && most[1] >= GROWS_AFTER ? `the recursive type ${most[0].name}, which grows at each level` : `a type deeper than ${MAX_DEPTH} levels`;
  }

  /**
   * The schema of an item of a list, a tuple, a `Map` or a `Set`. A list keeps the place of an item
   * with no value, and its JSON form is null. An output has a null for it from its union. In a
   * definition and in an input, the null gets the codec `undefined`.
   */
  function itemSchemaOf(type: TS.Type, output: boolean): ExportsJsonSchema {
    const schema = schemaOf(type, output);
    if (output || !hasUndefinedMember(type) || (type as TS.UnionType).types.some((member) => member.flags & ts.TypeFlags.Null)) return schema;
    if (Object.keys(schema).length === 0) return schema;
    return { anyOf: [...anyOfMembers(schema), { type: "null", [CODEC_KEYWORD]: "undefined" }] };
  }

  function typeSchema(type: TS.Type, output: boolean): ExportsJsonSchema {
    const flags = type.flags;
    // A type that does not resolve is the error type of the checker: the check fails closed
    if (flags & ts.TypeFlags.Any && (type as { intrinsicName?: string }).intrinsicName === "error") {
      throw new NotJson("a type that does not resolve", false);
    }
    if (flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return {};
    if (flags & ts.TypeFlags.Never) throw new NotJson("never", false);
    if (flags & ts.TypeFlags.StringLiteral) return { const: (type as TS.StringLiteralType).value };
    if (flags & ts.TypeFlags.NumberLiteral) return { const: (type as TS.NumberLiteralType).value };
    if (flags & ts.TypeFlags.BooleanLiteral) return { const: checker.typeToString(type) === "true" };
    if (flags & (ts.TypeFlags.String | ts.TypeFlags.TemplateLiteral | ts.TypeFlags.StringMapping)) return { type: "string" };
    if (flags & ts.TypeFlags.Number) return numberSchema();
    if (flags & ts.TypeFlags.Boolean) return { type: "boolean" };
    if (flags & ts.TypeFlags.Null) return { type: "null" };
    if (flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)) {
      if (output) return { type: "null" };
      throw new NotJson("undefined", false);
    }
    // A bigint is its decimal string: the codec `bigint`
    if (flags & ts.TypeFlags.BigIntLiteral) {
      const { negative, base10Value } = (type as TS.BigIntLiteralType).value;
      return { const: `${negative && base10Value !== "0" ? "-" : ""}${base10Value}`, [CODEC_KEYWORD]: "bigint" };
    }
    if (flags & ts.TypeFlags.BigInt) return { type: "string", pattern: BIGINT_PATTERN, [CODEC_KEYWORD]: "bigint" };
    if (flags & (ts.TypeFlags.ESSymbol | ts.TypeFlags.UniqueESSymbol)) throw new NotJson("symbol", false);
    if (flags & ts.TypeFlags.TypeParameter) {
      const constraint = checker.getBaseConstraintOfType(type);
      return constraint && constraint !== type && !(constraint.flags & ts.TypeFlags.Unknown) ? schemaOf(constraint, output) : {};
    }
    // A type that a type parameter decides, for example D[K][number] or a conditional type, reads its
    // constraint, as a type parameter does: its value is a value of the constraint. With no
    // constraint, it fails closed
    if (flags & (ts.TypeFlags.IndexedAccess | ts.TypeFlags.Conditional | ts.TypeFlags.Substitution)) {
      const constraint = checker.getBaseConstraintOfType(type);
      if (constraint === undefined || constraint === type) throw new NotJson(checker.typeToString(type), false);
      return constraint.flags & ts.TypeFlags.Unknown ? {} : schemaOf(constraint, output);
    }
    if (type.isUnion()) return unionSchema(type, output);
    if (flags & ts.TypeFlags.NonPrimitive) return { type: "object" };
    // A value of string & X is a string, for example keyof O & string or a branded text. The members
    // other than string only narrow it, and the function reads it as a string
    if (type.isIntersection() && type.types.some((member) => member.flags & (ts.TypeFlags.String | ts.TypeFlags.TemplateLiteral | ts.TypeFlags.StringMapping))) {
      return { type: "string" };
    }
    if (type.isIntersection()) {
      // A {} in an intersection only takes out null and undefined: NonNullable<T> is T & {}
      const members = type.types.filter((member) => !isEmptyObject(member));
      const [member] = members;
      if (member !== undefined && members.length === 1 && members.length < type.types.length) return withoutNull(schemaOf(member, output));
    }
    if (type.isIntersection() || flags & ts.TypeFlags.Object) return objectSchema(type, output);
    throw new NotJson(checker.typeToString(type), false);
  }

  /**
   * The members of a union with no name. TypeScript makes one flat union of `Expr | undefined`, so the
   * name of the union `Expr` is not in the list of its members. For a union that holds itself, the name
   * is the end of the cycle. So such a named union stays one member, from the written form of the union
   * (its `origin`). Each other named union gives its members, as before.
   */
  function unionMembers(type: TS.UnionType): readonly TS.Type[] {
    const origin = (type as { readonly origin?: TS.Type }).origin;
    if (origin === undefined || !origin.isUnion()) return type.types;
    const recursive = origin.types.filter((member): member is TS.UnionType => member.isUnion() && holdsItself(member));
    if (recursive.length === 0) return type.types;
    const inside = new Set(recursive.flatMap((member) => member.types));
    return [...recursive, ...type.types.filter((member) => !inside.has(member))];
  }

  /**
   * True for a named union with no `undefined` member, or a named list, that a value of the type can hold again. The walk
   * reads the properties, the items and the index types. A generic type can grow at each level, so the
   * walk has a limit. Past the limit the answer is false, and `schemaOf()` fails closed at its own limit.
   */
  function holdsItself(type: TS.Type): boolean {
    const known = selfHolding.get(type);
    if (known !== undefined) return known;
    let found = false;
    const canHold = type.isUnion() ? !hasUndefinedMember(type) && type.types.some((member) => member.flags & ts.TypeFlags.Object) : true;
    if (canHold && definitionName(type) !== undefined) {
      const seen = new Set<TS.Type>();
      const open: TS.Type[] = type.isUnion() ? [...type.types] : typesInside(type as TS.ObjectType);
      while (!found && open.length > 0 && seen.size < MAX_WALKED_TYPES) {
        const next = open.pop()!;
        if (seen.has(next)) continue;
        seen.add(next);
        if (next === type) found = true;
        else if (next.isUnionOrIntersection()) {
          const origin = (next as { readonly origin?: TS.Type }).origin;
          if (origin?.isUnion() === true && origin.types.includes(type)) found = true;
          else open.push(...next.types);
        } else if (next.flags & ts.TypeFlags.Object) open.push(...typesInside(next as TS.ObjectType));
      }
    }
    selfHolding.set(type, found);
    return found;
  }

  /** The types of the properties, the type arguments and the index values of an object type. A global type gives only its arguments. */
  function typesInside(type: TS.ObjectType): TS.Type[] {
    const reference = (type.objectFlags & ts.ObjectFlags.Reference) !== 0;
    const inside: TS.Type[] = reference ? [...checker.getTypeArguments(type as TS.TypeReference)] : [];
    const symbol = type.getSymbol();
    if ((symbol !== undefined && isGlobal(symbol)) || checker.isTupleType(type)) return inside;
    for (const property of checker.getPropertiesOfType(type)) inside.push(checker.getTypeOfSymbol(property));
    for (const index of checker.getIndexInfosOfType(type)) inside.push(index.type);
    return inside;
  }

  function unionSchema(type: TS.UnionType, output: boolean): ExportsJsonSchema {
    // A named union goes into $defs as a named object does. This also ends a cycle through it.
    const named = definitionName(type);
    if (named === undefined) return membersSchema(unionMembers(type), output);
    // The definition serves inputs and outputs, so it has no undefined member: an output adds null
    const defined = type.types.filter((member) => !(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)));
    const reference = definition(type, named, () => membersSchema(defined, false));
    return output && defined.length < type.types.length ? { anyOf: [reference, { type: "null" }] } : reference;
  }

  /**
   * The schema of the members of a union parameter that are JSON, when one or more members are not JSON.
   * The procedure takes a part of the inputs of the function, so each input that it takes is correct.
   * Only a parameter gets this schema: a definition serves the outputs too, and there a member that is not
   * JSON can be the value. The function gives undefined for another type, and when only `undefined` stays.
   *
   * A member can be an options object with an optional property that is not JSON. It stays without that
   * property, as a parameter of that type does (`withoutOptional`), and `omitted` has the name. This is for a
   * union that keeps a JSON member: a parameter with only an options object is the work of `withoutOptional`.
   */
  function jsonMembersSchema(of: TS.Type): { readonly schema: ExportsJsonSchema; readonly omitted: readonly string[] } | undefined {
    // A type parameter takes the members of its constraint, for example the names of `K extends keyof any`
    const type = of.isTypeParameter() ? (checker.getBaseConstraintOfType(of) ?? of) : of;
    if (!type.isUnion()) return undefined;
    const kept: TS.Type[] = [];
    const partial: { readonly name: string; readonly schema: ExportsJsonSchema; readonly omitted: readonly string[] }[] = [];
    const dropped: string[] = [];
    for (const member of unionMembers(type)) {
      // `undefined` is not JSON, but membersSchema makes it an optional value
      if (member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)) {
        kept.push(member);
        continue;
      }
      try {
        schemaOf(member, false);
        kept.push(member);
      } catch (error) {
        if (!(error instanceof NotJson)) throw error;
        // The name of the type, for example Uint8Array, not Uint8Array<ArrayBufferLike>
        const symbol = member.aliasSymbol ?? member.getSymbol();
        const name = symbol && !symbol.name.startsWith("__") ? symbol.name : checker.typeToString(member);
        const options = withoutOptional(member);
        if (options === undefined) dropped.push(name);
        else partial.push({ name, ...options });
      }
    }
    if (dropped.length + partial.length === 0 || kept.every((member) => member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void))) return undefined;
    partial.sort((a, b) => compare(a.name, b.name));
    const schemas = [...anyOfMembers(membersSchema(kept, false)), ...partial.map(({ schema }) => schema)];
    const omitted = [...new Set(partial.flatMap((one) => one.omitted))].sort(compare);
    const names = [...new Set(dropped)].sort();
    const notes = [
      ...(names.length === 0 ? [] : [`The procedure does not take the members of the type that are not JSON: ${names.join(", ")}.`]),
      ...partial.map((one) => `The procedure does not take ${one.omitted.map((property) => `${one.name}.${property}`).join(", ")}: ${one.omitted.length === 1 ? "it is" : "they are"} not JSON.`),
    ];
    return { schema: { ...(schemas.length === 1 ? schemas[0]! : { anyOf: schemas }), description: notes.join(" ") }, omitted };
  }

  /**
   * The schema of an options object without its optional properties that are not JSON. Examples are a
   * function that a sub-program cannot give, and a clock. The result has the names of these properties.
   * It is undefined when a necessary property is not JSON, and for a type that is not one plain object.
   * The schema stays inline, because the definition of the type serves other functions too. It
   * refuses other properties, so a caller that gives such a property gets an error.
   */
  function withoutOptional(type: TS.Type): { readonly schema: ExportsJsonSchema; readonly omitted: readonly string[] } | undefined {
    const members = (type.isUnion() ? type.types : [type]).filter((member) => !(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)));
    const [made] = members;
    if (made === undefined || members.length !== 1 || !(made.flags & ts.TypeFlags.Object)) return undefined;
    if (made.getCallSignatures().length > 0 || made.getConstructSignatures().length > 0) return undefined;
    if (checker.isArrayType(made) || checker.isTupleType(made) || checker.getIndexInfosOfType(made).length > 0) return undefined;
    const symbol = made.getSymbol();
    if (symbol !== undefined && (isGlobal(symbol) || symbol.flags & ts.SymbolFlags.Class)) return undefined;
    const left: string[] = [];
    try {
      const schema = plainObjectSchema(made, left);
      return left.length === 0 ? undefined : { schema: { ...schema, additionalProperties: false }, omitted: left };
    } catch (error) {
      if (error instanceof NotJson) return undefined;
      throw error;
    }
  }

  function membersSchema(all: readonly TS.Type[], output: boolean): ExportsJsonSchema {
    let members = all;
    // An optional property or parameter has `T | undefined`: its schema is the schema of T
    const defined = members.filter((member) => !(member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)));
    const hasUndefined = defined.length < members.length;
    members = defined;
    // `boolean` is the union `true | false`
    const booleans = members.filter((member) => member.flags & ts.TypeFlags.BooleanLiteral);
    const others = canonicalMembers(members.filter((member) => !(member.flags & ts.TypeFlags.BooleanLiteral)));
    const schemas: ExportsJsonSchema[] = booleans.length === 2 ? [{ type: "boolean" }] : booleans.map((member) => schemaOf(member, output));
    for (const member of others) schemas.push(schemaOf(member, output));
    if (hasUndefined && output) schemas.push({ type: "null" });
    // A member that is any JSON value makes the union any JSON value
    if (schemas.some((schema) => Object.keys(schema).length === 0)) return {};
    if (schemas.length === 1) return schemas[0]!;
    const isNull = (schema: ExportsJsonSchema): boolean => schema["type"] === "null" && Object.keys(schema).length === 1;
    const isConst = (schema: ExportsJsonSchema): boolean => "const" in schema && Object.keys(schema).length === 1;
    if (schemas.every((schema) => isConst(schema) || isNull(schema))) {
      return { enum: schemas.map((schema) => (isNull(schema) ? null : schema["const"])) };
    }
    return { anyOf: schemas };
  }

  function objectSchema(type: TS.Type, output: boolean): ExportsJsonSchema {
    if (type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) {
      if (!output) return programSchema(type);
      throw new NotJson(checker.typeToString(type), true);
    }
    const symbol = type.getSymbol() ?? type.aliasSymbol;
    const codec = symbol && isGlobal(symbol) ? codecSchema(symbol.name, type, output) : undefined;
    if (codec !== undefined) return codec;
    if (symbol && NOT_JSON_GLOBALS.has(symbol.name) && isGlobal(symbol)) throw new NotJson(symbol.name, false);
    // A mapped type over a type parameter of an array, for example { [K in keyof T]: Iterable<T[K]> },
    // is the list of its constraint
    if ((type as TS.ObjectType).objectFlags & ts.ObjectFlags.Mapped) {
      const apparent = checker.getApparentType(type);
      if (apparent !== type && (checker.isArrayType(apparent) || checker.isTupleType(apparent))) return schemaOf(apparent, output);
    }
    if (checker.isTupleType(type) || checker.isArrayType(type)) {
      // A named list that holds itself is a definition, as a named object is. This ends its cycle
      const own = definitionName(type);
      return own !== undefined && holdsItself(type) ? definition(type, own, () => listSchema(type, false)) : listSchema(type, output);
    }
    // An ArrayLike is a list. A list of an input is an ArrayLike, so the loader decodes nothing. In an
    // output, the JSON form of an array or a typed array is a list. Another array-like object fails the
    // check of the output.
    if (symbol?.name === "ArrayLike" && isGlobal(symbol) && (type as TS.ObjectType).objectFlags & ts.ObjectFlags.Reference) {
      const [element] = checker.getTypeArguments(type as TS.TypeReference);
      return { type: "array", items: element ? itemSchemaOf(element, output) : {} };
    }
    if (symbol && symbol.flags & ts.SymbolFlags.Class) throw new NotJson(`an instance of the class ${symbol.name}`, false);
    if (isEmptyObject(type)) return NOT_NULL;

    // A named type goes into $defs one time, and a reference stands for it. This also ends a cycle.
    const named = definitionName(type);
    return named !== undefined ? definition(type, named, () => plainObjectSchema(type)) : plainObjectSchema(type);
  }

  /**
   * The schema of an array or a tuple. The fixed items of a tuple are `prefixItems`, and its rest is
   * `items`. JSON Schema has no form for an item after the rest, so such a tuple fails closed.
   */
  function listSchema(type: TS.Type, output: boolean): ExportsJsonSchema {
    const elements = checker.getTypeArguments(type as TS.TypeReference);
    if (!checker.isTupleType(type)) return { type: "array", items: elements[0] ? itemSchemaOf(elements[0], output) : {} };
    const { elementFlags, minLength, fixedLength } = (type as TS.TupleTypeReference).target;
    const prefixItems: ExportsJsonSchema[] = [];
    let rest: ExportsJsonSchema | undefined;
    for (const [index, element] of elements.entries()) {
      if (rest !== undefined) throw new NotJson(`${checker.typeToString(type)}, a tuple with an item after the rest`, false);
      const flags = elementFlags[index] ?? ts.ElementFlags.Required;
      if (flags & ts.ElementFlags.Variadic) {
        // The rest is a type parameter of a list, for example [string, ...T]: its constraint tells the items
        const list = checker.getBaseConstraintOfType(element) ?? element;
        const [item] = checker.isArrayType(list) ? checker.getTypeArguments(list as TS.TypeReference) : [];
        if (item === undefined) throw new NotJson(`${checker.typeToString(type)}, a tuple with a rest that is no list`, false);
        rest = itemSchemaOf(item, output);
      } else if (flags & ts.ElementFlags.Rest) rest = itemSchemaOf(element, output);
      else prefixItems.push(itemSchemaOf(element, output));
    }
    return { type: "array", prefixItems, ...(rest === undefined ? {} : { items: rest }), minItems: minLength, ...(rest === undefined ? { maxItems: fixedLength } : {}) };
  }

  /**
   * The rules of the index signatures of an object: the schema of each other property, and of its name.
   * A number key and a template key permit only the names of their form and the names of the
   * properties. A symbol key has no JSON form.
   */
  function indexSchema(type: TS.Type, names: readonly string[]): ExportsJsonSchema {
    const infos = checker.getIndexInfosOfType(type);
    if (infos.length === 0) return {};
    if (infos.some((info) => info.keyType.flags & ts.TypeFlags.ESSymbolLike)) throw new NotJson("an object with a symbol key", false);
    // A string key takes each name, and its type holds the types of the other keys
    const byText = infos.find((info) => info.keyType.flags & ts.TypeFlags.String);
    if (byText !== undefined) return { additionalProperties: schemaOf(byText.type, false) };
    const values = infos.map((info) => schemaOf(info.type, false));
    const pattern = `^(?:${[...infos.map((info) => keyPattern(info.keyType)), ...names.map(escapeRegExp)].join("|")})$`;
    return { additionalProperties: values.length === 1 ? values[0]! : { anyOf: values.flatMap(anyOfMembers) }, propertyNames: { pattern } };
  }

  /** The pattern of the names of a key type: a number, or a template, for example `x-${string}`. */
  function keyPattern(key: TS.Type): string {
    if (key.flags & ts.TypeFlags.Number) return NUMBER_KEY;
    if (!(key.flags & ts.TypeFlags.TemplateLiteral)) return "[^]*";
    const { texts, types: parts } = key as TS.TemplateLiteralType;
    return texts.map((between, index) => `${escapeRegExp(between)}${parts[index] === undefined ? "" : keyPattern(parts[index])}`).join("");
  }

  /**
   * The schema of a global type with a codec, or undefined. A `Map` or a `ReadonlyMap` is a list of
   * entries, and a `Set` or a `ReadonlySet` is a list of values. An `Iterable` is a list in an input.
   * In an output it is not JSON, because an iterable can have no end. A typed array of numbers is a
   * list of numbers. Its schema names its type, so the loader makes the same type from an input. So
   * a typed array has one schema in an input and in an output, also in a property of a definition.
   * A `Date` is a string of the format `date-time`.
   */
  function codecSchema(name: string, type: TS.Type, output: boolean): ExportsJsonSchema | undefined {
    const codec = CODEC_TYPES.get(name);
    if (codec === undefined) return undefined;
    if (codec === "iterable" && output) throw new NotJson(name, false);
    // A Date is its text: ISO 8601 with a time and an offset. The type has no type arguments.
    if (codec === "date") return { type: "string", format: "date-time", [CODEC_KEYWORD]: codec };
    // An Error is a record of its name, its message, its codes and its cause, with no stack
    if (codec === "error") return errorSchema();
    const typedArray = TYPED_ARRAYS.get(name);
    if (codec === "typed-array" && typedArray !== undefined) {
      // A copy of the items, so that no two nodes of a manifest are one object
      // The items of a float type are numbers, so they get the codec `non-finite` of the overlay too
      const items = typedArray.items["type"] === "number" ? numberSchema() : { ...typedArray.items };
      return { type: "array", items, [CODEC_KEYWORD]: codec, [TYPED_ARRAY_KEYWORD]: name };
    }
    // Only a reference to the generic type has type arguments, for example Map<string, number>
    if (!((type as TS.ObjectType).objectFlags & ts.ObjectFlags.Reference)) return undefined;
    const [first, second] = checker.getTypeArguments(type as TS.TypeReference);
    const items = first === undefined ? {} : itemSchemaOf(first, output);
    if (codec !== "map") return { type: "array", items, [CODEC_KEYWORD]: codec };
    const entry = { type: "array", prefixItems: [items, second === undefined ? {} : itemSchemaOf(second, output)], minItems: 2, maxItems: 2 };
    return { type: "array", items: entry, [CODEC_KEYWORD]: codec };
  }

  /** True for the type `{}`: an object type with no property, no signature and no index. */
  function isEmptyObject(type: TS.Type): boolean {
    return (
      (type.flags & ts.TypeFlags.Object) !== 0 &&
      checker.getPropertiesOfType(type).length === 0 &&
      type.getCallSignatures().length === 0 &&
      type.getConstructSignatures().length === 0 &&
      checker.getIndexInfosOfType(type).length === 0 &&
      !checker.isArrayType(type) &&
      !checker.isTupleType(type)
    );
  }

  /** The schema without null: the schema of `NonNullable` of a type. */
  function withoutNull(schema: ExportsJsonSchema): ExportsJsonSchema {
    if (Object.keys(schema).length === 0) return NOT_NULL;
    const members = schema["anyOf"];
    if (!Array.isArray(members)) return schema;
    const kept = members.filter((member: ExportsJsonSchema) => !(Object.keys(member).length === 1 && member["type"] === "null"));
    return kept.length === 1 ? (kept[0] as ExportsJsonSchema) : { ...schema, anyOf: kept };
  }

  /** A reference to the definition of a named type. The first reference builds the definition. */
  function definition(type: TS.Type, named: string, build: () => ExportsJsonSchema): ExportsJsonSchema {
    const existing = defNames.get(type);
    if (existing !== undefined) return { $ref: `#/$defs/${existing}` };
    const undo = checkpoint();
    const key = uniqueName(named);
    defNames.set(type, key);
    defs.set(key, {});
    try {
      defs.set(key, build());
    } catch (error) {
      // A definition that was finished inside this one can refer to it, so it goes too
      undo();
      throw error;
    }
    return { $ref: `#/$defs/${key}` };
  }

  /**
   * The schema of an object from its properties. With `omitted`, an optional property that is not JSON
   * is not in the schema, and the list gets its name. Without it, such a property fails closed.
   */
  function plainObjectSchema(type: TS.Type, omitted?: string[]): ExportsJsonSchema {
    const properties: Record<string, ExportsJsonSchema> = {};
    const required: string[] = [];
    for (const property of checker.getPropertiesOfType(type)) {
      const declaration = property.valueDeclaration ?? property.declarations?.[0];
      const canOmit = omitted !== undefined && (property.flags & ts.SymbolFlags.Optional) !== 0;
      if (canOmit && declaration && (ts.isMethodSignature(declaration) || ts.isMethodDeclaration(declaration))) {
        omitted.push(property.name);
        continue;
      }
      if (declaration && (ts.isMethodSignature(declaration) || ts.isMethodDeclaration(declaration))) {
        throw new NotJson(`an object with the method ${property.name}`, false);
      }
      if (property.name.startsWith("__@")) throw new NotJson(`an object with a symbol key`, false);
      const propertyType = checker.getTypeOfSymbol(property);
      // A field such as `weight?: undefined` tells the members of a union apart. It holds no JSON value
      if ((property.flags & ts.SymbolFlags.Optional) !== 0 && propertyType.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void | ts.TypeFlags.Never)) continue;
      let schema: ExportsJsonSchema;
      try {
        // A property has the same schema in an input and in an output, so a definition serves both
        schema = schemaOf(propertyType, false);
      } catch (error) {
        if (canOmit && error instanceof NotJson) {
          omitted.push(property.name);
          continue;
        }
        throw error instanceof NotJson ? error.inside(property.name) : error;
      }
      properties[property.name] = described(schema, firstParagraph(text(property.getDocumentationComment(checker))));
      // JSON has no undefined: a property that can be undefined can be absent
      const optional = (property.flags & ts.SymbolFlags.Optional) !== 0 || canBeUndefined(propertyType);
      if (!optional) required.push(property.name);
    }
    const schema: Record<string, unknown> = { type: "object", properties };
    if (required.length) schema["required"] = required;
    return { ...schema, ...indexSchema(type, Object.keys(properties)) };
  }

  /**
   * The schema of a function in an input: a sub-program, one call of a pure procedure as data.
   * The function has one signature with no type parameter and no rest parameter. Its parameters and
   * its result are JSON, and its result is not a promise.
   */
  function programSchema(type: TS.Type): ExportsJsonSchema {
    const what = checker.typeToString(type);
    const signatures = type.getCallSignatures();
    const signature = signatures[0];
    if (
      signature === undefined ||
      signatures.length > 1 ||
      type.getConstructSignatures().length > 0 ||
      checker.getPropertiesOfType(type).length > 0 ||
      (signature.getTypeParameters()?.length ?? 0) > 0
    ) {
      throw new NotJson(what, true);
    }
    try {
      const params: string[] = [];
      const inputs: ExportsJsonSchema[] = [];
      for (const [index, parameter] of signature.getParameters().entries()) {
        const declaration = parameter.valueDeclaration;
        if (!declaration || !ts.isParameter(declaration) || declaration.dotDotDotToken) throw new NotJson(what, true);
        params.push(ts.isIdentifier(declaration.name) ? declaration.name.text : `arg${index}`);
        // The package gives these values to the function, as it gives an output
        const input = schemaOf(checker.getTypeOfSymbolAtLocation(parameter, declaration), true);
        if (iterablePath(input) !== undefined) throw new NotJson(what, true);
        inputs.push(input);
      }
      const result = signature.getReturnType();
      // A result that can be a promise or a value, for example boolean | Promise<boolean>, takes a
      // value at once: the sub-program gives a member that is not a promise. A result that is only
      // a promise needs a value later, so a sub-program cannot give it
      const members = result.isUnion() ? result.types : [result];
      const values = members.filter((member) => promisedType(member) === undefined);
      const nothing = (member: TS.Type): boolean => (member.flags & (ts.TypeFlags.Void | ts.TypeFlags.Undefined)) !== 0;
      if (values.length === 0 || values.every(nothing)) throw new NotJson(what, true);
      // The function gives this value to the package, as an input does
      const resultSchema = values.length === members.length ? schemaOf(result, false) : membersSchema(values, false);
      // A sub-program gives JSON, so it cannot give a function to the package
      if (programPath(resultSchema) !== undefined) throw new NotJson(what, true);
      const hasNull = values.some((member) => (member.flags & ts.TypeFlags.Null) !== 0);
      const program: ExportsProgram = {
        params,
        inputs,
        output: resultSchema,
        ...(values.some(nothing) && !hasNull ? { undefinedForNull: true as const } : {}),
      };
      const reads = params.length ? ` It reads each parameter as {"$ref": "<name>"}: ${params.join(", ")}.` : "";
      return {
        type: "object",
        description: `One call of a pure procedure, as data, for the function ${what}.${reads}`,
        required: ["$proc"],
        properties: {
          $proc: { type: "array", items: { type: "string" }, minItems: 1 },
          input: {},
          $when: { const: "$never" },
        },
        [PROGRAM_KEYWORD]: program,
      };
    } catch (error) {
      throw error instanceof NotJson ? new NotJson(what, true) : error;
    }
  }

  /** The path from a schema to its first sub-program (see `nodePath()`). */
  function programPath(schema: ExportsJsonSchema): string | undefined {
    return nodePath(schema, (record) => PROGRAM_KEYWORD in record);
  }

  /** The path from a schema to its first `Iterable`, which only an input can hold (see `nodePath()`). */
  function iterablePath(schema: ExportsJsonSchema): string | undefined {
    return nodePath(schema, (record) => record[CODEC_KEYWORD] === "iterable");
  }

  /**
   * This function gives the path from a schema to its first node that `found` accepts, through the
   * definitions. The path of the schema itself is `""`. The result is `undefined` when no node agrees.
   */
  function nodePath(schema: ExportsJsonSchema, found: (record: Record<string, unknown>) => boolean): string | undefined {
    const seen = new Set<string>();
    const visit = (node: unknown, path: readonly string[]): string | undefined => {
      if (node === null || typeof node !== "object") return undefined;
      if (Array.isArray(node)) {
        for (const item of node) {
          const found = visit(item, path);
          if (found !== undefined) return found;
        }
        return undefined;
      }
      const record = node as Record<string, unknown>;
      // path-check: a position in the input schema, the property names, not a procedure path
      if (found(record)) return path.join(".");
      const ref = record["$ref"];
      if (typeof ref === "string" && ref.startsWith("#/$defs/")) {
        const key = ref.slice("#/$defs/".length);
        if (seen.has(key)) return undefined;
        seen.add(key);
        return visit(defs.get(key), path);
      }
      const properties = record["properties"];
      if (properties !== null && typeof properties === "object") {
        for (const [key, value] of Object.entries(properties)) {
          const found = visit(value, [...path, key]);
          if (found !== undefined) return found;
        }
      }
      for (const key of ["items", "prefixItems", "additionalProperties", "anyOf"]) {
        const found = visit(record[key], path);
        if (found !== undefined) return found;
      }
      return undefined;
    };
    return visit(schema, []);
  }

  // A bare undefined does not get here: schemaOf refuses it in a property
  function hasUndefinedMember(type: TS.Type): boolean {
    return type.isUnion() && type.types.some((member) => (member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)) !== 0);
  }

  /**
   * True when a value of the type can be undefined. Examples are a union with an undefined member,
   * `unknown`, `any` and a type parameter with no constraint. JSON has no undefined, so a property of
   * such a type can be absent.
   */
  function canBeUndefined(type: TS.Type): boolean {
    if (type.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.Any)) return true;
    if (type.flags & (ts.TypeFlags.TypeParameter | ts.TypeFlags.IndexedAccess | ts.TypeFlags.Conditional | ts.TypeFlags.Substitution)) {
      const constraint = checker.getBaseConstraintOfType(type);
      return constraint === undefined || constraint === type || canBeUndefined(constraint);
    }
    return hasUndefinedMember(type);
  }

  function definitionName(type: TS.Type): string | undefined {
    // A type of the standard library, for example Readonly<Record<string, number>>, stays inline
    const alias = type.aliasSymbol && !isGlobal(type.aliasSymbol) ? type.aliasSymbol : undefined;
    const symbol = alias ?? type.getSymbol();
    if (!symbol || symbol.name === "__type" || symbol.name === "__object" || isGlobal(symbol)) return undefined;
    if (!(symbol.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias))) return undefined;
    // An instance of a generic type gets the text of its arguments, for example Confusion_string
    return checker.typeToString(type).replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  }

  /** The schema of a number: with the codec `non-finite` when the overlay sets `nonFinite`. */
  function numberSchema(): ExportsJsonSchema {
    return overlay.nonFinite === true ? nonFiniteNumberSchema() : { type: "number" };
  }

  function uniqueName(name: string): string {
    if (!defs.has(name)) return name;
    let index = 2;
    while (defs.has(`${name}_${index}`)) index++;
    return `${name}_${index}`;
  }

  function isGlobal(symbol: TS.Symbol): boolean {
    return (symbol.declarations ?? []).some((declaration) => declaration.getSourceFile().hasNoDefaultLib || program.isSourceFileDefaultLibrary(declaration.getSourceFile()));
  }

  function text(parts: readonly TS.SymbolDisplayPart[]): string {
    return ts.displayPartsToString([...parts]).trim();
  }

  /** The doc of a parameter, without the hyphen of TSDoc: `@param name - text` gives `text`. */
  function parameterText(parameter: TS.Symbol): string {
    return text(parameter.getDocumentationComment(checker)).replace(/^-\s+/, "");
  }
}

/** The first paragraph of a doc comment, on one line. */
function firstParagraph(comment: string): string {
  const [first = ""] = comment.split(/\n\s*\n/);
  return first.replace(/\s+/g, " ").trim();
}

/**
 * This function gives the definitions that the procedures reach through `$ref`, also through other
 * definitions. A function whose schema failed is exempt, but the definitions made inside its schema
 * stay in the map. Thus a definition that no procedure reaches is not in the manifest. The function
 * throws for a `$ref` to a definition that is not there, because each call of its procedure fails.
 */
function reachedDefinitions(defs: ReadonlyMap<string, ExportsJsonSchema>, procedures: readonly unknown[]): Array<[string, ExportsJsonSchema]> {
  const reached = new Set<string>();
  const visit = (node: unknown): void => {
    if (node === null || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== "$ref" || typeof value !== "string" || !value.startsWith("#/$defs/")) {
        visit(value);
        continue;
      }
      const name = value.slice("#/$defs/".length);
      if (reached.has(name)) continue;
      const definition = defs.get(name);
      if (definition === undefined) throw new Error(`The generator made a reference to the definition ${name}, which is not there`);
      reached.add(name);
      visit(definition);
    }
  };
  visit(procedures);
  return [...defs].filter(([name]) => reached.has(name));
}

/**
 * The primitive types of a union, in the sequence in which the TypeScript checker makes them.
 * Thus `string` comes before `bigint`, as before the canonical sequence of `canonicalMembers`.
 */
const PRIMITIVES: readonly TS.TypeFlags[] = [
  ts.TypeFlags.Any,
  ts.TypeFlags.Unknown,
  ts.TypeFlags.Undefined,
  ts.TypeFlags.Null,
  ts.TypeFlags.String,
  ts.TypeFlags.Number,
  ts.TypeFlags.BigInt,
  ts.TypeFlags.Boolean,
  ts.TypeFlags.ESSymbol,
  ts.TypeFlags.Void,
  ts.TypeFlags.Never,
  ts.TypeFlags.NonPrimitive,
];

/**
 * This function throws when the root rules of a function name an input that the function does not
 * have. Then the overlay is older or newer than the package, and the host cannot confine the path.
 */
function checkRootInputs(name: string, rules: FsRootRules, procedure: ExportProcedure): void {
  const named = [...(rules.cwd !== undefined ? [rules.cwd] : []), ...(rules.paths ?? []), ...(rules.names ?? []), ...(rules.required ?? [])];
  const unknown = named.filter((input) => !procedure.params.includes(input) && procedure.rest !== input && !(procedure.secondCall ?? []).includes(input));
  if (unknown.length > 0) {
    throw new Error(`The root rules of ${name} name the inputs ${unknown.join(", ")}, but the function has no parameters with these names`);
  }
}

/**
 * This function throws when the overlay names a function that the package does not export, or a type
 * that no input asks for. Then the overlay is older or newer than the package. A new name of a
 * function that writes gets the effects of the package, and nobody sees it.
 */
function checkOverlayNames(field: "functions" | "constructors", names: readonly string[], present: readonly string[]): void {
  const unknown = names.filter((name) => !present.includes(name));
  if (unknown.length === 0) return;
  const near = (name: string): string => {
    const [best] = present.map((other) => ({ other, distance: editDistance(name, other) })).sort((a, b) => a.distance - b.distance || compare(a.other, b.other));
    return best !== undefined && best.distance <= Math.max(2, name.length / 3) ? `${name} (${best.other}?)` : name;
  };
  const what = field === "functions" ? "the package has no export with this name" : "no input of a function has a type with this name";
  throw new Error(`overlay.${field} names ${unknown.map(near).join(", ")}, but ${what}`);
}

/** The nearest `package.json` with a name above a file, and that name. */
function packageAbove(file: string): { readonly file: string; readonly name: string } | undefined {
  const above = (path: string): string => ts.sys.resolvePath(`${path}/..`);
  let folder = above(file);
  for (;;) {
    const found = ts.findConfigFile(folder, ts.sys.fileExists, "package.json");
    if (found === undefined) return undefined;
    const { config } = ts.readConfigFile(found, ts.sys.readFile) as { config?: { name?: unknown } };
    if (typeof config?.name === "string") return { file: found, name: config.name };
    const next = above(above(found));
    if (next === above(found)) return undefined;
    folder = next;
  }
}

/** A comparison of two keys of the same rank: numbers and bigints by value, strings by code unit. */
function compareKeys(a: number | bigint | string, b: number | bigint | string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A comparison of two names by code unit, the same on each platform. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** True when the effects read nothing and change nothing. */
function isPure(effects: Effects | undefined): boolean {
  return effects?.reads !== undefined && effects.reads.length === 0 && effects.writes !== undefined && effects.writes.length === 0;
}
