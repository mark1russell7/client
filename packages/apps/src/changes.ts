/**
 * The change algebra of an `app/1` manifest: typed changes with an apply, an inverse and a diff.
 *
 * - The entry `/versions` of `@mark1russell7/coeval` takes `APP_CHANGES` as its algebra. Thus the versions and the proposals of an app use the one core.
 * - Each change holds the value before it and the value after it. Thus `inverseOf` needs no manifest, and an apply refuses a change that does not fit.
 * - A change of a list finds its item by its key, not by its index. A shape, an operation, a role and an app have the name as key.
 *   A component and a procedure also have the name. A grant has its role, and an upgrade has its shape and its version. An add and a remove name the key of the item before it.
 *   A change thus also applies to a version that has other changes in other items.
 * - Each line of the powers and the list of the rights is a single field. A `set` changes the whole line. The value `null` is an absent line.
 * - A rename of a shape, an operation or a role also renames each reference to it. A rename to a name that the manifest uses already does not fit.
 * - The laws (`changes.test.ts`): `apply(apply(m, cs), inverseOf(cs))` gives `m`, and `apply(a, diff(a, b))` gives `b`.
 */

import type { ChangeAlgebra } from "@mark1russell7/coeval/versions";
import { err, ok, type Result } from "@mark1russell7/optional";
import { decodeFields, decodeOneOf, decoderOf, fieldOf, isRecord, kindOf, type DecodeError, type Decoder } from "@mark1russell7/optional/read";
import { pointerText } from "@mark1russell7/optional/schema";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import { checkApp } from "./check.js";
import { commonKeys } from "./common-keys.js";
import { AppsError } from "./errors.js";
import { POWER_NAMES, powerOf } from "./powers.js";
import { problemAt } from "./problem.js";
import { APP_CHANGE_LIMIT, APP_LIST_LIMIT, APP_VALUE_LIMIT, moreValuesThan, sizeProblem } from "./size.js";
import { THEME_PARTS } from "./style.js";
import { APP_FORMAT, type AppManifest, type AppProblem } from "./types.js";

export { APP_CHANGE_LIMIT, APP_LIST_LIMIT, APP_VALUE_LIMIT };

/** The lists of a manifest that a change can change. */
export type AppList = "shapes" | "operations" | "roles" | "grants" | "apps" | "upgrades" | "components" | "procedures";

/** The lists in a fixed order. */
export const APP_LISTS: readonly AppList[] = ["shapes", "operations", "roles", "grants", "apps", "upgrades", "components", "procedures"];

/** The fixed single fields of a manifest that a change can set. */
export type AppFixedField = "$schema" | "name" | "title" | "owner" | "version" | "keepDays" | "install" | "remove" | "rights" | "accent" | "font" | "corners" | "instructions";

/** The fixed single fields in a fixed order. */
export const APP_FIELDS: readonly AppFixedField[] = ["$schema", "name", "title", "owner", "version", "keepDays", "install", "remove", "rights", "accent", "font", "corners", "instructions"];

/** A single field of a manifest that a change can set: a fixed field, or the line of a power, for example `powers.pages`. */
export type AppFieldName = AppFixedField | `powers.${string}`;

/** The lists whose items have a name that other parts of the manifest point at. */
export type RenamedList = "shapes" | "operations" | "roles";

/** The lists of a rename, in a fixed order. */
export const RENAMED_LISTS: readonly RenamedList[] = ["shapes", "operations", "roles"];

/**
 * A change of an app manifest.
 *
 * - `set`: a single field gets a new value. `null` is an absent `$schema`, `install`, `rights` or `instructions`, an absent part of the theme, an absent line of a power, and the value `null` of `keepDays`.
 * - `add`: an item goes into a list, after the item with the key `after`, or at the start when `after` is `null`.
 * - `remove`: the item goes out of the list. `after` is the key of the item before it.
 * - `edit`: the item with the key `key` gets a new value with the same key.
 * - `rename`: a shape, an operation or a role gets a new name, and each reference to it also.
 */
export type AppChange =
  | { readonly op: "set"; readonly field: AppFieldName; readonly before: unknown; readonly after: unknown }
  | { readonly op: "add"; readonly list: AppList; readonly after: string | null; readonly item: unknown }
  | { readonly op: "remove"; readonly list: AppList; readonly after: string | null; readonly item: unknown }
  | { readonly op: "edit"; readonly list: AppList; readonly key: string; readonly before: unknown; readonly after: unknown }
  | { readonly op: "rename"; readonly list: RenamedList; readonly from: string; readonly to: string };

