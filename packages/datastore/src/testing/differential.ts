/**
 * The differential test of the stores: a generator makes definitions, documents and queries, each store does the queries, and the
 * reference `finishDocuments` is the judge. A store with documents does a query itself. A store with tables gets the tables
 * of a mapping, so one query runs on the two families.
 *
 * - Each case comes from one seed. A finding has the seed, so a person can make the same case again.
 * - The generator does not make a case where two good stores give different rows. The totals add small numbers with an exact sum. The
 *   texts have no character from U+E000 to U+FFFF. A query with a limit has an order over each column of its result.
 * - `DIFFERENCES` has the known differences, and `shownDifferences` shows them with one small case each. A store fails for a
 *   difference that its capability list does not name. It also fails for a name of a difference that it does not have.
 */

import type { QueryCell, QueryExpression, QueryFilter, QueryOrder, QueryResult, QueryTotal } from "@mark1russell7/coeval/query";
import { canonicalJson, random, type Random } from "@mark1russell7/rigor-generators";
import type { Catalog } from "../catalog/records.js";
import type { FieldRecord, ValueType } from "../catalog/shapes.js";
import type { StoreAdapter } from "../contract/adapter.js";
import { CAPABILITY_IDS, DIFFERENCES, type CapabilityId, type CapabilityList, type DifferenceId } from "../contract/capabilities.js";
import { openDatastore } from "../contract/datastore.js";
import type { DocumentEntry, DocumentValue } from "../contract/documents.js";
import { mappedDocuments } from "../document/mapped.js";
import { documentMapping, withMappedTables, type DocumentMapping, type MappingChoice } from "../document/mapping.js";
import { DOCUMENT_CELLS, DOCUMENT_NAME, DOCUMENT_QUERY_FORMAT, finishDocuments, prepareDocumentQuery, type DocumentListStep, type DocumentPlanCell, type DocumentQuery } from "../document/query.js";

/** One document of a case. */
export type CaseDocument = Pick<DocumentEntry, "id" | "value">;

/** The definitions of a case: a catalog with one container of documents, and the choices of its mapping. */
export interface CaseDefinitions {
  readonly catalog: Catalog;
  /** The id of the container. */
  readonly container: string;
  readonly choices: Readonly<Record<string, MappingChoice>>;
}

/** One case: definitions, documents and queries. */
export interface DifferentialCase extends CaseDefinitions {
  readonly seed: number;
  readonly documents: readonly CaseDocument[];
  readonly queries: readonly DocumentQuery[];
}

/** An open store of a case. */
export interface ContenderStore {
  readonly capabilities: CapabilityList;
  set(id: string, value: DocumentValue): Promise<void>;
  get(id: string): Promise<CaseDocument | undefined>;
  query(query: DocumentQuery): Promise<QueryResult>;
  close(): Promise<void>;
}

/** A store that the differential test compares with the reference. */
export interface Contender {
  readonly name: string;
  /** This function opens a new, empty store for the definitions of a case. */
  readonly open: (definitions: CaseDefinitions) => Promise<ContenderStore>;
}

/** One answer that is not the answer of the reference. */
export interface DifferentialFinding {
  readonly contender: string;
  readonly seed: number;
  /** The query. A finding of a document that a store does not give back has none. */
  readonly query?: DocumentQuery;
  readonly problem: string;
}

/** The result of a run. */
export interface DifferentialReport {
  /** The number of the queries of all cases. Each store did each one. */
  readonly queries: number;
  /** The number of the rows that the reference gave. A run with few rows shows little. */
  readonly rows: number;
  readonly findings: readonly DifferentialFinding[];
}

const CONTAINER = "ctr-docs000000";

/** This function makes a catalog with one container of documents. */
const catalogOf = (fields: readonly FieldRecord[]): Catalog => ({
  workspace: "differential",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: CONTAINER, shape: "document", name: "docs", title: "Docs", stored: "docs" }],
  fields,
});

type CellType = DocumentPlanCell["type"];

