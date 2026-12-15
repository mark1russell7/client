/**
 * The procedures of @procedures/pages as data. An import of this file registers nothing.
 *
 * The five procedures of the catalog of components are thin wrappers of the entry `/catalog` of `@mark1russell7/splay`:
 *
 * - `components.list` gives the records that match a filter, in the order of the catalog.
 * - `components.describe` gives the record, the props schema, the module address and the preview of one component.
 * - `components.rank` gives the components that fit some data and some words, the best first, with the reasons.
 * - `components.validate` gives the problems of props and rows for one component.
 * - `components.draw` gives the draw plan of a block, with a row limit and a time budget for each read (`DrawLimits`).
 *
 * Each host gives its catalog, the adapters of its sources and its step runner to `createPagesModule`. The default
 * module has an empty catalog.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/pages
 */

import {
  createProcedure,
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  type AnyProcedure,
  type Effects,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import type { SourceAdapters, StepRunner } from "@mark1russell7/splay/bind";
import { checkCatalog, describe, list, rank, validate, type Catalog, type CatalogProblem } from "@mark1russell7/splay/catalog";
import type { Shape } from "@mark1russell7/splay/shapes";
import { drawBlock, rowCount, type DrawHost, type DrawResult } from "./draw.js";
import { drawLimits, type DrawLimits } from "./limits.js";
import { observed } from "./telemetry.js";
import {
  ComponentsDescribeInputSchema,
  ComponentsDescribeOutputSchema,
  ComponentsDrawInputSchema,
  ComponentsDrawOutputSchema,
  ComponentsListInputSchema,
  ComponentsListOutputSchema,
  ComponentsRankInputSchema,
  ComponentsRankOutputSchema,
  ComponentsValidateInputSchema,
  ComponentsValidateOutputSchema,
  type ComponentsDescribeInput,
  type ComponentsDrawInput,
  type ComponentsListInput,
  type ComponentsRankInput,
  type ComponentsValidateInput,
  type ComponentsValidateOutput,
} from "./types.js";

/** The name of the module. */
export const PAGES_MODULE_NAME = "@procedures/pages";

/** The effects of a procedure that reads only the catalog of the host. */
const CATALOG_READ: Effects = { reads: [], writes: [], idempotent: true, destructive: false };

/** The effects of `components.draw`. A binding reads a source through an adapter of the host, so the reads are not known. */
const DRAW_EFFECTS: Effects = { writes: [], idempotent: true, destructive: false };

/** The settings of a host. */
export interface PagesHostOptions {
  /** The catalog: a list of component records. `checkCatalog` of splay checks it. The default is an empty catalog. */
  readonly catalog?: unknown;
  /** The registry of shapes. The default is `SHAPES` of splay. */
  readonly shapes?: readonly Shape[];
  /** The adapter of each kind of source of a binding. */
  readonly adapters?: SourceAdapters;
  /** The step runner of the host. A binding with steps needs it. */
  readonly runStep?: StepRunner;
  /** The limits of a draw. Each absent field gets its default (`DEFAULT_DRAW_LIMITS`). */
  readonly limits?: Partial<DrawLimits>;
  /** The clock of the time budgets, in milliseconds. The default is `performance.now`. */
  readonly now?: () => number;
  /** The clock of the time of a plan, in milliseconds since the epoch. The default is `Date.now`. */
  readonly clock?: () => number;
}

/** The error of a catalog that does not pass `checkCatalog`. */
export class CatalogError extends Error {
  override readonly name = "CatalogError";
  /** The code of the error. */
  readonly code = "BAD_CATALOG";
  /** The problems, each with the JSON Pointer of its field in the list of records. */
  readonly problems: readonly CatalogProblem[];
  constructor(problems: readonly CatalogProblem[]) {
    super(`The catalog has ${problems.length} problem(s): ${problems.map((p) => `${p.pointer || "/"} ${p.words}`).join("; ")}`);
    this.problems = problems;
  }
}

/** The error of inline rows that are more than the row limit. */
export class RowLimitError extends Error {
  override readonly name = "RowLimitError";
  /** The code of the error. */
  readonly code = "ROW_LIMIT";
  /** The count of the rows. */
  readonly rows: number;
  /** The row limit. */
  readonly limit: number;
  constructor(rows: number, limit: number) {
    super(`The rows are ${rows}, more than the row limit of ${limit}`);
    this.rows = rows;
    this.limit = limit;
  }
}

/**
 * This function gives a copy of a record of input with no field of the value `undefined`. The functions of splay have
 * exact optional fields.
 */
function defined<T extends object>(input: T): { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> };
}

/** This function gives the checked catalog, or a `CatalogError`. */
function catalogOf(value: unknown, shapes: readonly Shape[] | undefined): Catalog {
  const checked = checkCatalog(value ?? [], shapes);
  if (checked.tag === "err") throw new CatalogError(checked.error);
  return checked.value;
}

/**
 * This function gives the five procedures of the catalog with the settings of the host. It checks the catalog and the
 * limits first, so a bad catalog fails at the start of the host, not at a call.
 */