/** The ops of a change, in a fixed order. */
export const APP_CHANGE_OPS: readonly AppChange["op"][] = ["set", "add", "remove", "edit", "rename"];

/** A problem of a change or of a manifest: the JSON Pointer of the bad part, and its words. */
export interface AppChangeProblem {
  readonly pointer: string;
  readonly message: string;
}

type Item = Record<string, unknown>;
type Mutable = {
  identity: Item;
  shapes: Item[];
  operations: Item[];
  access: { roles: Item[]; grants: Item[] };
  needs: { powers: Record<string, unknown>; apps: Item[]; rights?: unknown };
  history: Item;
  lifecycle: { upgrades: Item[]; [key: string]: unknown };
  theme?: Item;
  components?: Item[];
  procedures?: Item[];
};

const isItem = (value: unknown): value is Item => isRecord(value);

/** The prefix of the field of a power line. */
const POWER_PREFIX = "powers.";

/**
 * This function gives the canonical text of a JSON value. A `bigint`, a cycle or a function is not JSON, and gives undefined.
 * The form `json` writes a lone surrogate as an escape, so a text with a lone surrogate has a text, as in `JSON.stringify`.
 */
function jsonText(value: unknown): string | undefined {
  try {
    return canonicalJson(value ?? null, { form: "json" });
  } catch {
    return undefined;
  }
}

/** This function tells if two JSON values are equal. The order of the keys of an object does not count. A value that is not JSON is equal to nothing. */
function sameValue(a: unknown, b: unknown): boolean {
  const text = jsonText(a);
  return text !== undefined && text === jsonText(b);
}

/** This function gives the key of an item of a list, or undefined for an item that has no key of that list. */
function keyOf(list: AppList, item: unknown): string | undefined {
  if (!isItem(item)) return undefined;
  if (list === "grants") return typeof item["role"] === "string" ? item["role"] : undefined;
  if (list === "upgrades") return typeof item["shape"] === "string" && typeof item["from"] === "number" ? `${item["shape"]}@${item["from"]}` : undefined;
  return typeof item["name"] === "string" ? item["name"] : undefined;
}

/**
 * This function gives the key that a change of a list finds an item by, or undefined for an item with no key of that list.
 * The key is the name of the item. A grant has its role, and an upgrade has its shape and its version, for example `parts@1`.
 */
export const appItemKey = (list: AppList, item: unknown): string | undefined => keyOf(list, item);

/** The words of a list for a person, in the singular. */
const ITEM_WORDS: Readonly<Record<AppList, string>> = { shapes: "table or shape", operations: "operation", roles: "role", grants: "grant of the role", apps: "needed app", upgrades: "upgrade step", components: "component", procedures: "procedure" };

/** The place of each fixed field in the manifest: the keys from the root. */
const FIELD_PLACE: Readonly<Record<AppFixedField, readonly string[]>> = {
  $schema: ["$schema"],
  name: ["identity", "name"],
  title: ["identity", "title"],
  owner: ["identity", "owner"],
  version: ["identity", "version"],
  keepDays: ["history", "keepDays"],
  install: ["lifecycle", "install"],
  remove: ["lifecycle", "remove"],
  rights: ["needs", "rights"],
  accent: ["theme", "accent"],
  font: ["theme", "font"],
  corners: ["theme", "corners"],
  instructions: ["instructions"],
};

/** The path of each list in the manifest. */
const LIST_PATH: Readonly<Record<AppList, readonly string[]>> = { shapes: ["shapes"], operations: ["operations"], roles: ["access", "roles"], grants: ["access", "grants"], apps: ["needs", "apps"], upgrades: ["lifecycle", "upgrades"], components: ["components"], procedures: ["procedures"] };

/** This function tells if a field is the line of a power with a name that is not empty. */
const isPowerField = (field: string): field is `powers.${string}` => field.startsWith(POWER_PREFIX) && field.length > POWER_PREFIX.length;

/** This function tells if a value is the name of a single field. */
const isFieldName = (value: unknown): value is AppFieldName => typeof value === "string" && ((APP_FIELDS as readonly string[]).includes(value) || isPowerField(value));

/** This function gives the place of a single field: the keys from the root. */
const placeOf = (field: AppFieldName): readonly string[] => (isPowerField(field) ? ["needs", "powers", field.slice(POWER_PREFIX.length)] : FIELD_PLACE[field]);

/** This function tells if a field is a part of the theme. */
const isThemeField = (field: AppFieldName): boolean => (THEME_PARTS as readonly string[]).includes(field);

/** The fixed fields that a manifest can leave out. */
const OPTIONAL_FIELDS: ReadonlySet<AppFieldName> = new Set<AppFieldName>(["$schema", "install", "rights", "instructions", ...THEME_PARTS]);