/** The names of the fields. A number comes after each one, so each name of a catalog is there one time. */
const NAMES = ["city", "a b", "it's", "x.y", "gr\u00F6\u00DFe", "N"] as const;
/** The stored names of the nested fields. A store must not read them as words of its language. */
const STORED = ["s", "s$", "a-b", "a b", "it's", "\u00F6"] as const;
/** The texts. No character is from U+E000 to U+FFFF, because the stores have a known difference there. */
const TEXTS = ["", "a", "A", "a ", "ab", "\u00E9", "e\u0301", "it's", "\\ %_", "\u{1F33B}", "10", "9"] as const;
const FREE: readonly unknown[] = [1, "x", true, [1, [2]], { a: null }];
const VALUES: readonly ValueType[] = [{ type: "string" }, { type: "string" }, { type: "number" }, { type: "integer" }, { type: "boolean" }];

const TYPES: Readonly<Partial<Record<NonNullable<ValueType["type"]>, CellType>>> = { string: "text", number: "number", integer: "number", boolean: "yes-no" };
const typeOf = ({ type }: ValueType): CellType | undefined => (type === undefined ? undefined : TYPES[type]);

/** A field with its nested fields. */
interface Made extends FieldRecord {
  readonly value: ValueType;
  readonly fields: readonly Made[];
}

type FieldShape = "value" | "free" | "object" | "values" | "items";

/** This function makes the fields of a level. The first level has a value, a list of objects and a list of values. */
function levelOf(r: Random, next: () => number, parent?: string, depth = 0): Made[] {
  const open: readonly FieldShape[] = depth < 2 ? ["value", "value", "value", "free", "object", "values", "items"] : ["value", "value", "values"];
  const shapes: FieldShape[] = [...(depth === 0 ? (["value", "items", "values"] as const) : (["value"] as const)), ...Array.from({ length: r.int(1, 3) }, () => r.pick(open))];
  return shapes.map((shape, order): Made => {
    const n = next();
    const id = `fld-${String(n).padStart(10, "0")}`;
    const one = r.pick(VALUES);
    const value = ({ value: one, free: {}, object: { type: "object" }, values: { type: "array", items: one }, items: { type: "array", items: { type: "object" } } } satisfies Record<FieldShape, ValueType>)[shape];
    return {
      id,
      container: CONTAINER,
      ...(parent !== undefined && { parent }),
      kind: "field",
      name: `${r.pick(NAMES)}${n}`,
      stored: `${depth === 0 ? "s" : r.pick(STORED)}${n}`,
      value,
      order,
      fields: shape === "object" || shape === "items" ? levelOf(r, next, id, depth + 1) : [],
    };
  });
}

const allFields = (level: readonly Made[]): Made[] => level.flatMap((field) => [field, ...allFields(field.fields)]);

/** This function gives a value of a type. The numbers are multiples of 0.5, so each sum of them is exact. */
function valueOf(r: Random, { type, items }: ValueType, fields: readonly Made[]): unknown {
  if (type === "string") return r.pick(TEXTS);
  if (type === "number") return r.int(-6, 6) / 2;
  if (type === "integer") return r.int(-3, 3);
  if (type === "boolean") return r.chance(0.5);
  if (type === "object") return documentOf(r, fields);
  if (type === "array") return Array.from({ length: r.int(0, 3) }, () => valueOf(r, items!, fields));
  return r.pick(FREE);
}

/** This function gives the values of a level. A field can have no value, or the value `null`. */
function documentOf(r: Random, level: readonly Made[]): Record<string, unknown> {
  return Object.fromEntries(level.flatMap(({ stored, value, fields }) => (r.chance(0.15) ? [] : [[stored, r.chance(0.1) ? null : valueOf(r, value, fields)]])));
}

/** A column that a step of a query can read. */
interface Column {
  readonly name: string;
  readonly type: CellType;
  /** `small`: a value of a document. `exact`: a sum of small numbers. `rounded`: a quotient, and no total can add it. */
  readonly number: "small" | "exact" | "rounded";
}

/** This function gives the cells and the lists of a level, by their names in a query. */
function placesOf(level: readonly Made[], start: string): { readonly cells: Column[]; readonly lists: (readonly [path: string, field: Made])[] } {
  const found = level.map((field) => {
    const name = `${start}.${field.name}`;
    if (field.value.type === "object") return placesOf(field.fields, name);
    if (field.value.type === "array") return { cells: [], lists: [[name, field] as const] };
    const type = typeOf(field.value);
    return { cells: type === undefined ? [] : [{ name, type, number: "small" as const }], lists: [] };
  });
  return { cells: found.flatMap(({ cells }) => cells), lists: found.flatMap(({ lists }) => lists) };
}

