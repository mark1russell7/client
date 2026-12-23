/**
 * The links between the changes of one proposal of an app: what a person keeps or drops together. The module has no I/O.
 *
 * - A change needs another change of the same proposal when its item names the item that the other change adds. For example, a view needs its table.
 *   The two changes of a view, its shape and the operation that gives it, need each other.
 * - The line of a power needs the shapes or the operations that it names. A procedure needs the operation with its name, and a component needs the procedures of its data and its events.
 * - A grant does not need its operations. A person can drop a view and keep the roles: `withoutDropped` takes the dropped operations out of the kept grants.
 *   This step takes a right away. It does not give one.
 * - An add names the item before it. When the person drops that item, `anchored` puts the add after the nearest item before it that stays.
 * - A new app needs its identity. `neededByAll` gives the changes of the identity, because each other change needs them.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { appItemKey, type AppChange } from "../changes.js";
import { powerOf } from "../powers.js";
import type { AppManifest } from "../types.js";

/** The lists whose items other changes point at. */
const TARGETS = ["shapes", "operations", "roles", "procedures"] as const;

/** The names that a change points at, by the list that has the item. */
type Pointed = Partial<Readonly<Record<(typeof TARGETS)[number], readonly string[]>>>;

/** This function gives the key of the item that a change adds to a list, or undefined for another change. */
const addedKey = (change: AppChange, list: string): string | undefined => (change.op === "add" && change.list === list ? appItemKey(change.list, change.item) : undefined);

/** This function gives the texts of a value: the value itself, or the texts of a list. */
const textsOf = (value: unknown): string[] => [value].flat().filter((one): one is string => typeof one === "string");

/** This function gives the names that the new value of a change points at. The operations of a grant are not in the answer. */
function pointedOf(change: AppChange): Pointed {
  if (change.op === "set") {
    if (change.field === "install") return { operations: textsOf(change.after) };
    const names = change.field.startsWith("powers.") ? powerOf(change.field.slice("powers.".length))?.names : undefined;
    return names === undefined ? {} : { [names]: textsOf(change.after) };
  }
  const item = change.op === "add" ? change.item : change.op === "edit" ? change.after : undefined;
  if (!isRecord(item) || change.op === "rename") return {};
  switch (change.list) {
    case "shapes":
      return { shapes: [item["fields"]].flat().flatMap((field) => (isRecord(field) ? textsOf(field["to"]) : [])) };
    case "operations":
      return { shapes: [item["input"], item["output"], item["reads"], item["writes"]].flatMap(textsOf) };
    case "grants":
      return { roles: textsOf(item["role"]) };
    case "upgrades":
      return { shapes: textsOf(item["shape"]), operations: textsOf(item["step"]) };
    case "procedures":
      return { operations: textsOf(item["name"]) };
    case "components":
      return { procedures: [...textsOf(item["data"]), ...(isRecord(item["on"]) ? Object.values(item["on"]).flatMap(textsOf) : [])] };
    default:
      return {};
  }
}

/** This function tells if a change adds a view: a shape that is not stored. */
const addsView = (change: AppChange): boolean => change.op === "add" && change.list === "shapes" && isRecord(change.item) && change.item["stored"] !== true;

/** The single fields that a new app always has. */
const IDENTITY: ReadonlySet<string> = new Set(["name", "title", "owner", "version"]);

/** This function gives the positions of the changes that each other change needs: the identity of a new app. An app with a name has none. */
export function neededByAll(changes: readonly AppChange[], head: AppManifest): number[] {
  return head.identity.name === "" ? changes.flatMap((change, at) => (change.op === "set" && IDENTITY.has(change.field) ? [at] : [])) : [];
}

/**
 * This function gives, for each change, the positions of all the changes that it needs, in order and with no position of its own.
 * A person who keeps a change keeps these changes too. A person who drops one of them also drops the change.
 */
export function changeNeeds(changes: readonly AppChange[], head: AppManifest): number[][] {
  const adds = new Map<string, number>();
  for (const [at, change] of changes.entries()) {
    for (const list of TARGETS) {
      const key = addedKey(change, list);
      if (key !== undefined) adds.set(`${list}/${key}`, at);
    }
  }
  const all = neededByAll(changes, head);
  const direct = changes.map((change) => {
    const pointed = pointedOf(change);
    return new Set([...all, ...TARGETS.flatMap((list) => (pointed[list] ?? []).flatMap((name) => adds.get(`${list}/${name}`) ?? []))]);
  });
  // A view is its shape and the operation that gives it. One of the two alone is of no use.
  for (const [at, change] of changes.entries()) {
    if (change.op !== "add" || change.list !== "operations" || !isRecord(change.item)) continue;
    const shape = adds.get(`shapes/${textsOf(change.item["output"])[0] ?? ""}`);
    if (shape !== undefined && addsView(changes[shape]!)) direct[shape]!.add(at);
  }
  return changes.map((_change, start) => {
    // A set gives the items that the loop adds to it, so the loop walks each link one time.
    const found = new Set([start]);
    for (const at of found) for (const next of direct[at]!) found.add(next);
    found.delete(start);
    return [...found].sort((a, b) => a - b);
  });
}

/**
 * This function gives an add a new place when the item before it is dropped: after the nearest earlier item that stays.
 *
 * @param changes - The changes of the proposal.
 * @param keep - The positions of the changes that the person keeps.
 */
export function anchored(changes: readonly AppChange[], keep: ReadonlySet<number>): AppChange[] {
  const dropped = new Map<string, string | null>();
  for (const [at, change] of changes.entries()) if (change.op === "add" && !keep.has(at)) dropped.set(`${change.list}/${appItemKey(change.list, change.item) ?? ""}`, change.after);
  return changes.map((change, at) => {
    if (change.op !== "add" || !keep.has(at)) return change;
    let { after } = change;
    // Each step goes to an earlier item of the list. The set stops a bad document that has a circle.
    const seen = new Set<string>();
    while (after !== null && !seen.has(after) && dropped.has(`${change.list}/${after}`)) {
      seen.add(after);
      after = dropped.get(`${change.list}/${after}`)!;
    }
    return after === change.after ? change : { ...change, after };
  });
}

/** This function gives the changes that a person keeps, in their order, each add after an item that stays. */
export const keptOf = (changes: readonly AppChange[], keep: ReadonlySet<number>): AppChange[] => anchored(changes, keep).filter((_change, at) => keep.has(at));

/**
 * This function takes the operations of the dropped changes out of the grants of a manifest. A grant with no operation left goes away.
 * An operation that the manifest still has stays in each grant.
 */
export function withoutDropped(manifest: AppManifest, changes: readonly AppChange[], keep: ReadonlySet<number>): AppManifest {
  const here = new Set(manifest.operations.map((operation) => operation.name));
  const gone = new Set(changes.flatMap((change, at) => (keep.has(at) ? [] : (addedKey(change, "operations") ?? []))).filter((name) => !here.has(name)));
  if (!manifest.access.grants.some((grant) => grant.operations.some((name) => gone.has(name)))) return manifest;
  const grants = manifest.access.grants.map((grant) => ({ ...grant, operations: grant.operations.filter((name) => !gone.has(name)) })).filter((grant) => grant.operations.length > 0);
  return { ...manifest, access: { ...manifest.access, grants } };
}