/** This function tells if the value `null` of a field is an absent field. Only `keepDays` has the value `null`. */
const absentWhenNull = (field: AppFieldName): boolean => OPTIONAL_FIELDS.has(field) || isPowerField(field);

/** This function gives a deep copy of a JSON value. A manifest and each change are JSON values, so the copy is equal to the value. */
const copyJson = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

/** This function gives a copy of a manifest that the apply can change. The copy is deep, so the input stays the same. */
const copyOf = (manifest: AppManifest): Mutable => copyJson(manifest) as unknown as Mutable;

function listOf(doc: Mutable, list: AppList): unknown[] {
  switch (list) {
    case "shapes":
      return doc.shapes;
    case "operations":
      return doc.operations;
    case "roles":
      return doc.access.roles;
    case "grants":
      return doc.access.grants;
    case "apps":
      return doc.needs.apps;
    case "upgrades":
      return doc.lifecycle.upgrades;
    case "components":
    case "procedures":
      return doc[list] ?? [];
  }
}

/** This function tells if a manifest can leave out a list. Such a list has one item at least, so an empty list is an absent list. */
const isCodeList = (list: AppList): list is "components" | "procedures" => list === "components" || list === "procedures";

/** This function puts a list with a new number of items into the manifest. A code list with no item goes out. */
function keepList(doc: Mutable, list: AppList, items: unknown[]): void {
  if (!isCodeList(list)) return; // Each other list is always there, and the change is in it already.
  if (items.length === 0) delete doc[list];
  else doc[list] = items as Item[];
}

/** This function gives the object that holds a single field. */
function holderOf(doc: AppManifest | Mutable, field: AppFieldName): unknown {
  return placeOf(field)
    .slice(0, -1)
    .reduce<unknown>((value, key) => fieldOf(value, key), doc);
}

/** This function gives the value of a single field. An absent field gives `null`. Only an own key of the holder counts. */
function singleField(doc: AppManifest | Mutable, field: AppFieldName): unknown {
  const holder = holderOf(doc, field);
  const key = placeOf(field).at(-1)!;
  return isItem(holder) && Object.hasOwn(holder, key) ? (holder[key] ?? null) : null;
}

/** This function gives the names of the power lines of a manifest: the known powers in their order, then the other lines. */
function powerLines(doc: AppManifest | Mutable): string[] {
  const powers = fieldOf(fieldOf(doc, "needs"), "powers");
  const names = isItem(powers) ? Object.keys(powers) : [];
  return [...POWER_NAMES.filter((name) => names.includes(name)), ...names.filter((name) => !(POWER_NAMES as readonly string[]).includes(name)).sort()];
}

/** This function gives each place in a manifest that points at a name of a list. `rename` changes them. */
function referencesOf(doc: Mutable, list: RenamedList): { readonly get: () => unknown; readonly set: (name: string) => void }[] {
  const out: { get: () => unknown; set: (name: string) => void }[] = [];
  const at = (holder: Item, key: string): void => {
    if (typeof holder[key] === "string") out.push({ get: () => holder[key], set: (name) => (holder[key] = name) });
  };
  const each = (names: unknown): void => {
    if (!Array.isArray(names)) return;
    names.forEach((_name, index) => {
      if (typeof names[index] === "string") out.push({ get: () => names[index], set: (name) => (names[index] = name) });
    });
  };
  // A line of a known power names shapes or operations. A line of an unknown power has no references.
  const lines = (names: "shapes" | "operations"): void => {
    for (const line of Object.keys(doc.needs.powers)) if (powerOf(line)?.names === names) each(doc.needs.powers[line]);
  };
  if (list === "shapes") {
    for (const shape of doc.shapes) for (const field of Array.isArray(shape["fields"]) ? (shape["fields"] as unknown[]) : []) if (isItem(field)) at(field, "to");
    for (const operation of doc.operations) {
      at(operation, "input");
      at(operation, "output");
      each(operation["reads"]);
      each(operation["writes"]);
    }
    for (const upgrade of doc.lifecycle.upgrades) at(upgrade, "shape");
    lines("shapes");
  } else if (list === "operations") {
    for (const grant of doc.access.grants) each(grant["operations"]);
    at(doc.lifecycle, "install");
    for (const upgrade of doc.lifecycle.upgrades) at(upgrade, "step");
    lines("operations");
    // The name of a procedure is the name of its operation, and a component names the procedures of its data and its events.
    for (const procedure of doc.procedures ?? []) at(procedure, "name");
    for (const component of doc.components ?? []) {
      at(component, "data");
      const events = component["on"];
      if (isItem(events)) for (const event of Object.keys(events)) at(events, event);
    }
  } else {
    for (const grant of doc.access.grants) at(grant, "role");
  }
  return out;
}