const constantOf = (r: Random, type: CellType): QueryCell => (type === "text" ? r.pick(TEXTS) : type === "number" ? r.int(-6, 6) / 2 : r.chance(0.5));

/** This function gives a condition of a column. */
function conditionOf(r: Random, { type }: Column): NonNullable<QueryFilter[string]> {
  const one = (): QueryCell => constantOf(r, type);
  const compared = type === "yes-no" ? (["$eq", "$ne"] as const) : (["$eq", "$ne", "$gt", "$gte", "$lt", "$lte"] as const);
  const forms: readonly (() => unknown)[] = [
    () => one(),
    () => ({ [r.pick(compared)]: one() }),
    () => ({ [r.pick(compared)]: one(), $ne: one() }),
    () => ({ [r.pick(["$eq", "$ne"])]: null }),
    () => ({ [r.pick(["$in", "$nin"])]: [one(), r.chance(0.3) ? null : one()] }),
    () => ({ $exists: r.chance(0.5) }),
    () => ({ $not: { [r.pick(compared)]: one() } }),
  ];
  return r.pick(forms)() as NonNullable<QueryFilter[string]>;
}

/** This function gives a filter over some columns. */
function filterOf(r: Random, columns: readonly Column[], depth = 0): QueryFilter {
  if (depth < 2 && r.chance(0.35)) return { [r.pick(["$and", "$or", "$nor"])]: Array.from({ length: r.int(1, 3) }, () => filterOf(r, columns, depth + 1)) } as QueryFilter;
  return Object.fromEntries(r.sample(columns, Math.min(columns.length, r.int(1, 2))).map((column) => [column.name, conditionOf(r, column)])) as QueryFilter;
}

/** This function gives a computed column, or nothing when no column has a good type for it. */
function computedOf(r: Random, as: string, columns: readonly Column[]): { readonly step: { readonly as: string; readonly value: QueryExpression }; readonly column: Column } | undefined {
  const texts = columns.filter(({ type }) => type === "text");
  const numbers = columns.filter(({ type, number }) => type === "number" && number !== "rounded");
  const small = numbers.filter(({ number }) => number === "small");
  const ops = [...(texts.length > 0 ? (["concat"] as const) : []), ...(numbers.length > 0 ? (["add", "subtract", "divide"] as const) : []), ...(small.length > 0 ? (["multiply"] as const) : [])];
  if (ops.length === 0) return undefined;
  const op = r.pick(ops);
  const from = op === "concat" ? texts : op === "multiply" ? small : numbers;
  const type: CellType = op === "concat" ? "text" : "number";
  const arg = (): QueryExpression => (r.chance(0.7) ? { column: r.pick(from).name } : { value: constantOf(r, type) });
  const args: readonly QueryExpression[] = [{ column: r.pick(from).name }, arg(), ...(op !== "multiply" && r.chance(0.3) ? [arg()] : [])];
  return { step: { as, value: { op, args } as QueryExpression }, column: { name: as, type, number: op === "divide" ? "rounded" : "exact" } };
}

/** This function gives some computed columns. A later one can read an earlier one. */
function computeOf(r: Random, start: string, most: number, columns: readonly Column[]) {
  const all = [...columns];
  const steps = Array.from({ length: r.int(0, most) }).flatMap((_none, index) => {
    const made = computedOf(r, `${start}${index}`, all);
    if (made === undefined) return [];
    all.push(made.column);
    return [made.step];
  });
  return { all, compute: steps.length > 0 && { compute: steps } };
}

/** This function gives a group, and the columns after it. */
function groupOf(r: Random, columns: readonly Column[]) {
  const by = r.sample(columns, Math.min(columns.length, r.int(0, 2)));
  const totals = Array.from({ length: r.int(by.length === 0 ? 1 : 0, 3) }, (_none, index): readonly [QueryTotal, Column] => {
    const as = `t${index}`;
    const column = r.pick(columns);
    const fns: readonly QueryTotal["fn"][] = column.type === "yes-no" ? ["count"] : column.type === "text" || column.number === "rounded" ? ["count", "min", "max"] : ["count", "sum", "mean", "min", "max"];
    const fn = r.pick(fns);
    const type = fn === "count" ? "number" : column.type;
    return [{ as, fn, ...((fn !== "count" || r.chance(0.5)) && { column: column.name }) }, { name: as, type, number: fn === "mean" || column.number === "rounded" ? "rounded" : "exact" }];
  });
  const { all, compute } = computeOf(r, "g", 1, [...by, ...totals.map(([, column]) => column)]);
  return {
    all,
    group: { ...(by.length > 0 && { by: by.map(({ name }) => name) }), ...(totals.length > 0 && { totals: totals.map(([total]) => total) }), ...compute, ...(r.chance(0.3) && { having: filterOf(r, all) }) },
  };
}

