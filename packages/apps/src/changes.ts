/**
 * The change algebra of an `app/1` manifest: typed changes with an apply, an inverse and a diff.
 *
 * - The entry `/versions` of `@mark1russell7/coeval` takes `APP_CHANGES` as its algebra. Thus the versions and the proposals of an app use the one core.
 * - Each change holds the value before it and the value after it. Thus `inverseOf` needs no manifest, and an apply refuses a change that does not fit.
 * - A change of a list finds its item by its key, not by its index. A shape, an operation, a role and an app have the name as key.
 *   A grant has its role, and an upgrade has its shape and its version. An add and a remove name the key of the item before it.
 *   A change thus also applies to a version that has other changes in other items.
 * - Each line of the powers and the list of the rights is a single field. A `set` changes the whole line. The value `null` is an absent line.
 * - A rename of a shape, an operation or a role also renames each reference to it. A rename to a name that the manifest uses already does not fit.
 * - The laws (`changes.test.ts`): `apply(apply(m, cs), inverseOf(cs))` gives `m`, and `apply(a, diff(a, b))` gives `b`.
 */

import type { ChangeAlgebra } from "@mark1russell7/coeval/versions";
import { err, ok, type Result } from "@mark1russell7/optional";
import { fieldOf, isRecord } from "@mark1russell7/optional/read";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import { checkApp } from "./check.js";
import { POWER_NAMES, powerOf } from "./powers.js";
import { APP_FORMAT, type AppManifest } from "./types.js";

/** The lists of a manifest that a change can change. */
export type AppList = "shapes" | "operations" | "roles" | "grants" | "apps" | "upgrades";

/** The lists in a fixed order. */
export const APP_LISTS: readonly AppList[] = ["shapes", "operations", "roles", "grants", "apps", "upgrades"];

/** The fixed single fields of a manifest that a change can set. */
export type AppFixedField = "name" | "title" | "owner" | "version" | "keepDays" | "install" | "remove" | "rights";

/** The fixed single fields in a fixed order. */
export const APP_FIELDS: readonly AppFixedField[] = ["name", "title", "owner", "version", "keepDays", "install", "remove", "rights"];

/** A single field of a manifest that a change can set: a fixed field, or the line of a power, for example `powers.pages`. */
export type AppFieldName = AppFixedField | `powers.${string}`;

/** The lists whose items have a name that other parts of the manifest point at. */
export type RenamedList = "shapes" | "operations" | "roles";

/** The lists of a rename, in a fixed order. */
export const RENAMED_LISTS: readonly RenamedList[] = ["shapes", "operations", "roles"];

/**
 * A change of an app manifest.
 *
 * - `set`: a single field gets a new value. `null` is an absent `install`, an absent `rights`, an absent line of a power, and the value `null` of `keepDays`.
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
};

const isItem = (value: unknown): value is Item => isRecord(value);

/** The prefix of the field of a power line. */
const POWER_PREFIX = "powers.";

/** This function tells if two JSON values are equal. The order of the keys of an object does not count. */
export const sameValue = (a: unknown, b: unknown): boolean => canonicalJson(a ?? null) === canonicalJson(b ?? null);

/** This function gives the key of an item of a list, or undefined for an item that has no key of that list. */
export function keyOf(list: AppList, item: unknown): string | undefined {
  if (!isItem(item)) return undefined;
  if (list === "grants") return typeof item["role"] === "string" ? item["role"] : undefined;
  if (list === "upgrades") return typeof item["shape"] === "string" && typeof item["from"] === "number" ? `${item["shape"]}@${item["from"]}` : undefined;
  return typeof item["name"] === "string" ? item["name"] : undefined;
}

/** The words of a list for a person, in the singular. */
const ITEM_WORDS: Readonly<Record<AppList, string>> = { shapes: "table or shape", operations: "operation", roles: "role", grants: "grant of the role", apps: "needed app", upgrades: "upgrade step" };

/** The place of each fixed field in the manifest: the keys from the root. */
const FIELD_PLACE: Readonly<Record<AppFixedField, readonly string[]>> = {
  name: ["identity", "name"],
  title: ["identity", "title"],
  owner: ["identity", "owner"],
  version: ["identity", "version"],
  keepDays: ["history", "keepDays"],
  install: ["lifecycle", "install"],
  remove: ["lifecycle", "remove"],
  rights: ["needs", "rights"],
};

/** The JSON Pointer of each list in the manifest. */
const LIST_POINTER: Readonly<Record<AppList, string>> = { shapes: "/shapes", operations: "/operations", roles: "/access/roles", grants: "/access/grants", apps: "/needs/apps", upgrades: "/lifecycle/upgrades" };