/** A copy of a manifest that the changes go into, with the keys of each list that a change has read. */
type Draft = { readonly doc: Mutable; readonly keys: Map<AppList, (string | undefined)[]> };

/** This function gives a new copy of a manifest for the apply, with no keys yet. */
const draftOf = (manifest: AppManifest): Draft => ({ doc: copyOf(manifest), keys: new Map() });

/**
 * This function gives the keys of a list, in the order of its items. The first read of a list makes them.
 * A change of the list also changes its keys, so a change does not make the key of each item again.
 */
function keysOf(draft: Draft, list: AppList): (string | undefined)[] {
  const known = draft.keys.get(list);
  if (known !== undefined) return known;
  const keys = listOf(draft.doc, list).map((item) => keyOf(list, item));
  draft.keys.set(list, keys);
  return keys;
}

/** This function applies one change to the copy, or gives the words of the reason that it does not fit. */
function applyOne(draft: Draft, change: AppChange): string | undefined {
  const { doc } = draft;
  switch (change.op) {
    case "set": {
      if (!sameValue(singleField(doc, change.field), change.before)) return `the field ${change.field} is not ${JSON.stringify(change.before)} now`;
      // The first part of a theme makes the theme, and the last part removes it, because a theme has one part at least.
      if (isThemeField(change.field)) doc.theme ??= {};
      const holder = holderOf(doc, change.field) as Item;
      if (!isItem(holder)) return `the manifest has no place for the field ${change.field}`;
      const key = placeOf(change.field).at(-1)!;
      if (change.after === null && absentWhenNull(change.field)) delete holder[key];
      // A define makes an own key also for a name such as `__proto__`, so the key never changes the prototype.
      else Object.defineProperty(holder, key, { value: copyJson(change.after), enumerable: true, writable: true, configurable: true });
      if (isThemeField(change.field) && Object.keys(holder).length === 0) delete doc.theme;
      return undefined;
    }
    case "add": {
      const items = listOf(doc, change.list);
      const key = keyOf(change.list, change.item);
      if (key === undefined) return `the ${ITEM_WORDS[change.list]} has no key`;
      const keys = keysOf(draft, change.list);
      if (keys.includes(key)) return `the ${ITEM_WORDS[change.list]} "${key}" exists already`;
      const before = change.after === null ? -1 : keys.indexOf(change.after);
      if (change.after !== null && before < 0) return `the ${ITEM_WORDS[change.list]} "${change.after}" is not there to come before it`;
      items.splice(before + 1, 0, copyJson(change.item));
      keys.splice(before + 1, 0, key);
      keepList(doc, change.list, items);
      return undefined;
    }
    case "remove": {
      const items = listOf(doc, change.list);
      const key = keyOf(change.list, change.item);
      const keys = keysOf(draft, change.list);
      const index = key === undefined ? -1 : keys.indexOf(key);
      if (index < 0) return `the ${ITEM_WORDS[change.list]} "${key ?? "?"}" is not there`;
      // The inverse adds the item back by its key. With the key two times, the add does not fit.
      if (keys.includes(key, index + 1)) return `the ${ITEM_WORDS[change.list]} "${key}" comes two times`;
      if (!sameValue(items[index], change.item)) return `the ${ITEM_WORDS[change.list]} "${key}" changed`;
      const before = index === 0 ? null : keys[index - 1];
      // The inverse puts the item after the key `after`. An item before it with no key gives no place, and `null` is the start of the list.
      if (before === undefined) return `the item before the ${ITEM_WORDS[change.list]} "${key}" has no key`;
      if (before !== change.after) return `the ${ITEM_WORDS[change.list]} "${key}" moved`;
      items.splice(index, 1);
      keys.splice(index, 1);
      keepList(doc, change.list, items);
      return undefined;
    }
    case "edit": {
      const items = listOf(doc, change.list);
      if (keyOf(change.list, change.before) !== change.key || keyOf(change.list, change.after) !== change.key) return `an edit keeps the key "${change.key}". A rename changes it`;
      const index = keysOf(draft, change.list).indexOf(change.key);
      if (index < 0) return `the ${ITEM_WORDS[change.list]} "${change.key}" is not there`;
      if (!sameValue(items[index], change.before)) return `the ${ITEM_WORDS[change.list]} "${change.key}" changed`;
      items[index] = copyJson(change.after);
      return undefined;
    }
    case "rename": {
      const items = listOf(doc, change.list) as Item[];
      const keys = keysOf(draft, change.list);
      const index = keys.indexOf(change.from);
      const item = items[index];
      if (item === undefined) return `the ${ITEM_WORDS[change.list]} "${change.from}" is not there`;
      if (keys.includes(change.from, index + 1)) return `the ${ITEM_WORDS[change.list]} "${change.from}" comes two times`;
      if (change.from === change.to) return `the new name is the old name`;
      if (keys.includes(change.to)) return `the ${ITEM_WORDS[change.list]} "${change.to}" exists already`;
      const references = referencesOf(doc, change.list);
      // A reference to the new name points at nothing now. After the rename it is not possible to tell it from a renamed one.
      if (references.some((reference) => reference.get() === change.to)) return `the manifest points at "${change.to}" already`;
      item["name"] = change.to;
      for (const reference of references) if (reference.get() === change.from) reference.set(change.to);
      // A reference can be the key of an item of a different list, for example the role of a grant. The next change makes the keys again.
      draft.keys.clear();
      return undefined;
    }
  }
}

