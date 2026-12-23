/**
 * The import of a container of others: an event log, a group of series or a GraphQL service. An adapter reads the
 * definitions of its system into a `ContainerDraft`. This file compares the draft with the catalog, and it gives one typed
 * change with the records that are not the same.
 */

import { canonicalHash, canonicalJson } from "@mark1russell7/rigor-generators";
import type { SchemaChange } from "../catalog/change.js";
import { isLive, type Catalog, type Stamp } from "../catalog/records.js";
import { recordsIn, type ContainerRecord, type FieldKind, type FieldRecord, type SummaryStep, type TimeLimit, type ValueType } from "../catalog/shapes.js";
import { edited, made, partsOf, storedInNamespace, storedName } from "../catalog/step.js";

/** One field of a type, or one argument. */
export interface FieldDraft {
  /** The name in the system. It becomes the stored name, and the first name of the record. */
  readonly name: string;
  readonly value?: ValueType | undefined;
  /** The name of the type of the value, when it is a type of the draft. */
  readonly of?: string | undefined;
  readonly required?: boolean | undefined;
  /** The arguments of a field of a GraphQL type. */
  readonly arguments?: readonly FieldDraft[] | undefined;
}

/** One type of a container: a type of events, one series, or a type of a GraphQL schema. */
export interface TypeDraft {
  readonly name: string;
  readonly value?: ValueType | undefined;
  readonly fields: readonly FieldDraft[];
}

/** One operation of a GraphQL schema. */
export interface OperationDraft extends FieldDraft {
  readonly operation: NonNullable<FieldRecord["operation"]>;
}

/** The definitions of a system of others, before they are records of a catalog. */
export interface ContainerDraft {
  readonly shape: Extract<ContainerRecord["shape"], "event" | "time" | "graphql">;
  /** The name of the container. An import with the same name and shape refreshes the container. */
  readonly name: string;
  readonly title: string;
  readonly timeLimit?: TimeLimit | undefined;
  /** For the shape `time`: the steps of the summaries that the system keeps. */
  readonly summarySteps?: readonly SummaryStep[] | undefined;
  readonly types: readonly TypeDraft[];
  readonly operations?: readonly OperationDraft[] | undefined;
}

/** The options of `importChanges`. */
export interface ImportOptions {
  /** The id of the container to refresh. Without it, the live container with the name and the shape of the draft gets the refresh. */
  readonly container?: string | undefined;
  /** The person and the time of the import. */
  readonly stamp?: Stamp | undefined;
}

type AnyDraft = FieldDraft & Partial<OperationDraft> & { readonly fields?: readonly FieldDraft[] };

/** This function gives an id with the correct form. An equal path gives an equal id, so a second import gives the same records. */
const idOf = (prefix: string, path: readonly (string | number)[]): string => `${prefix}-${canonicalHash(path, { form: "json" }).slice(0, 10)}`;

/** This function gives the first free name of a list: the name, or the name with a number. */
function freeName(used: ReadonlySet<string>, name: string): string {
  let free = name;
  for (let n = 2; used.has(free); n++) free = `${name} ${n}`;
  return free;
}

/** This function gives the first id that no record of the catalog has. */
function freeContainerId(catalog: Catalog, { shape, name }: ContainerDraft): string {
  const known = new Set(recordsIn(catalog, "containers").map(({ id }) => id));
  let id = "";
  for (let n = 0; id === "" || known.has(id); n++) id = idOf("ctr", [catalog.workspace, shape, name, n]);
  return id;
}

/** The settings of a container that a draft gives. An import removes a setting that its draft does not have. */
const SETTINGS = ["timeLimit", "summarySteps"] as const;

/** This function tells if two records have equal fields. */
const same = (a: object, b: object): boolean => canonicalJson(a) === canonicalJson(b);

/**
 * This function gives the changes that make a container follow its draft. An equal catalog gives no change.
 *
 * - A record keeps its id, its name and its place. Thus a rename by a person stays.
 * - A dropped record stays dropped, also when the system gives it again. A person can restore it.
 * - A live record that the draft does not have is dropped, with its parts.
 */
