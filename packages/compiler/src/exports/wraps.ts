/**
 * The wraps gate, as pure functions. A wrap is a package with the procedures of a home:
 * the manifest that the generator gives from the types of the home. The gate holds three rules:
 *
 * - The manifest file is the manifest that the generator gives from the current types. Thus each public function of the
 *   home has a procedure or an exemption.
 * - Each function with no procedure has an entry in the list of the functions with no procedure
 *   (`wraps.unwrapped.json`). The entry names an item: the item that wraps the function, or the item
 *   that decides that it stays unwrapped.
 * - A list entry is stale when its function has a procedure, or when the home does not export the function.
 *
 * The coverage of a home also counts the output fields with no description. A gate with a ratchet holds that count:
 * it can only go down. The fix of a field is a doc comment in the home.
 *
 * The functions here read no file. The entry `./wraps` adds the reads and the writes.
 */

import { resolvePath } from "@mark1russell7/files";
import { isRecord } from "@mark1russell7/optional/read";
import { errorMessage } from "@mark1russell7/text";
import type { ExportsOverlay } from "./generate.js";
import type { ExportProcedure, ExportsManifest } from "./types.js";

/** The file `wrap.json` of a wrap package. */
export interface WrapFile {
  /**
   * The npm name of the home, for example `@mark1russell7/rigor-statistics`. When it is the name of
   * the package itself, the package wraps its own source: the generator reads its entry file.
   */
  readonly home: string;
  /** The entry of the home. The default is `.`. */
  readonly entry?: string;
  /** The first segments of the path of each procedure, for example `["statistics"]`. */
  readonly namespace: readonly string[];
  /** The manifest file, from the folder of the package. */
  readonly manifest: string;
  /** The data that the types cannot tell: the effects, and the functions to exempt. */
  readonly overlay?: ExportsOverlay;
  /** True for a wrap with no effects. The gate of a monorepo can apply more checks to it. */
  readonly pure?: boolean;
  /**
   * The other entries of the home that the package wraps. Each one has its namespace and its manifest
   * file. `wrapEntriesOf()` gives one wrap for each entry.
   */
  readonly entries?: readonly WrapEntry[];
}

/** One more entry of the home in a `wrap.json`. */
export interface WrapEntry {
  /** The entry of the home, for example `./bm25`. */
  readonly entry: string;
  /** The first segments of the path of each procedure, for example `["text", "bm25"]`. */
  readonly namespace: readonly string[];
  /** The manifest file, from the folder of the package. */
  readonly manifest: string;
  /** The overlay of the entry. The fields `effects` and `fsRoot` have the values of the file as their defaults. */
  readonly overlay?: ExportsOverlay;
}

/**
 * The counts of one home: the functions with a procedure, all the functions, and the output fields with no description.
 */
export interface Coverage {
  readonly procedures: number;
  readonly functions: number;
  /**
   * The count of the output fields with no description, from `undescribedOutputFields()`. The ratchet holds the lowest
   * count. A ratchet with no count has no limit.
   */
  readonly undescribed?: number;
}

/** A decision of the list for each function of one kind. */
export interface KindDecision {
  /** The item that decides the kind: it wraps the functions, or it keeps them unwrapped. */
  readonly item: string;
  /** Why a function of the kind has no procedure. */
  readonly reason: string;
}

/** The entry of one function with no procedure in the list. */
export interface UnwrappedEntry {
  /** The item that wraps the function, or that decides that it stays unwrapped. */
  readonly item?: string;
  /** A kind of `kinds`. The function then takes the item of the kind. */
  readonly kind?: string;
  /** The path of the procedure that covers the function, for example `geo.geohash`, when one does. */
  readonly procedure?: string;
  /** Why the function has no procedure. */
  readonly reason: string;
}

/** The list of the functions with no procedure: the kinds, and the entries of each home by function name. */
export interface UnwrappedList {
  readonly kinds: Readonly<Record<string, KindDecision>>;
  readonly homes: Readonly<Record<string, Readonly<Record<string, UnwrappedEntry>>>>;
}

/** A function of a manifest with no procedure, and the reason of the generator. */
export interface ExemptFunction {
  readonly name: string;
  readonly reason?: string;
  readonly detail?: string;
}

