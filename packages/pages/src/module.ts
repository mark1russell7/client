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
 * The two procedures of the charts are thin wrappers of the entry `/chart` of `@mark1russell7/splay`:
 *
 * - `charts.check` gives a chart document that is good, or the path of its first bad field.
 * - `charts.propose` gives the charts that fit the fields of a source, the best first.
 *
 * The three procedures of the pages read and change the page documents of `@mark1russell7/render-page`:
 *
 * - `pages.read` gives a page with only the sources that the caller can read through it.
 * - `pages.change` saves typed changes as a new version, keeps them as a proposal, or decides a proposal.
 * - `pages.draw` gives the draw plan of each block, after one action of the page.
 *
 * No procedure makes or removes a page. The store of the pages is a parameter (`PageStore`).
 *
 * Each host gives its catalog, the adapters of its sources and its step runner to `createPagesModule`. The default
 * module has an empty catalog and no page.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/pages
 */

import {
  createProcedure,
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  RAW_INPUT_TAG,
  RUNS_REFS_TAG,
  type AnyProcedure,
  type Effects,
  type ProcedureContext,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import type { SourceAdapters, StepRunner } from "@mark1russell7/splay/bind";
import { checkCatalog, describe, list, rank, validate, type Catalog, type CatalogProblem } from "@mark1russell7/splay/catalog";
import { checkChart, proposeCharts } from "@mark1russell7/splay/chart";
import type { Shape } from "@mark1russell7/splay/shapes";
import { drawBlock, rowCount, type DrawHost, type DrawResult } from "./draw.js";
import { drawLimits, type DrawLimits } from "./limits.js";
import { hasHiddenArguments } from "./page-actions.js";
import { storeBudget } from "./page-store.js";
import { changePageAs, drawPageAs, readPageAs, type PageRefusal, type PagesChangeInput, type PagesDrawInput, type PagesHost, type PagesReadInput, type PagesStoreOptions } from "./pages.js";
import { observed, type CallReport } from "./telemetry.js";
import {
  ChartsCheckInputSchema,
  ChartsCheckOutputSchema,
  ChartsProposeInputSchema,
  ChartsProposeOutputSchema,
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
  PagesChangeInputSchema,
  PagesChangeOutputSchema,
  PagesDrawInputSchema,
  PagesDrawOutputSchema,
  PagesReadInputSchema,
  PagesReadOutputSchema,
  type ChartsCheckInput,
  type ChartsProposeInput,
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

/** The effects of `pages.change`. The first use of a base makes a version. A second use of the same base gives `CONFLICT`. */
const PAGE_WRITE: Effects = { writes: ["pages"], idempotent: false, destructive: false };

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
  /** The store, the workspaces and the sources of the pages. With no store, each call of `pages.*` gives `NOT_FOUND`. */
  readonly pages?: PagesStoreOptions;
}

/** This function gives the report of an answer of a page: a refusal has the outcome `problems` with its code. */
function pageReport<T extends { readonly ok: true }>(answer: T | PageRefusal, attributes: (answer: T) => NonNullable<CallReport["spanAttributes"]>): CallReport {
  return answer.ok
    ? { outcome: "ok", spanAttributes: attributes(answer) }
    : { outcome: "problems", spanAttributes: { "procedures.pages.code": answer.code, "procedures.pages.problems": answer.problems.length } };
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
 * This function gives the procedures of the catalog, the charts and the pages with the settings of the host. It
 * checks the catalog, the limits and the time budget of the store first. Thus a bad one fails at the start of the host,
 * not at a call.
 */
export function createPagesProcedures(options: PagesHostOptions = {}): AnyProcedure[] {
  const catalog = catalogOf(options.catalog, options.shapes);
  const limits = drawLimits(options.limits);
  storeBudget(options.pages?.storeBudgetMs);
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
      appRight: "pages.read",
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
      appRight: "pages.read",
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
      appRight: "pages.read",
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
      appRight: "pages.read",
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
      appRight: "pages.read",
    })
    .handler(async (input: ComponentsDrawInput, ctx: ProcedureContext) =>
      observed(
        "components.draw",
        () => drawBlock({ ...host, expose: ctx.expose }, defined(input)),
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

  // With no catalog of the host, a check accepts each viewer id. A given catalog, also an empty one, limits the viewers.
  const chartOptions = { ...(options.catalog === undefined ? {} : { catalog }), ...(shapes === undefined ? {} : { shapes }) };

  const checkChartProcedure: AnyProcedure = createProcedure()
    .path(["charts", "check"])
    .input(ChartsCheckInputSchema)
    .output(ChartsCheckOutputSchema)
    .meta({
      description: "Check a chart document of the format chart/1 with the viewers of the catalog: the chart, or the path of its first bad field",
      args: ["chart"],
      output: "json",
      // The program of a formula column is data: a ref in it does not run
      tags: [RAW_INPUT_TAG],
      effects: CATALOG_READ,
      appRight: "pages.read",
    })
    .handler(async (input: ChartsCheckInput) =>
      observed(
        "charts.check",
        () => checkChart(input.chart, chartOptions),
        (result) => ({ outcome: result.tag === "ok" ? "ok" : "problems" }),
      ),
    )
    .build();

  const proposeChartsProcedure: AnyProcedure = createProcedure()
    .path(["charts", "propose"])
    .input(ChartsProposeInputSchema)
    .output(ChartsProposeOutputSchema)
    .meta({
      description: "Propose the charts that fit the fields of a source, the best first, one for each chart viewer of the catalog",
      output: "json",
      // The arguments of a source are data: a ref in them does not run
      tags: [RAW_INPUT_TAG],
      effects: CATALOG_READ,
      appRight: "pages.read",
    })
    .handler(async (input: ChartsProposeInput) =>
      observed(
        "charts.propose",
        () => proposeCharts(input.source, input.fields, catalog, shapes),
        (charts) => ({ outcome: "ok", spanAttributes: { "procedures.pages.charts": charts.length } }),
      ),
    )
    .build();

  const pagesHost: PagesHost = { draw: host, pages: options.pages };

  const readPageProcedure: AnyProcedure = createProcedure()
    .path(["pages", "read"])
    .input(PagesReadInputSchema)
    .output(PagesReadOutputSchema)
    .meta({
      description: "Read a page, at its head version or an older one, with its open proposals. A source that you or the page cannot read is withheld with a reason",
      args: ["id"],
      output: "json",
      effects: { reads: ["pages"], writes: [], idempotent: true, destructive: false },
      appRight: "pages.read",
    })
    .handler(async (input: PagesReadInput, ctx: ProcedureContext) =>
      observed(
        "pages.read",
        () => readPageAs(pagesHost, input, ctx),
        (answer) => pageReport(answer, (page) => ({
            "procedures.pages.withheld": page.withheld.length,
            "procedures.pages.hidden_arguments": page.page.value.actions.filter(hasHiddenArguments).length,
            "procedures.pages.hidden_texts": page.withheld.filter((part) => part.pointer !== undefined).length,
            "procedures.pages.proposals": page.proposals.length,
          })),
      ),
    )
    .build();

  const changePageProcedure: AnyProcedure = createProcedure()
    .path(["pages", "change"])
    .input(PagesChangeInputSchema)
    .output(PagesChangeOutputSchema)
    .meta({
      description: "Change a page with typed changes: save a new version, keep a proposal, or keep and drop the changes of a proposal one by one",
      args: ["id"],
      output: "json",
      // The changes are data of a page: a ref in them does not run
      tags: [RAW_INPUT_TAG],
      effects: PAGE_WRITE,
      appRight: "pages.write",
    })
    .handler(async (input: PagesChangeInput, ctx: ProcedureContext) =>
      observed(
        "pages.change",
        () => changePageAs(pagesHost, input, ctx),
        (answer) => pageReport(answer, (change) => ({ "procedures.pages.changes": change.words.length })),
      ),
    )
    .build();

  const drawPageProcedure: AnyProcedure = createProcedure()
    .path(["pages", "draw"])
    .input(PagesDrawInputSchema)
    .output(PagesDrawOutputSchema)
    .meta({
      description: "Draw a page: run one action, read the sources that you and the page can read within the limits, and give the plan of each block",
      args: ["id"],
      output: "json",
      // A page names the procedures that its sources and actions call, so a host lets it call only exposed ones
      tags: [RUNS_REFS_TAG],
      effects: DRAW_EFFECTS,
      appRight: "pages.read",
    })
    .handler(async (input: PagesDrawInput, ctx: ProcedureContext) =>
      observed(
        "pages.draw",
        () => drawPageAs(pagesHost, input, ctx),
        (answer) => pageReport(answer, (page) => ({
            "procedures.pages.blocks": page.plans.length,
            "procedures.pages.failures": page.failures.length,
            "procedures.pages.refused": page.failures.filter((failure) => failure.code === "REFUSED").length,
          })),
      ),
    )
    .build();

  return [listProcedure, describeProcedure, rankProcedure, validateProcedure, drawProcedure, checkChartProcedure, proposeChartsProcedure, readPageProcedure, changePageProcedure, drawPageProcedure];
}

/** The module with an empty catalog and no page. A host gives its catalog and its store to `createPagesModule`. */
export const pagesModule: ProcedureModule = defineModule(PAGES_MODULE_NAME, createPagesProcedures());

export default pagesModule;

/**
 * This function gives the module with the settings of the host: its catalog, its source adapters, its step runner,
 * its limits and its pages.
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