/** This function gives the problem of a list of changes that is too long or too large. */
const tooLarge = (message: string): Result<never, readonly AppChangeProblem[]> => err([{ pointer: "/changes", message }]);

/** This function gives the words of the size limit that a list of changes passes, or undefined for a list in the limits. */
function sizeOfChanges(changes: readonly AppChange[]): string | undefined {
  if (changes.filter((change) => fieldOf(change, "op") === "rename").length > APP_CHANGE_LIMIT) return `The list has too many renames. The limit is ${APP_CHANGE_LIMIT}.`;
  const limit = 2 * APP_VALUE_LIMIT;
  return moreValuesThan(limit, changes.flatMap((change) => ["item", "before", "after"].map((key) => fieldOf(change, key)))) ? `The changes have more than ${limit} values.` : undefined;
}

/**
 * This function applies the changes in order. The first change that does not fit stops the apply, with its problem.
 * It refuses more than `APP_CHANGE_LIMIT` changes, with a problem at `/changes`. `APP_CHANGES.apply` also accepts a longer diff.
 */
export function applyAppChanges(manifest: AppManifest, changes: readonly AppChange[]): Result<AppManifest, readonly AppChangeProblem[]> {
  return changes.length > APP_CHANGE_LIMIT ? tooLarge(`The list has ${changes.length} changes. The limit is ${APP_CHANGE_LIMIT}.`) : applyAll(manifest, changes);
}

/**
 * This function applies a list of changes of each length. The versions of a manifest need it: the diff of two manifests that
 * `readAppDoc` accepts can have more changes than `APP_CHANGE_LIMIT`. Its two limits do not refuse such a diff at any time:
 *
 * - No more than `APP_CHANGE_LIMIT` renames, because each rename reads each reference. A diff has no rename.
 * - No more values than two manifests have. A diff holds each item of the two manifests one time or less.
 */
function applyAll(manifest: AppManifest, changes: readonly AppChange[]): Result<AppManifest, readonly AppChangeProblem[]> {
  const large = sizeOfChanges(changes);
  if (large !== undefined) return tooLarge(large);
  if (jsonText(manifest) === undefined) return err([{ pointer: "", message: NOT_JSON }]);
  const draft = draftOf(manifest);
  for (const [index, value] of changes.entries()) {
    const read = readAppChange(value);
    if (read.tag === "err") return err([{ pointer: `/changes/${index}${pointerText(read.error.path)}`, message: `The change ${index + 1} is not a change of an app: ${decodeErrorText(read.error)}.` }]);
    const change = read.value;
    const problem = applyOne(draft, change);
    if (problem !== undefined) return err([{ pointer: `/changes/${index}`, message: `The change ${index + 1} does not fit: ${problem}.` }]);
  }
  return ok(draft.doc as unknown as AppManifest);
}

/**
 * This function tells, for each list of changes, if `applyAppChanges` accepts it for this manifest. It gives no new manifest.
 * It makes one copy of the manifest for all the lists: it applies each list to the copy, and then it applies the inverse.
 * Thus the check of a proposal with many changes does not copy the manifest for each change.
 */
export function appChangesFit(manifest: AppManifest, lists: readonly (readonly AppChange[])[]): boolean[] {
  // The size limits of an apply count the values of one list. When all the changes together are in the limits, each list is also in them.
  const all = [...new Set(lists.flat())];
  if (jsonText(manifest) === undefined || sizeOfChanges(all) !== undefined) return lists.map((list) => applyAppChanges(manifest, list).tag === "ok");
  const read = new Map(all.map((change) => [change, readAppChange(change)] as const));
  let draft = draftOf(manifest);
  return lists.map((list) => {
    if (list.length > APP_CHANGE_LIMIT) return false;
    const done: AppChange[] = [];
    const fits = list.every((one) => {
      const change = read.get(one)!;
      if (change.tag === "err" || applyOne(draft, change.value) !== undefined) return false;
      done.push(change.value);
      return true;
    });
    // The inverse of a change that fits also fits. A new copy is the safe answer if it does not.
    if (!inverseOf(done).every((change) => applyOne(draft, change) === undefined)) draft = draftOf(manifest);
    return fits;
  });
}