/** This function tells if a field is the line of a power with a name that is not empty. */
const isPowerField = (field: string): field is `powers.${string}` => field.startsWith(POWER_PREFIX) && field.length > POWER_PREFIX.length;

/** This function tells if a value is the name of a single field. */
const isFieldName = (value: unknown): value is AppFieldName => typeof value === "string" && ((APP_FIELDS as readonly string[]).includes(value) || isPowerField(value));

/** This function gives the place of a single field: the keys from the root. */
const placeOf = (field: AppFieldName): readonly string[] => (isPowerField(field) ? ["needs", "powers", field.slice(POWER_PREFIX.length)] : FIELD_PLACE[field]);

/** This function tells if the value `null` of a field is an absent field. Only `keepDays` has the value `null`. */
const absentWhenNull = (field: AppFieldName): boolean => field === "install" || field === "rights" || isPowerField(field);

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
  }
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
  } else {
    for (const grant of doc.access.grants) at(grant, "role");
  }
  return out;
}

/** This function applies one change to the copy, or gives the words of the reason that it does not fit. */
function applyOne(doc: Mutable, change: AppChange): string | undefined {
  switch (change.op) {
    case "set": {
      if (!sameValue(singleField(doc, change.field), change.before)) return `the field ${change.field} is not ${JSON.stringify(change.before)} now`;
      const holder = holderOf(doc, change.field) as Item;
      const key = placeOf(change.field).at(-1)!;
      if (change.after === null && absentWhenNull(change.field)) delete holder[key];
      // A define makes an own key also for a name such as `__proto__`, so the key never changes the prototype.
      else Object.defineProperty(holder, key, { value: copyJson(change.after), enumerable: true, writable: true, configurable: true });
      return undefined;
    }
    case "add": {
      const items = listOf(doc, change.list);
      const key = keyOf(change.list, change.item);
      if (key === undefined) return `the ${ITEM_WORDS[change.list]} has no key`;
      if (items.some((item) => keyOf(change.list, item) === key)) return `the ${ITEM_WORDS[change.list]} "${key}" exists already`;
      const before = change.after === null ? -1 : items.findIndex((item) => keyOf(change.list, item) === change.after);
      if (change.after !== null && before < 0) return `the ${ITEM_WORDS[change.list]} "${change.after}" is not there to come before it`;
      items.splice(before + 1, 0, copyJson(change.item));
      return undefined;
    }
    case "remove": {
      const items = listOf(doc, change.list);
      const key = keyOf(change.list, change.item);
      const index = items.findIndex((item) => keyOf(change.list, item) === key);
      if (key === undefined || index < 0) return `the ${ITEM_WORDS[change.list]} "${key ?? "?"}" is not there`;
      if (!sameValue(items[index], change.item)) return `the ${ITEM_WORDS[change.list]} "${key}" changed`;
      const before = index === 0 ? null : (keyOf(change.list, items[index - 1]) ?? null);
      if (before !== change.after) return `the ${ITEM_WORDS[change.list]} "${key}" moved`;
      items.splice(index, 1);
      return undefined;
    }
    case "edit": {
      const items = listOf(doc, change.list);
      if (keyOf(change.list, change.before) !== change.key || keyOf(change.list, change.after) !== change.key) return `an edit keeps the key "${change.key}". A rename changes it`;
      const index = items.findIndex((item) => keyOf(change.list, item) === change.key);
      if (index < 0) return `the ${ITEM_WORDS[change.list]} "${change.key}" is not there`;
      if (!sameValue(items[index], change.before)) return `the ${ITEM_WORDS[change.list]} "${change.key}" changed`;
      items[index] = copyJson(change.after);
      return undefined;
    }
    case "rename": {
      const items = listOf(doc, change.list) as Item[];
      const same = items.filter((one) => one["name"] === change.from);
      const item = same[0];
      if (item === undefined) return `the ${ITEM_WORDS[change.list]} "${change.from}" is not there`;
      if (same.length > 1) return `the ${ITEM_WORDS[change.list]} "${change.from}" comes two times`;
      if (change.from === change.to) return `the new name is the old name`;
      if (items.some((one) => one["name"] === change.to)) return `the ${ITEM_WORDS[change.list]} "${change.to}" exists already`;
      const references = referencesOf(doc, change.list);
      // A reference to the new name points at nothing now. After the rename it is not possible to tell it from a renamed one.
      if (references.some((reference) => reference.get() === change.to)) return `the manifest points at "${change.to}" already`;
      item["name"] = change.to;
      for (const reference of references) if (reference.get() === change.from) reference.set(change.to);
      return undefined;
    }
  }
}