export function createPagesProcedures(options: PagesHostOptions = {}): AnyProcedure[] {
  const catalog = catalogOf(options.catalog, options.shapes);
  const limits = drawLimits(options.limits);
  const shapes = options.shapes;
  const host: DrawHost = {
    catalog,
    limits,
    ...(shapes === undefined ? {} : { shapes }),
    ...(options.adapters === undefined ? {} : { adapters: options.adapters }),
    ...(options.runStep === undefined ? {} : { runStep: options.runStep }),
    ...(options.now === undefined ? {} : { now: options.now }),
    ...(options.clock === undefined ? {} : { clock: options.clock }),
  };

  const listProcedure: AnyProcedure = createProcedure()
    .path(["components", "list"])
    .input(ComponentsListInputSchema)
    .output(ComponentsListOutputSchema)
    .meta({
      description: "List the components of the catalog, in catalog order, with an optional place, kind or shape",
      output: "json",
      effects: CATALOG_READ,
    })
    .handler(async (input: ComponentsListInput) =>
      observed(
        "components.list",
        () => list(catalog, defined(input)),
        (records) => ({ outcome: "ok", spanAttributes: { "procedures.pages.records": records.length } }),
      ),
    )
    .build();

  const describeProcedure: AnyProcedure = createProcedure()
    .path(["components", "describe"])
    .input(ComponentsDescribeInputSchema)
    .output(ComponentsDescribeOutputSchema)
    .meta({
      description: "Describe one component: its record, its props schema, its module address and its preview. Null for an unknown id",
      args: ["id"],
      output: "json",
      effects: CATALOG_READ,
    })
    .handler(async (input: ComponentsDescribeInput) =>
      observed(
        "components.describe",
        () => describe(catalog, input.id) ?? null,
        (description) => ({ outcome: description === null ? "problems" : "ok" }),
      ),
    )
    .build();

  const rankProcedure: AnyProcedure = createProcedure()
    .path(["components", "rank"])
    .input(ComponentsRankInputSchema)
    .output(ComponentsRankOutputSchema)
    .meta({
      description: "Rank the components for some rows or shapes and the words of a question, the best first, each with its score and reasons",
      output: "json",
      effects: CATALOG_READ,
    })
    .handler(async (input: ComponentsRankInput) =>
      observed(
        "components.rank",
        () => {
          const count = rowCount(input.rows);
          if (count > limits.maxRows) throw new RowLimitError(count, limits.maxRows);
          return rank(catalog, defined(input), shapes);
        },
        (ranked) => ({ outcome: "ok", spanAttributes: { "procedures.pages.ranked": ranked.length } }),
      ),
    )
    .build();

  const validateProcedure: AnyProcedure = createProcedure()
    .path(["components", "validate"])
    .input(ComponentsValidateInputSchema)
    .output(ComponentsValidateOutputSchema)
    .meta({
      description: "Validate props and rows for one component: each problem has the JSON Pointer of its field",
      args: ["id"],
      output: "json",
      effects: CATALOG_READ,
    })
    .handler(async (input: ComponentsValidateInput) =>
      observed(
        "components.validate",
        (): ComponentsValidateOutput => {
          const count = rowCount(input.rows);
          const problems: readonly CatalogProblem[] =
            count > limits.maxRows
              ? [{ pointer: "/rows", words: `expected ${limits.maxRows} rows or fewer, found ${count}` }]
              : validate(catalog, input.id, input.props === undefined ? {} : input.props, input.rows, shapes);
          return { valid: problems.length === 0, problems };
        },
        (result) => ({ outcome: result.valid ? "ok" : "problems", spanAttributes: { "procedures.pages.problems": result.problems.length } }),
      ),
    )
    .build();

  const drawProcedure: AnyProcedure = createProcedure()
    .path(["components", "draw"])
    .input(ComponentsDrawInputSchema)
    .output(ComponentsDrawOutputSchema)
    .meta({
      description: "Draw a block: check its props, read its rows inline or by a binding within the row limits and time budgets, and give a draw plan or the problems",
      args: ["id"],
      output: "json",
      effects: DRAW_EFFECTS,
    })
    .handler(async (input: ComponentsDrawInput) =>
      observed(
        "components.draw",
        () => drawBlock(host, defined(input)),
        (result: DrawResult) =>
          result.ok
            ? {
                outcome: "ok",
                spanAttributes: {
                  "procedures.pages.component": result.plan.id,
                  "procedures.pages.rows": rowCount(result.plan.rows),
                  "procedures.pages.cuts": result.plan.cuts.length,
                },
              }
            : { outcome: "problems", spanAttributes: { "procedures.pages.problems": result.problems.length } },
      ),
    )
    .build();

  return [listProcedure, describeProcedure, rankProcedure, validateProcedure, drawProcedure];
}

/** The module with an empty catalog. A host gives its catalog to `createPagesModule`. */
export const pagesModule: ProcedureModule = defineModule(PAGES_MODULE_NAME, createPagesProcedures());

export default pagesModule;

/**
 * This function gives the module with the settings of the host: its catalog, its source adapters, its step runner and
 * its limits.
 *
 * ```ts
 * createRegistry(createPagesModule({ catalog: records, adapters: { procedure: procedureAdapter } }));
 * ```
 */
export function createPagesModule(options: PagesHostOptions = {}): ProcedureModule {
  return defineModule(PAGES_MODULE_NAME, createPagesProcedures(options));
}

/**
 * This function registers the procedures of @procedures/pages in a registry. The default is the
 * global registry.
 */
export function registerPagesProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [pagesModule]);
}