/** This function gives the change that undoes a change. */
export function inverseOfChange(change: AppChange): AppChange {
  switch (change.op) {
    case "set":
      return { op: "set", field: change.field, before: change.after, after: change.before };
    case "add":
      return { op: "remove", list: change.list, after: change.after, item: change.item };
    case "remove":
      return { op: "add", list: change.list, after: change.after, item: change.item };
    case "edit":
      return { op: "edit", list: change.list, key: change.key, before: change.after, after: change.before };
    case "rename":
      return { op: "rename", list: change.list, from: change.to, to: change.from };
  }
}

/** This function gives the changes that undo a list of changes: the inverse of each one, the last one first. */
export const inverseOf = (changes: readonly AppChange[]): AppChange[] => [...changes].reverse().map(inverseOfChange);

/** This function gives the changes of one list: the removes from the end, the edits, then the adds from the start. */
function listChanges(list: AppList, a: readonly unknown[], b: readonly unknown[]): AppChange[] {
  const keysA = a.map((item) => keyOf(list, item)!);
  const keysB = b.map((item) => keyOf(list, item)!);
  const kept = commonKeys(keysA, keysB);
  const changes: AppChange[] = [];
  // A remove from the end keeps the item before each removed item in its place, so `after` is the key before it in `a`.
  for (let index = a.length - 1; index >= 0; index--) {
    if (!kept.has(keysA[index]!)) changes.push({ op: "remove", list, after: index === 0 ? null : keysA[index - 1]!, item: a[index] });
  }
  const byKey = new Map(b.map((item, index) => [keysB[index]!, item] as const));
  for (const [index, key] of keysA.entries()) {
    const after = byKey.get(key);
    if (kept.has(key) && !sameValue(a[index], after)) changes.push({ op: "edit", list, key, before: a[index], after });
  }
  // An add from the start puts each item after the item before it in `b`, which is there already.
  for (const [index, key] of keysB.entries()) if (!kept.has(key)) changes.push({ op: "add", list, after: index === 0 ? null : keysB[index - 1]!, item: b[index] });
  return changes;
}

/** The words of a value that is not JSON. */
const NOT_JSON = "The value is not JSON: it has a bigint, a cycle or a function.";

/**
 * This function gives the first part of a manifest that the diff cannot use, or undefined. The diff needs these four rules:
 *
 * - Each item of a list has a key, and each key comes one time in its list.
 * - No power line has the value `null`, because a `set` to `null` removes the line.
 * - No code list is empty, because a remove of the last item removes the list.
 * - A theme has one part at least, and only the known parts, because the diff has one field for each part.
 */
function diffProblem(manifest: AppManifest): AppProblem | undefined {
  const doc = manifest as unknown as Mutable;
  for (const list of APP_LISTS) {
    if (isCodeList(list) && doc[list]?.length === 0) return problemAt("code-form", [list], "The list is empty. Remove the list to show that the app has no item of it.");
    const keys = listOf(doc, list).map((item) => keyOf(list, item));
    const missing = keys.indexOf(undefined);
    if (missing >= 0) return problemAt("schema", [...LIST_PATH[list], missing], "This item has no key of its list.");
    const seen = new Set<string | undefined>();
    const twice = keys.findIndex((key) => seen.size === seen.add(key).size);
    if (twice >= 0) return problemAt("duplicate", [...LIST_PATH[list], twice], "The key of this item comes two times in its list.");
  }
  const theme: unknown = doc.theme;
  if (theme !== undefined && (!isItem(theme) || Object.keys(theme).length === 0 || Object.keys(theme).some((part) => !(THEME_PARTS as readonly string[]).includes(part) || theme[part] === null))) {
    return problemAt("schema", ["theme"], `A theme has one or more of these parts: ${THEME_PARTS.join(", ")}. Remove the theme to keep the style of the host.`);
  }
  const powers = doc.needs.powers;
  const empty = Object.keys(powers).find((line) => powers[line] === null);
  if (empty !== undefined) return problemAt("unknown-power", ["needs", "powers", empty], "The line of this power is null. Remove the line to show that the app does not use the power.");
  return undefined;
}