/** The functions of one home with no procedure, from its current manifest. */
export interface HomeExempt {
  /** The folder of the wrap package, as the messages show it, for example `packages/statistics`. */
  readonly dir: string;
  /** The key of the home: the package, and the entry when it is not `.` (`coverageKey()`). */
  readonly key: string;
  /** The functions with no procedure. */
  readonly exempt: readonly ExemptFunction[];
}

/** The options of the messages of the gate. */
export interface WrapsMessageOptions {
  /** The name of the list file in the messages. The default is `wraps.unwrapped.json`. */
  readonly file?: string;
  /** The command that writes the files again. The default is `procedures-wraps generate`. */
  readonly command?: string;
}

/** The name of the list file of the functions with no procedure. */
export const UNWRAPPED_FILE = "wraps.unwrapped.json";

/** The command of the bin of this package that writes the manifest and the list again. */
export const WRAPS_GENERATE_COMMAND = "procedures-wraps generate";

/** The form of an item id: lower-case words with hyphens, for example `optional-function-options`. */
export const ITEM_ID: RegExp = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/;

/** The conditions of the JavaScript file of an entry, in the order of the search. */
const FILE_CONDITIONS = ["import", "node", "default"];

/** The conditions of the types of an entry, in the order of the search. */
const TYPES_CONDITIONS = ["types", ...FILE_CONDITIONS];

const isDeclaration = (file: string): boolean => /\.d\.[cm]?ts$/.test(file);
const isTypeScriptSource = (file: string): boolean => !isDeclaration(file) && /\.[cm]?tsx?$/.test(file);