/** This function gives a query over the documents of a level. */
function queryOf(r: Random, fields: readonly Made[]): DocumentQuery {
  const root = placesOf(fields, DOCUMENT_NAME);
  const cells: Column[] = [{ name: `${DOCUMENT_NAME}.${DOCUMENT_CELLS.id}`, type: "text", number: "small" }, ...root.cells];
  const open = [...root.lists];
  const lists: DocumentListStep[] = [];
  for (let left = r.pick([0, 1, 1, 2, 3]); left > 0 && open.length > 0; left -= 1) {
    const [path, field] = r.pick(open);
    const as = `i${lists.length}`;
    lists.push({ path, as, ...(r.chance(0.5) && { kind: r.pick(["inner", "left"] as const) }) });
    const items = placesOf(field.fields, as);
    const type = typeOf(field.value.items!);
    cells.push({ name: `${as}.${DOCUMENT_CELLS.place}`, type: "number", number: "small" }, ...(type === undefined ? items.cells : [{ name: `${as}.${DOCUMENT_CELLS.value}`, type, number: "small" as const }]));
    open.push(...items.lists);
  }
  const computed = computeOf(r, "k", 2, cells);
  const grouped = r.chance(0.4) ? groupOf(r, computed.all) : undefined;
  const last = grouped?.all ?? computed.all;
  const select = r.sample(last, Math.min(last.length, r.int(1, 4)));
  // With a limit, only an order over each column of the result gives each store the same rows.
  const limited = r.chance(0.3);
  const sorted = limited ? r.shuffle(select) : r.sample(last, Math.min(last.length, r.int(0, 3)));
  const order = sorted.map(({ name }): QueryOrder => ({ column: name, ...(r.chance(0.6) && { direction: r.pick(["asc", "desc"] as const) }) }));
  return {
    format: DOCUMENT_QUERY_FORMAT,
    ...(lists.length > 0 && { lists }),
    ...computed.compute,
    ...(r.chance(0.5) && { where: filterOf(r, computed.all) }),
    ...(grouped !== undefined && { group: grouped.group }),
    ...(order.length > 0 && { order }),
    ...(limited && { limit: r.int(1, 5) }),
    select: select.map(({ name }, index) => ({ column: name, as: `s${index}` })),
  };
}

/** This function makes the case of a seed. The same seed gives the same case. */
export function differentialCase(seed: number, queries = 8): DifferentialCase {
  const r = random(`datastore differential ${seed}`);
  let count = 0;
  const fields = levelOf(r, () => count++);
  const all = allFields(fields);
  return {
    seed,
    catalog: catalogOf(all.map(({ fields: _nested, ...field }) => field)),
    container: CONTAINER,
    choices: Object.fromEntries(all.filter(() => r.chance(0.08)).map(({ id }) => [id, "json"])),
    documents: Array.from({ length: r.int(0, 9) }, (_none, index) => ({ id: `${r.pick(TEXTS)}${index}`, value: documentOf(r, fields) })),
    queries: Array.from({ length: queries }, () => queryOf(r, fields)),
  };
}

type Row = Readonly<Record<string, unknown>>;

/** This function gives a text for the cells of a row. The number -0 is 0. */
const cellsText = (cells: readonly unknown[]): string => JSON.stringify(cells.map((cell) => (typeof cell === "number" ? cell + 0 : (cell ?? null))));

/**
 * This function compares two results of a query, and gives the first difference in words. Rows with equal cells of the order can have
 * each order. Thus it compares the order only for the cells of the order that the result has.
 */