/**
 * This function gives the changes from the manifest `a` to the manifest `b`: the fixed fields, the power lines, then each list.
 * It gives no rename: a rename in `b` is a remove and an add.
 *
 * The two manifests are JSON values, each list has each key one time, no power line is `null` and no code list is empty. `readAppDoc` gives such a manifest.
 * Another manifest causes an `AppsError` with the code `INVALID_MANIFEST` and the problem.
 */
export function diffApps(a: AppManifest, b: AppManifest): AppChange[] {
  for (const [side, manifest] of [["first", a], ["second", b]] as const) {
    if (jsonText(manifest) === undefined) throw new AppsError("INVALID_MANIFEST", `The ${side} manifest has no diff. ${NOT_JSON}`);
    const problem = diffProblem(manifest);
    if (problem !== undefined) throw new AppsError("INVALID_MANIFEST", `The ${side} manifest has no diff. At "${problem.pointer}": ${problem.message}`, [problem]);
  }
  const changes: AppChange[] = [];
  const lines = [...new Set([...powerLines(a), ...powerLines(b)])].map((line): AppFieldName => `powers.${line}`);
  for (const field of [...APP_FIELDS, ...lines]) {
    const before = singleField(a, field);
    const after = singleField(b, field);
    if (!sameValue(before, after)) changes.push({ op: "set", field, before, after });
  }
  for (const list of APP_LISTS) changes.push(...listChanges(list, listOf(a as unknown as Mutable, list), listOf(b as unknown as Mutable, list)));
  return changes;
}

/** The manifest before version 1. Version 1 holds the changes from it. */
export function emptyApp(): AppManifest {
  return {
    format: APP_FORMAT,
    identity: { name: "", title: "", owner: "", version: "0.0.0" },
    shapes: [],
    operations: [],
    access: { roles: [], grants: [] },
    needs: { powers: {}, apps: [] },
    history: { keepDays: null },
    lifecycle: { upgrades: [], remove: "archive" },
  };
}

/**
 * This function reads a manifest from data. It gives a problem, not an error. It refuses only these values:
 *
 * - a value that is not JSON, for example with a `bigint` or a cycle
 * - a list with more items than `APP_LIST_LIMIT`, also a list in an item, for example `reads`, or more power lines than the limit
 * - a manifest with more than `APP_VALUE_LIMIT` values
 * - a value that does not have the form of `app/1`
 * - a list with an item with no key or with a key two times, and a power line with the value `null`
 *
 * The other problems of `checkApp` stay for a later check, because a version in the middle of a history can have them.
 */
export function readAppDoc(data: unknown): Result<AppManifest, readonly AppChangeProblem[]> {
  if (jsonText(data) === undefined) return err([{ pointer: "", message: NOT_JSON }]);
  // The size comes before the checks, because their time and the count of their problems grow with the count of the values.
  // The version of a shape has a limit in the schema, and a shape gives one `missing-upgrade` problem, so a high version costs no more.
  const large = sizeProblem(data);
  if (large !== undefined) return err([large]);
  // The empty manifest has no name and no title, so the schema refuses it. It is the start of each history.
  if (sameValue(data, emptyApp())) return ok(emptyApp());
  // The source `saved` keeps the check away from the schemas of the components: only the form counts here.
  const checked = checkApp(data, { source: "saved" });
  const form = checked.problems.filter((problem) => problem.code === "schema" || problem.code === "code-form");
  if (form.length > 0) return err(form.map(({ pointer, message }) => ({ pointer, message })));
  const problem = diffProblem(data as AppManifest);
  if (problem !== undefined) return err([{ pointer: problem.pointer, message: problem.message }]);
  return ok(data as AppManifest);
}

/**
 * This function gives the JSON Pointer of the part of a manifest that a change gives: a single field, or an item of a list.
 * `manifest` is the manifest after the changes. A remove, and an item that is not in the manifest, have no pointer.
 */
export function appChangePointer(manifest: AppManifest, change: AppChange): string | undefined {
  if (change.op === "set") return pointerText(placeOf(change.field));
  if (change.op === "remove") return undefined;
  const key = change.op === "add" ? keyOf(change.list, change.item) : change.op === "edit" ? change.key : change.to;
  const index = key === undefined ? -1 : listOf(manifest as unknown as Mutable, change.list).findIndex((item) => keyOf(change.list, item) === key);
  return index < 0 ? undefined : pointerText([...LIST_PATH[change.list], index]);
}

/** This function gives the name of an item for a person: its key, in quotes. */
const named = (list: AppList, item: unknown): string => `the ${ITEM_WORDS[list]} "${keyOf(list, item) ?? "?"}"`;