export function importChanges(catalog: Catalog, draft: ContainerDraft, { container, stamp }: ImportOptions = {}): readonly SchemaChange[] {
  const found = recordsIn(catalog, "containers").find((record) => isLive(record) && record.shape === draft.shape && (container === undefined ? record.name === draft.name : record.id === container));
  if (container !== undefined && found === undefined) throw new RangeError(`The catalog has no live container ${container} of the shape ${draft.shape}`);
  const id = found?.id ?? freeContainerId(catalog, draft);
  const { timeLimit: _limit, summarySteps: _steps, ...kept } = found ?? { id, shape: draft.shape, name: draft.name, title: draft.title, stored: storedName(storedInNamespace(catalog, undefined), draft.name, id) };
  const holder: ContainerRecord = { ...kept, ...Object.fromEntries(SETTINGS.filter((setting) => draft[setting] !== undefined).map((setting) => [setting, draft[setting]])) };
  const known = recordsIn(catalog, "fields").filter((field) => field.container === id);
  const written: FieldRecord[] = [];

  /** This function gives the record of a draft in the catalog, or nothing. */
  const oldOf = (parent: string | undefined, kind: FieldKind, name: string): FieldRecord | undefined => known.find((field) => field.parent === parent && field.kind === kind && field.stored === name);
  const fieldId = (parent: string | undefined, kind: FieldKind, name: string): string => oldOf(parent, kind, name)?.id ?? idOf("fld", [id, parent ?? "", kind, name]);
  // A type that a person dropped is no type of a field.
  const types = new Map(draft.types.filter(({ name }) => oldOf(undefined, "type", name)?.dropped !== true).map(({ name }) => [name, fieldId(undefined, "type", name)]));

  const visit = (parent: string | undefined, kind: FieldKind, drafts: readonly AnyDraft[]): void => {
    const beside = known.filter((field) => field.parent === parent && isLive(field));
    const names = new Set(beside.map(({ name }) => name));
    const wanted = new Set(drafts.map(({ name }) => name));
    let last = beside.reduce((most, { order }) => Math.max(most, order), -1);
    for (const record of beside) {
      if (record.kind !== kind || wanted.has(record.stored)) continue;
      const parts = new Set([record.id, ...partsOf(catalog, record.id, isLive)]);
      written.push(...known.filter((field) => parts.has(field.id)).map((field) => edited({ ...field, dropped: true as const }, stamp)));
    }
    for (const { name, value, of, required, operation, arguments: inner = [], fields = [] } of drafts) {
      const old = oldOf(parent, kind, name);
      if (old?.dropped) continue;
      const own = old ?? { id: fieldId(parent, kind, name), container: id, ...(parent === undefined ? {} : { parent }), kind, name: freeName(names, name), stored: name, order: (last += 1) };
      names.add(own.name);
      const target = of === undefined ? undefined : types.get(of);
      const { value: _value, of: _of, required: _required, operation: _operation, ...base } = own;
      const next: FieldRecord = { ...base, ...(value === undefined ? {} : { value }), ...(target === undefined ? {} : { of: target }), ...(required === true ? { required } : {}), ...(operation === undefined ? {} : { operation }) };
      if (old === undefined) written.push(made(next, stamp));
      else if (!same(old, next)) written.push(edited(next, stamp));
      visit(next.id, kind === "type" ? "field" : "argument", kind === "type" ? fields : inner);
    }
  };
  visit(undefined, "type", draft.types);
  if (draft.shape === "graphql") visit(undefined, "operation", draft.operations ?? []);

  const containers = found === undefined ? [made(holder, stamp)] : same(found, holder) ? [] : [edited(holder, stamp)];
  if (containers.length + written.length === 0) return [];
  return [{ op: "set-records", ...(containers.length === 0 ? {} : { containers }), ...(written.length === 0 ? {} : { fields: written }) }];
}