export function rowsDifference({ order = [], select }: Pick<DocumentQuery, "order" | "select">, expected: readonly Row[], actual: readonly Row[]): string | undefined {
  if (expected.length !== actual.length) return `the reference gives ${expected.length} rows, and the store gives ${actual.length}`;
  const names = select.map(({ column, as }) => as ?? column);
  const [left, right] = [expected, actual].map((rows) => rows.map((row) => cellsText(names.map((name) => row[name]))).sort());
  const other = left!.findIndex((text, index) => text !== right![index]);
  if (other >= 0) return `the reference gives the row ${left![other]}, and the store gives ${right![other]}`;
  const inResult = order.map(({ column }) => names[select.findIndex((one) => one.column === column)]);
  const missing = inResult.indexOf(undefined);
  const keys = inResult.slice(0, missing < 0 ? undefined : missing) as readonly string[];
  const place = expected.findIndex((row, index) => cellsText(keys.map((name) => row[name])) !== cellsText(keys.map((name) => actual[index]![name])));
  return place < 0 ? undefined : `the order is different at the row ${place + 1}: the reference gives ${cellsText(names.map((name) => expected[place]![name]))}, and the store gives ${cellsText(names.map((name) => actual[place]![name]))}`;
}

/** This function gives an answer with no problem. A part of a case with a problem is a fault of the test, not of a store. */
function good<A extends { readonly ok: boolean }>(answer: A, part: "query" | "mapping"): Extract<A, { readonly ok: true }> {
  if (!answer.ok) throw new TypeError(`The ${part} of a case has a problem: ${JSON.stringify(answer)}`);
  return answer as Extract<A, { readonly ok: true }>;
}

/** This function gives the answer of the reference. */
function answerOf({ catalog, container }: CaseDefinitions, documents: readonly CaseDocument[], query: DocumentQuery): readonly Row[] {
  const plan = prepareDocumentQuery(query, catalog, container);
  const answer = plan.ok ? finishDocuments(plan, documents) : plan;
  return good(answer, "query").rows;
}

/** This function gives the problem of a call, or nothing. An error of a store is a finding, and not the end of the run. */
async function problemOf(run: () => Promise<string | undefined>): Promise<string | undefined> {
  try {
    return await run();
  } catch (error) {
    return `the store refuses the call: ${String(error)}`;
  }
}

/** This function does a query on a store, and gives the difference from the rows of the reference. */
const queryProblem = (store: ContenderStore, query: DocumentQuery, expected: readonly Row[]): Promise<string | undefined> =>
  problemOf(async () => {
    const answer = await store.query(query);
    return answer.ok ? rowsDifference(query, expected, answer.rows) : `the store gives problems: ${JSON.stringify(answer.problems)}`;
  });

/** This function opens a store with the documents of a case, does the work, and closes the store. */
async function withStore<T>({ open }: Contender, definitions: CaseDefinitions, documents: readonly CaseDocument[], work: (store: ContenderStore) => Promise<T>): Promise<T> {
  const store = await open(definitions);
  try {
    for (const { id, value } of documents) await store.set(id, value);
    return await work(store);
  } finally {
    await store.close();
  }
}

/**
 * This function does the case of each seed on each store, and compares the answers with the reference.
 *
 * @param options - The seeds, and the number of the queries of one case
 */
export async function runDifferential(contenders: readonly Contender[], { seeds, queries: each }: { readonly seeds: Iterable<number>; readonly queries?: number }): Promise<DifferentialReport> {
  const findings: DifferentialFinding[] = [];
  let [queries, rows] = [0, 0];
  for (const seed of seeds) {
    const one = differentialCase(seed, each);
    const answers = one.queries.map((query) => answerOf(one, one.documents, query));
    queries += answers.length;
    rows += answers.reduce((sum, some) => sum + some.length, 0);
    for (const contender of contenders) {
      const add = (problem: string | undefined, query?: DocumentQuery): void => {
        if (problem !== undefined) findings.push({ contender: contender.name, seed, ...(query !== undefined && { query }), problem });
      };
      const run = (store: ContenderStore): Promise<undefined> =>
        problemOf(async () => {
          for (const document of one.documents) {
            const found = await store.get(document.id);
            if (canonicalJson(found?.value) !== canonicalJson(document.value)) add(`the store gives the document ${JSON.stringify(document)} back as ${JSON.stringify(found?.value)}`);
          }
          for (const [index, query] of one.queries.entries()) add(await queryProblem(store, query, answers[index]!), query);
          return undefined;
        }) as Promise<undefined>;
      add(await problemOf(() => withStore(contender, one, one.documents, run)));
    }
  }
  return { queries, rows, findings };
}

/** The definitions of the cases of the known differences. */
const KNOWN: CaseDefinitions = {
  catalog: catalogOf([
    { id: "fld-word000000", container: CONTAINER, kind: "field", name: "word", stored: "word", value: { type: "string" }, order: 0 },
    { id: "fld-size000000", container: CONTAINER, kind: "field", name: "size", stored: "size", value: { type: "number" }, order: 1 },
  ]),
  container: CONTAINER,
  choices: {},
};