/**
 * This function gives the words of one change for a person. `before` is the manifest that the change applies to.
 * With no manifest, the words use the value that the change holds. For a change that fits, the two give the same words.
 */
export function appChangeText(change: AppChange, before?: AppManifest): string {
  switch (change.op) {
    case "set": {
      const was = before === undefined ? change.before : singleField(before, change.field);
      // The empty manifest has empty texts. For a person, an empty text and an absent value are both nothing.
      const text = (value: unknown): string => (value === null || value === "" ? "nothing" : JSON.stringify(value));
      const what = isPowerField(change.field) ? `the line of the power ${change.field.slice(POWER_PREFIX.length)}` : `the ${change.field}`;
      return `Set ${what} from ${text(was)} to ${text(change.after)}.`;
    }
    case "add":
      return `Add ${named(change.list, change.item)}.`;
    case "remove":
      return `Remove ${named(change.list, change.item)}.`;
    case "edit":
      return `Change ${named(change.list, change.after)}.`;
    case "rename":
      return `Rename the ${ITEM_WORDS[change.list]} "${change.from}" to "${change.to}", and each reference to it.`;
  }
}

/** This function gives the words of one problem for a person. */
export const appChangeProblemText = (problem: AppChangeProblem): string => (problem.pointer === "" ? problem.message : `${problem.pointer}: ${problem.message}`);

/** This decoder gives a text. An empty text is a text. */
const decodeString: Decoder<string> = decoderOf((value) => (typeof value === "string" ? value : undefined), "text");

/** This decoder gives the key of the item before an item, or `null` for the start of the list. */
const decodeKeyOrNull: Decoder<string | null> = decoderOf((value) => (value === null || typeof value === "string" ? value : undefined), "key or null");

/** This decoder gives a value that is present and that is JSON. `null` is a value. */
const decodeJson: Decoder<unknown> = (value) => (value !== undefined && jsonText(value) !== undefined ? ok(value) : err({ path: [], expected: "JSON value", found: kindOf(value) }));

/** This decoder gives the name of a single field. */
const decodeField: Decoder<AppFieldName> = decoderOf((value) => (isFieldName(value) ? value : undefined), "field of a manifest");

/** The decoders of the fields of each op. */
const OP_FIELDS: Readonly<Record<AppChange["op"], Decoder<Readonly<Record<string, unknown>>>>> = {
  set: decodeFields({ field: decodeField, before: decodeJson, after: decodeJson }),
  add: decodeFields({ list: decodeOneOf(APP_LISTS, "list of a manifest"), after: decodeKeyOrNull, item: decodeJson }),
  remove: decodeFields({ list: decodeOneOf(APP_LISTS, "list of a manifest"), after: decodeKeyOrNull, item: decodeJson }),
  edit: decodeFields({ list: decodeOneOf(APP_LISTS, "list of a manifest"), key: decodeString, before: decodeJson, after: decodeJson }),
  rename: decodeFields({ list: decodeOneOf(RENAMED_LISTS, "list of names"), from: decodeString, to: decoderOf((value) => (typeof value === "string" && value !== "" ? value : undefined), "name") }),
};

/** This decoder gives the op of a change. */
const decodeOp = decodeFields({ op: decodeOneOf(APP_CHANGE_OPS, "op of a change") });

/**
 * This function reads a change from data: a known op, with the fields of that op. It does not apply the change.
 * A bad value gives the path of the first bad field, for example `["list"]`. The change has only the fields of its op.
 */
export function readAppChange(value: unknown): Result<AppChange, DecodeError> {
  const op = decodeOp(value);
  if (op.tag === "err") return op;
  const fields = OP_FIELDS[op.value.op](value);
  return fields.tag === "err" ? fields : ok({ op: op.value.op, ...fields.value } as AppChange);
}

/** This function gives the words of the error of a decoder: the bad field, the expected value and the found kind. */
const decodeErrorText = (error: DecodeError): string => `the value at "${pointerText(error.path)}" is ${error.found}, and the change needs a ${error.expected} there`;

/** This function tells if a value has the form of a change: a known op, with the fields of that op. It does not apply the change. */
export const isAppChange = (value: unknown): value is AppChange => readAppChange(value).tag === "ok";

/** The change algebra of an app manifest, for the entry `/versions` of coeval. */
export const APP_CHANGES: ChangeAlgebra<AppManifest, AppChange, AppChangeProblem> = {
  empty: emptyApp,
  diff: diffApps,
  apply: applyAll,
  read: readAppDoc,
  changeText: appChangeText,
  problemText: appChangeProblemText,
  isChange: isAppChange,
};