/** This function applies the changes in order. The first change that does not fit stops the apply, with its problem. */
export function applyAppChanges(manifest: AppManifest, changes: readonly AppChange[]): Result<AppManifest, readonly AppChangeProblem[]> {
  const doc = copyOf(manifest);
  for (const [index, change] of changes.entries()) {
    if (!isAppChange(change)) return err([{ pointer: `/changes/${index}`, message: "This is not a change of an app." }]);
    const problem = applyOne(doc, change);
    if (problem !== undefined) return err([{ pointer: `/changes/${index}`, message: `The change ${index + 1} does not fit: ${problem}.` }]);
  }
  return ok(doc as unknown as AppManifest);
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

/** This function gives the longest list of keys that is in the two lists in the same order. */
function commonKeys(a: readonly string[], b: readonly string[]): Set<string> {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const kept = new Set<string>();
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      kept.add(a[i]!);
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  return kept;
}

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

/** This function gives the pointer of the first item with no key or with a key that comes two times, or undefined. The diff needs keys. */
function keysProblem(manifest: AppManifest): string | undefined {
  const doc = manifest as unknown as Mutable;
  for (const list of APP_LISTS) {
    const keys = listOf(doc, list).map((item) => keyOf(list, item));
    const missing = keys.indexOf(undefined);
    if (missing >= 0) return `${LIST_POINTER[list]}/${missing}`;
    const twice = keys.findIndex((key, index) => keys.indexOf(key) !== index);
    if (twice >= 0) return `${LIST_POINTER[list]}/${twice}`;
  }
  return undefined;
}

/**
 * This function gives the changes from the manifest `a` to the manifest `b`: the fixed fields, the power lines, then each list.
 * It gives no rename: a rename in `b` is a remove and an add. Each list of the two manifests has each key one time.
 */
export function diffApps(a: AppManifest, b: AppManifest): AppChange[] {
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
 * This function reads a manifest from data. It refuses only a value that does not have the form of `app/1`, or a list with a key two times.
 * The other problems of `checkApp` stay for a later check, because a version in the middle of a history can have them.
 */
export function readAppDoc(data: unknown): Result<AppManifest, readonly AppChangeProblem[]> {
  // The empty manifest has no name and no title, so the schema refuses it. It is the start of each history.
  if (sameValue(data, emptyApp())) return ok(emptyApp());
  const checked = checkApp(data);
  const form = checked.problems.filter((problem) => problem.code === "schema");
  if (form.length > 0) return err(form.map(({ pointer, message }) => ({ pointer, message })));
  const twice = keysProblem(data as AppManifest);
  if (twice !== undefined) return err([{ pointer: twice, message: "The key of this item comes two times in its list." }]);
  return ok(data as AppManifest);
}

/** This function gives the name of an item for a person: its key, in quotes. */
const named = (list: AppList, item: unknown): string => `the ${ITEM_WORDS[list]} "${keyOf(list, item) ?? "?"}"`;

/** This function gives the words of one change for a person. `before` is the manifest that the change applies to. */
export function appChangeText(change: AppChange, before: AppManifest): string {
  switch (change.op) {
    case "set": {
      const was = singleField(before, change.field);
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

const isKeyOrNull = (value: unknown): value is string | null => value === null || typeof value === "string";

/** This function tells if a value has the form of a change: a known op, with the fields of that op. It does not apply the change. */
export function isAppChange(value: unknown): value is AppChange {
  if (!isItem(value)) return false;
  const has = (key: string): boolean => Object.hasOwn(value, key);
  switch (value["op"]) {
    case "set":
      return isFieldName(value["field"]) && has("before") && has("after");
    case "add":
    case "remove":
      return (APP_LISTS as readonly unknown[]).includes(value["list"]) && isKeyOrNull(value["after"]) && has("item");
    case "edit":
      return (APP_LISTS as readonly unknown[]).includes(value["list"]) && typeof value["key"] === "string" && has("before") && has("after");
    case "rename":
      return (RENAMED_LISTS as readonly unknown[]).includes(value["list"]) && typeof value["from"] === "string" && typeof value["to"] === "string" && value["to"] !== "";
    default:
      return false;
  }
}

/** The change algebra of an app manifest, for the entry `/versions` of coeval. */
export const APP_CHANGES: ChangeAlgebra<AppManifest, AppChange, AppChangeProblem> = {
  empty: emptyApp,
  diff: diffApps,
  apply: applyAppChanges,
  read: readAppDoc,
  changeText: appChangeText,
  problemText: appChangeProblemText,
  isChange: isAppChange,
};