/** The first file of a target that `accepts` takes. A target is a file, or a record with a target for each condition. */
function fileOfTarget(target: unknown, conditions: readonly string[], accepts: (file: string) => boolean): string | undefined {
  if (typeof target === "string") return accepts(target) ? target : undefined;
  if (!isRecord(target)) return undefined;
  for (const condition of conditions) {
    const found = fileOfTarget(target[condition], conditions, accepts);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * The declaration file of an entry of the exports map of a package. It is the `types` condition, or the
 * `types` of the `import`, `node` or `default` condition.
 */
export function typesOf(target: unknown): string | undefined {
  return fileOfTarget(target, TYPES_CONDITIONS, isDeclaration);
}

/** The target of an entry in the exports map of a package. `keyed` is true for a map with a key for each entry. */
function exportTargetOf(manifest: Record<string, unknown>, entry: string): { readonly keyed: boolean; readonly target: unknown } | undefined {
  const map = manifest["exports"];
  if (!isRecord(map)) return undefined;
  const keyed = Object.keys(map).some((key) => key.startsWith("."));
  return { keyed, target: keyed ? map[entry] : entry === "." ? map : undefined };
}

/** The declaration file of the entry of a package, from its manifest. */
export function declarationsOf(manifest: Record<string, unknown>, entry: string): string | undefined {
  const inMap = exportTargetOf(manifest, entry);
  if (inMap !== undefined) {
    const found = typesOf(inMap.target);
    if (found !== undefined || inMap.keyed) return found;
  }
  if (entry !== ".") return undefined;
  const types = manifest["types"] ?? manifest["typings"];
  return typeof types === "string" ? types : undefined;
}

/** The JavaScript file of an entry of the exports map: the `import`, `node` or `default` condition. */
export function importOf(target: unknown): string | undefined {
  return fileOfTarget(target, FILE_CONDITIONS, (file) => !isDeclaration(file));
}

/** The JavaScript file of the entry of a package, from its manifest. */
export function entryFileOf(manifest: Record<string, unknown>, entry: string): string | undefined {
  const inMap = exportTargetOf(manifest, entry);
  if (inMap !== undefined) return importOf(inMap.target);
  if (entry !== ".") return undefined;
  const main = manifest["module"] ?? manifest["main"];
  return typeof main === "string" ? main : undefined;
}

/**
 * The file that the generator reads for the entry of a package: its declaration file, or else a
 * TypeScript source file of the entry. A source package (its `main` is `src/index.ts`) has no build. The
 * condition `types` of an entry can also name the source file.
 */
export function typesFileOf(manifest: Record<string, unknown>, entry: string): string | undefined {
  const declarations = declarationsOf(manifest, entry);
  if (declarations !== undefined) return declarations;
  const source = fileOfTarget(exportTargetOf(manifest, entry)?.target, TYPES_CONDITIONS, isTypeScriptSource);
  if (source !== undefined) return source;
  const file = entryFileOf(manifest, entry);
  return file !== undefined && isTypeScriptSource(file) ? file : undefined;
}

/**
 * The wraps of a `wrap.json`: the entry of the file, and then each entry of `entries`. Each wrap has one
 * entry and no field `entries`. The home and the field `pure` come from the file.
 *
 * @throws Error when an entry has a missing field, or when an entry or a manifest file repeats. The paths
 * `src/a.ts` and `./src/a.ts` name one file
 */
export function wrapEntriesOf(wrap: WrapFile): WrapFile[] {
  const { entries = [], ...first } = wrap;
  const { effects, fsRoot } = wrap.overlay ?? {};
  const wraps: WrapFile[] = [first];
  for (const { entry, namespace, manifest, overlay } of entries) {
    if (typeof entry !== "string" || !Array.isArray(namespace) || typeof manifest !== "string") {
      throw new Error(`${wrap.home}: each entry of entries needs the fields entry, namespace and manifest`);
    }
    const whole: ExportsOverlay = { ...(effects !== undefined ? { effects } : {}), ...(fsRoot !== undefined ? { fsRoot } : {}), ...overlay };
    wraps.push({
      home: wrap.home,
      entry,
      namespace,
      manifest,
      ...(Object.keys(whole).length > 0 ? { overlay: whole } : {}),
      ...(wrap.pure !== undefined ? { pure: wrap.pure } : {}),
    });
  }
  const seen = new Set<string>();
  for (const each of wraps) {
    const entry = `entry ${each.entry ?? "."}`;
    const file = `manifest file ${each.manifest}`;
    for (const [name, key] of [[entry, entry], [file, `file ${resolvePath(each.manifest, "/")}`]] as const) {
      if (seen.has(key)) throw new Error(`${wrap.home}: wrap.json has the ${name} two times`);
      seen.add(key);
    }
  }
  return wraps;
}

/** The key of a home: the package, and the entry when it is not `.`. */
export function coverageKey(wrap: Pick<WrapFile, "home" | "entry">): string {
  const entry = wrap.entry ?? ".";
  return entry === "." ? wrap.home : `${wrap.home}/${entry.replace(/^\.\//, "")}`;
}

/** The coverage of a manifest. */
export function coverageOf(manifest: { readonly procedures: readonly unknown[]; readonly exempt: readonly unknown[] }): Coverage {
  return { procedures: manifest.procedures.length, functions: manifest.procedures.length + manifest.exempt.length };
}

/** True when the count of the functions with a procedure of `now` is below the count of `ratchet`. */
export function countFell(now: Coverage, ratchet: Coverage): boolean {
  return now.procedures < ratchet.procedures;
}

/** True when the count of the output fields with no description of `now` is above the count of `ratchet`. */
export function undescribedRose(now: Coverage, ratchet: Coverage): boolean {
  return now.undescribed !== undefined && ratchet.undescribed !== undefined && now.undescribed > ratchet.undescribed;
}

/**
 * The ratchet of a home after a write: the current coverage, unless its count of procedures fell.
 * Then the ratchet stays, so a fall continues to fail the check. The count of the output fields with
 * no description is the lower count of the two, so a rise continues to fail the check.
 */
export function raisedRatchet(before: Coverage | undefined, now: Coverage): Coverage {
  const counts = before === undefined || !countFell(now, before) ? now : before;
  const undescribed =
    before?.undescribed === undefined ? now.undescribed : now.undescribed === undefined ? before.undescribed : Math.min(before.undescribed, now.undescribed);
  return undescribed === undefined
    ? { procedures: counts.procedures, functions: counts.functions }
    : { procedures: counts.procedures, functions: counts.functions, undescribed };
}

const DEFS_PREFIX = "#/$defs/";

/** The definition that a `$ref` names, or `undefined` for a schema with no local `$ref`. */
function referenced(schema: Readonly<Record<string, unknown>>, defs: ExportsManifest["$defs"]): Readonly<Record<string, unknown>> | undefined {
  const ref = schema["$ref"];
  if (typeof ref !== "string" || !ref.startsWith(DEFS_PREFIX)) return undefined;
  return Object.hasOwn(defs, ref.slice(DEFS_PREFIX.length)) ? defs[ref.slice(DEFS_PREFIX.length)] : undefined;
}

/**
 * The schema at the end of a chain of `$ref`, and the true value when a schema of the chain has a description.
 * A cycle ends the chain.
 */
function followed(schema: Readonly<Record<string, unknown>>, defs: ExportsManifest["$defs"]): { readonly end: Readonly<Record<string, unknown>>; readonly described: boolean } {
  const seen = new Set<Readonly<Record<string, unknown>>>();
  let node = schema;
  let described = false;
  for (;;) {
    seen.add(node);
    if (!isBlank(node["description"])) described = true;
    const next = referenced(node, defs);
    if (next === undefined || seen.has(next)) return { end: node, described };
    node = next;
  }
}

/**
 * The output fields with no description, as `<function>.<field>`, in the order of the manifest.
 *
 * A field is a property of an object output. The output and each field can be a `$ref` to a
 * definition. A field has a description when its schema, or a definition of its chain of `$ref`, has
 * a description that is not blank. The MCP face gives the same text to the field, because the schema
 * of a tool has the definitions in line. An output that is not an object has no fields.
 */
export function undescribedOutputFields(manifest: {
  readonly procedures: readonly Pick<ExportProcedure, "name" | "output">[];
  readonly $defs: ExportsManifest["$defs"];
}): string[] {
  const fields: string[] = [];
  for (const procedure of manifest.procedures) {
    const { end } = followed(procedure.output, manifest.$defs);
    const properties = end["properties"];
    if (!isRecord(properties)) continue;
    for (const [field, schema] of Object.entries(properties)) {
      if (!isRecord(schema) || !followed(schema, manifest.$defs).described) fields.push(`${procedure.name}.${field}`);
    }
  }
  return fields;
}

/** An own field of a record. A function of a home can have the name of a member of `Object.prototype`, for example `toString`. */
function ownField<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/** The item of an entry: its own item, or the item of its kind. */
export function itemOf(list: UnwrappedList, entry: UnwrappedEntry): string | undefined {
  return entry.item ?? (entry.kind !== undefined ? ownField(list.kinds, entry.kind)?.item : undefined);
}

function isBlank(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

/**
 * The problems of the list against the current manifests:
 *
 * - A function with no procedure has no entry.
 * - An entry has no reason, or no item and no kind, or an item and a kind.
 * - An entry has an unknown kind, or an item that is not an item id.
 * - An entry is stale: its function has a procedure, or the home does not export it.
 *
 * With `all`, `homes` has each wrap of the list. Then an entry of an unknown home, a kind with no
 * function and a kind with no item or no reason are problems too.
 */
export function unwrappedProblems(list: UnwrappedList, homes: readonly HomeExempt[], all: boolean, options: WrapsMessageOptions = {}): string[] {
  const problems: string[] = [];
  const file = options.file ?? UNWRAPPED_FILE;
  const command = options.command ?? WRAPS_GENERATE_COMMAND;
  const usedKinds = new Set<string>();
  for (const home of homes) {
    const entries = ownField(list.homes, home.key) ?? {};
    const exempt = new Set(home.exempt.map(({ name }) => name));
    for (const fn of home.exempt) {
      if (ownField(entries, fn.name) !== undefined) continue;
      const why = fn.reason !== undefined ? ` (${fn.reason}${fn.detail !== undefined ? `: ${fn.detail}` : ""})` : "";
      problems.push(
        `${home.dir}: ${home.key} exports ${fn.name} with no procedure${why}, and ${file} has no entry for it. Wrap it, or add an entry with the item that wraps it or keeps it unwrapped`,
      );
    }
    for (const [name, entry] of Object.entries(entries)) {
      const at = `${file}: the entry ${home.key} ${name}`;
      if (!exempt.has(name)) {
        problems.push(`${at} is stale: the function has a procedure now, or ${home.key} does not export it. Remove the entry, or start ${command}`);
        continue;
      }
      if (isBlank(entry.reason)) problems.push(`${at} has no reason`);
      if (entry.item !== undefined && entry.kind !== undefined) problems.push(`${at} has an item and a kind. Give one of the two`);
      else if (entry.kind !== undefined) {
        usedKinds.add(entry.kind);
        if (ownField(list.kinds, entry.kind) === undefined) problems.push(`${at} has the kind ${entry.kind}, which is not in kinds`);
      } else if (entry.item === undefined) problems.push(`${at} has no item and no kind`);
      else if (!ITEM_ID.test(entry.item)) problems.push(`${at} has the item ${JSON.stringify(entry.item)}, which is not an item id`);
    }
  }
  if (!all) return problems;
  const keys = new Set(homes.map(({ key }) => key));
  for (const key of Object.keys(list.homes)) {
    if (!keys.has(key)) problems.push(`${file}: the home ${key} has no wrap package. Remove its entries`);
  }
  for (const [kind, decision] of Object.entries(list.kinds)) {
    if (!usedKinds.has(kind)) problems.push(`${file}: no entry has the kind ${kind}. Remove the kind`);
    if (isBlank(decision.reason)) problems.push(`${file}: the kind ${kind} has no reason`);
    if (typeof decision.item !== "string" || !ITEM_ID.test(decision.item)) {
      problems.push(`${file}: the kind ${kind} has the item ${JSON.stringify(decision.item)}, which is not an item id`);
    }
  }
  return problems;
}

/**
 * The list after a write: the list with no stale entry and, with `all`, with no unknown home and no
 * kind with no function. The removed entries come with it. The function adds no entry.
 */
export function prunedUnwrapped(list: UnwrappedList, homes: readonly HomeExempt[], all: boolean): { list: UnwrappedList; removed: string[] } {
  const removed: string[] = [];
  const byKey = new Map(homes.map((home) => [home.key, new Set(home.exempt.map(({ name }) => name))]));
  const kept: Record<string, Record<string, UnwrappedEntry>> = {};
  for (const key of Object.keys(list.homes).sort()) {
    const exempt = byKey.get(key);
    if (exempt === undefined && all) {
      removed.push(`${key} (the home has no wrap package)`);
      continue;
    }
    const entries: Record<string, UnwrappedEntry> = {};
    for (const name of Object.keys(list.homes[key]!).sort()) {
      if (exempt === undefined || exempt.has(name)) entries[name] = list.homes[key]![name]!;
      else removed.push(`${key} ${name}`);
    }
    if (Object.keys(entries).length > 0) kept[key] = entries;
  }
  const used = new Set(Object.values(kept).flatMap((entries) => Object.values(entries).map(({ kind }) => kind)));
  const kinds: Record<string, KindDecision> = {};
  for (const kind of Object.keys(list.kinds).sort()) {
    if (!all || used.has(kind)) kinds[kind] = list.kinds[kind]!;
    else removed.push(`the kind ${kind}`);
  }
  return { list: { kinds, homes: kept }, removed };
}

/**
 * This function gives the record in a JSON text. The messages name `file`.
 *
 * @throws Error when the text is not JSON, or when its value is not an object
 */
export function parseJsonRecord(text: string, file: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`The file ${file} is not JSON: ${errorMessage(error)}`, { cause: error });
  }
  if (!isRecord(value)) throw new Error(`The file ${file} does not have a JSON object`);
  return value;
}

/**
 * The list in a file, or the empty list. A file with no `kinds` or no `homes` has none.
 *
 * @throws Error when the text is not JSON, or when `kinds`, `homes` or the entries of a home are not an object
 */
export function parseUnwrapped(text: string | undefined): UnwrappedList {
  return unwrappedIn(text, UNWRAPPED_FILE);
}

/** The list in the text of `file`. The messages name the file. */
export function unwrappedIn(text: string | undefined, file: string): UnwrappedList {
  if (text === undefined) return { kinds: {}, homes: {} };
  const record = parseJsonRecord(text, file);
  const kinds = record["kinds"] ?? {};
  const homes = record["homes"] ?? {};
  const parts: [string, unknown][] = [["kinds", kinds], ["homes", homes], ...Object.entries(homes)];
  for (const [name, value] of parts) {
    if (!isRecord(value)) throw new Error(`The file ${file} needs an object at ${name}`);
  }
  return { kinds, homes } as UnwrappedList;
}

/**
 * The source text of a manifest file: a typed module with a header that names the package, the
 * version and the command that writes it.
 */
export function manifestSource(
  manifest: { readonly package: string; readonly version?: string; readonly procedures: readonly unknown[]; readonly exempt: readonly unknown[] },
  command: string = WRAPS_GENERATE_COMMAND,
): string {
  const version = manifest.version !== undefined ? ` ${manifest.version}` : "";
  return [
    `// The manifest of ${manifest.package}${version}, made from its types by \`${command}\`. Do not edit it.`,
    `import type { ExportsManifest } from "@procedures/compiler";`,
    "",
    `export const manifest: ExportsManifest = ${JSON.stringify(manifest, null, 2)};`,
    "",
  ].join("\n");
}