const known = (rest: Pick<DocumentQuery, "order" | "group" | "select">): DocumentQuery => ({ format: DOCUMENT_QUERY_FORMAT, ...rest });

/** One small case for each known difference, with the rows of a store that has the difference. */
const DIFFERENCE_CASES: Readonly<Record<DifferenceId, { readonly documents: readonly CaseDocument[]; readonly query: DocumentQuery; readonly rows: readonly Row[] }>> = {
  // The first UTF-16 code unit of U+1F33B is below U+FF5E, and its code point is above it.
  "text-order": {
    documents: ["\u{1F33B}", "\uFF5E"].map((word, index) => ({ id: `d${index}`, value: { word } })),
    query: known({ order: [{ column: "doc.word" }], select: [{ column: "doc.word", as: "word" }] }),
    rows: [{ word: "\uFF5E" }, { word: "\u{1F33B}" }],
  },
  // The plain sum of ten times 0.1 is 0.9999999999999999.
  "sum-rounding": {
    documents: Array.from({ length: 10 }, (_none, index) => ({ id: `d${index}`, value: { size: 0.1 } })),
    query: known({ group: { totals: [{ as: "all", fn: "sum", column: "doc.size" }] }, select: [{ column: "all", as: "all" }] }),
    rows: [{ all: 1 }],
  },
};

/** The capabilities of the steps of a query. Only their lines can name a difference that a query shows. */
const QUERY_CAPABILITIES: ReadonlySet<CapabilityId> = new Set(["filter", "totals", "link", "nested"]);

/** The known differences of a store: the ones that it shows, and the ones that its capability list names. */
export interface ShownDifferences {
  readonly shown: readonly DifferenceId[];
  readonly named: readonly DifferenceId[];
  /** The answers that are not the answer of the reference and not the known different answer. */
  readonly findings: readonly DifferentialFinding[];
}

/** This function shows the known differences of a store with one small case for each of them. */
export async function shownDifferences(contender: Contender): Promise<ShownDifferences> {
  const shown: DifferenceId[] = [];
  const named = new Set<DifferenceId>();
  const findings: DifferentialFinding[] = [];
  const ids = Object.keys(DIFFERENCES) as DifferenceId[];
  for (const id of ids) {
    const { documents, query, rows } = DIFFERENCE_CASES[id];
    const problem = await withStore(contender, KNOWN, documents, async (store) => {
      for (const line of CAPABILITY_IDS) if (QUERY_CAPABILITIES.has(line)) for (const one of store.capabilities[line].differs ?? []) named.add(one);
      const asReference = await queryProblem(store, query, answerOf(KNOWN, documents, query));
      if (asReference === undefined) return undefined;
      shown.push(id);
      return queryProblem(store, query, rows);
    });
    if (problem !== undefined) findings.push({ contender: contender.name, seed: 0, query, problem });
  }
  return { shown, named: ids.filter((id) => named.has(id)), findings };
}

/** This function gives the mapping of the definitions of a case. */
const mappingOf = ({ catalog, container, choices }: CaseDefinitions): DocumentMapping => good(documentMapping(catalog, container, choices), "mapping").mapping;

/** This function makes a contender from an adapter that keeps documents. */
export const documentContender = (name: string, create: (catalog: Catalog) => StoreAdapter | Promise<StoreAdapter>): Contender => ({
  name,
  open: async ({ catalog, container }) => {
    const store = openDatastore({ catalog, adapter: await create(catalog) });
    const { get, set, query } = store.documents(container);
    return { capabilities: store.capabilities, get, set, query, close: store.close };
  },
});

/** This function makes a contender from an adapter that keeps tables. The documents go to the tables of a mapping. */
export const tableContender = (name: string, create: (catalog: Catalog) => StoreAdapter | Promise<StoreAdapter>): Contender => ({
  name,
  open: async (definitions) => {
    const mapping = mappingOf(definitions);
    const catalog = withMappedTables(definitions.catalog, mapping);
    const store = openDatastore({ catalog, adapter: await create(catalog) });
    const { get, set, query } = mappedDocuments(store, mapping);
    return { capabilities: store.capabilities, get, set, query, close: store.close };
  },
});
