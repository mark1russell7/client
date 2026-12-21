/**
 * The server half of `components.draw`. It checks a block and gives a draw plan, or the problems of the block.
 *
 * The steps of a draw, in order:
 *
 * 1. The id of the block names a component, as `id` or `id@major` (`resolveMajor` of splay).
 * 2. The props go through the JSON Schema of the component, before a read of a source.
 * 3. The rows come inline, or from a binding. A binding reads its source through an adapter of the host, with a time
 *    budget. Each step of the binding has a row limit and a time budget (`DrawLimits`).
 * 4. The plan holds `maxRows` rows or fewer. The draw cuts the rows above that count and records each cut.
 * 5. The rows go through the check of a shape that the component accepts (`validate` of splay).
 *
 * The functions of the catalog and of the bindings are in the entries `/catalog` and `/bind` of `@mark1russell7/splay`.
 * This file only adds the limits and the plan. No component code runs here.
 */

import { err, type Result } from "@mark1russell7/optional";
import type { Fields } from "@mark1russell7/optional/read";
import { pointerText } from "@mark1russell7/optional/schema";
import {
  bindErrorText,
  bindOnce,
  checkBinding,
  type BindError,
  type Binding,
  type SourceAdapters,
  type SourceRequest,
  type Step,
  type StepRunner,
} from "@mark1russell7/splay/bind";
import { resolveMajor, validate, type Catalog, type CatalogProblem, type ModuleAddress } from "@mark1russell7/splay/catalog";
import { SHAPES, type Shape } from "@mark1russell7/splay/shapes";
import { exposeRefusal, type ExposeRule } from "./expose.js";
import { drawLimits, type DrawLimits } from "./limits.js";

/** A block to draw: a component, its props, and its rows inline or a binding that reads them. */
export interface DrawBlock {
  /** The component: `id` or `id@major`. */
  readonly id: string;
  /** The props of the component. The default is an empty record. */
  readonly props?: unknown;
  /** The rows, inline: the data of a shape that the component accepts. */
  readonly rows?: unknown;
  /** A binding document (`Binding` of splay). The draw reads its source as the caller. */
  readonly binding?: unknown;
  /** The page state that the arguments of the binding can read. */
  readonly state?: Fields;
  /** The payload of the event that started the draw. The arguments of the binding can read it. */
  readonly event?: Fields;
}

/** A cut of rows. A viewer shows a mark for a cut, because the data is not complete. */
export interface DrawCut {
  /** The part of the shape. */
  readonly part: string;
  /** The count of the rows that stay. */
  readonly limit: number;
  /** The count of the rows before the cut. */
  readonly total: number;
  /** The index of the step of the binding that cut the rows. A cut of the row limit of the draw has no step. */
  readonly step?: number;
}

/** A draw plan: the client half mounts its module with its props and rows. */
export interface DrawPlan {
  /** The id of the component. */
  readonly id: string;
  /** The version of the record of the component. */
  readonly version: string;
  /** The major that the block names. */
  readonly major: number;
  /** How the catalog serves the major: the current record, a kept older module, or a migration of the props. */
  readonly via: "current" | "kept" | "migrated";
  /** The module that draws the block. */
  readonly module: ModuleAddress;
  /** The checked props. */
  readonly props: unknown;
  /** The checked rows. A component with no data has no rows. */
  readonly rows?: unknown;
  /** The time of the reading, as an ISO 8601 text. The page shows the age of the data from it. */
  readonly at: string;
  /** The cuts of the rows, in their order. */
  readonly cuts: readonly DrawCut[];
}

/** The result of a draw: a plan, or the problems of the block, each with the JSON Pointer of its field. */
export type DrawResult = { readonly ok: true; readonly plan: DrawPlan } | { readonly ok: false; readonly problems: readonly CatalogProblem[] };

/** The things of the host that a draw uses. */
export interface DrawHost {
  /** The catalog of the host. */
  readonly catalog: Catalog;
  /** The registry of shapes. The default is `SHAPES` of splay. */
  readonly shapes?: readonly Shape[];
  /** The adapter of each kind of source. A binding of a kind with no adapter is a problem. */
  readonly adapters?: SourceAdapters;
  /** The expose rule of the call. A binding of the kind `procedure` reads only a procedure that the rule opens. */
  readonly expose?: ExposeRule;
  /** The step runner of the host. A binding with steps needs it. */
  readonly runStep?: StepRunner;
  /** The limits. The default is `DEFAULT_DRAW_LIMITS`. */
  readonly limits?: DrawLimits;
  /** The clock of the time budgets, in milliseconds. The default is `performance.now`. */
  readonly now?: () => number;
  /** The clock of the field `at` of a plan, in milliseconds since the epoch. The default is `Date.now`. */
  readonly clock?: () => number;
}

/** The error of a read or a step that passed its time budget. */
export class DrawBudgetError extends Error {
  override readonly name = "DrawBudgetError";
  /** The code of the error. */
  readonly code = "DRAW_BUDGET";
  /** The time budget, in milliseconds. */
  readonly budgetMs: number;
  constructor(message: string, budgetMs: number) {
    super(message);
    this.budgetMs = budgetMs;
  }
}

/** This function gives one problem. */
const problem = (pointer: string, words: string): CatalogProblem => ({ pointer, words });

/** This function gives the count of the rows of the data of a shape: the sum of the lengths of its lists. */
export function rowCount(data: unknown): number {
  if (data === null || typeof data !== "object" || Array.isArray(data)) return 0;
  let count = 0;
  for (const value of Object.values(data)) if (Array.isArray(value)) count += value.length;
  return count;
}

/**
 * This function cuts the data of a shape to `maxRows` rows. The parts keep their order: the first part keeps its rows
 * first. It gives the data and a cut for each part that lost rows.
 */
export function cutRows(data: Readonly<Record<string, readonly unknown[]>>, maxRows: number): { data: Record<string, readonly unknown[]>; cuts: DrawCut[] } {
  const out: Record<string, readonly unknown[]> = {};
  const cuts: DrawCut[] = [];
  let left = maxRows;
  for (const [part, rows] of Object.entries(data)) {
    const keep = Math.min(rows.length, Math.max(left, 0));
    out[part] = keep === rows.length ? rows : rows.slice(0, keep);
    if (keep < rows.length) cuts.push({ part, limit: keep, total: rows.length });
    left -= keep;
  }
  return { data: out, cuts };
}

/**
 * The timer of a time budget. The clocks of `@mark1russell7/algebra/clock` have this form, so a test can give a fake
 * clock. The function `after` starts `run` after `ms` milliseconds, and gives the function that stops it.
 */
export interface BudgetClock {
  after(ms: number, run: () => void): () => void;
}

/** The timer of the platform: `setTimeout` and `clearTimeout`. */
const PLATFORM_TIMER: BudgetClock = {
  after: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

/** This function gives the result of `run` when it ends within `budgetMs` milliseconds, or a `DrawBudgetError`. */
export function withinBudget<T>(run: () => T | Promise<T>, budgetMs: number, what: string, clock: BudgetClock = PLATFORM_TIMER): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = clock.after(budgetMs, () => reject(new DrawBudgetError(`${what} passed its time budget of ${budgetMs} ms`, budgetMs)));
    Promise.resolve()
      .then(run)
      .then(
        (value) => {
          stop();
          resolve(value);
        },
        (error: unknown) => {
          stop();
          reject(error);
        },
      );
  });
}

/** This function gives the adapters with the read budget. A draw reads one time, so the adapters have no `subscribe`. */
function budgetedAdapters(adapters: SourceAdapters, budgetMs: number): SourceAdapters {
  const out: Record<string, SourceAdapters[string]> = {};
  for (const [kind, adapter] of Object.entries(adapters)) {
    out[kind] = { read: (request: SourceRequest) => withinBudget(() => adapter.read(request), budgetMs, `The read of the source ${kind}.${request.name}`) };
  }
  return out;
}

/**
 * This function gives the step runner with the time budget of each step. The runner of the host gets the step with its
 * budget, so it can stop the program in time. A step that runs longer than its budget gives an error and no rows.
 */
function budgetedRunner(runStep: StepRunner | undefined, limits: DrawLimits, now: () => number): StepRunner | undefined {
  if (runStep === undefined) return undefined;
  return (step, rows, context) => {
    const budgetMs = step.budgetMs ?? limits.stepBudgetMs;
    const start = now();
    const result = runStep({ ...step, budgetMs }, rows, context);
    const spent = now() - start;
    if (spent > budgetMs) return err(`the step ran ${Math.round(spent)} ms, more than its time budget of ${budgetMs} ms`);
    return result;
  };
}

/** This function gives the problems of the limits of the steps of a binding. */
function stepProblems(steps: readonly Step[], limits: DrawLimits): CatalogProblem[] {
  const out: CatalogProblem[] = [];
  steps.forEach((step, index) => {
    if (step.limit > limits.maxStepRows) {
      out.push(problem(`/binding/steps/${index}/limit`, `expected a row limit of ${limits.maxStepRows} or less, found ${step.limit}`));
    }
    if (step.budgetMs !== undefined && step.budgetMs > limits.maxStepBudgetMs) {
      out.push(problem(`/binding/steps/${index}/budgetMs`, `expected a time budget of ${limits.maxStepBudgetMs} ms or less, found ${step.budgetMs}`));
    }
  });
  return out;
}

/** This function gives the problem of a bind error, with the JSON Pointer in the block. */
function bindProblem(error: BindError): CatalogProblem {
  const base = error.stage === "shape" ? "/rows" : error.stage === "source" ? "/binding/source" : "/binding";
  return problem(`${base}${pointerText(error.path)}`, bindErrorText(error));
}

/**
 * This function gives the part of each step: its field `part`, or the one mapped part of the binding.
 */
function partOf(step: Step, binding: Binding): string | undefined {
  if (step.part !== undefined) return step.part;
  const parts = Object.keys(binding.map);
  return parts.length === 1 ? parts[0] : undefined;
}

/** The rows of a binding, read as the caller. */
export interface BoundRows {
  readonly data: Readonly<Record<string, readonly unknown[]>>;
  readonly cuts: readonly DrawCut[];
}

/** This function reads the rows of a binding, with the limits of the draw. */
export async function readBinding(definition: unknown, block: DrawBlock, host: DrawHost, limits: DrawLimits): Promise<Result<BoundRows, CatalogProblem[]>> {
  const shapes = host.shapes ?? SHAPES;
  const checked = checkBinding(definition, shapes);
  if (checked.tag === "err") return err([bindProblem({ ...checked.error, stage: "binding" })]);
  const binding = checked.value;
  const closed = exposeRefusal(binding.source, host.expose);
  if (closed !== undefined) return err([problem("/binding/source/name", closed)]);
  const steps = binding.steps ?? [];
  const limitProblems = stepProblems(steps, limits);
  if (limitProblems.length > 0) return err(limitProblems);

  const runStep = budgetedRunner(host.runStep, limits, host.now ?? (() => performance.now()));
  const bound = await bindOnce(binding, budgetedAdapters(host.adapters ?? {}, limits.readBudgetMs), {
    shapes,
    ...(runStep === undefined ? {} : { runStep }),
    ...(block.state === undefined ? {} : { state: block.state }),
    ...(block.event === undefined ? {} : { event: block.event }),
  });
  if (bound.tag === "err") return err([bindProblem(bound.error)]);

  // The gate of the row limit of each step: the rows of a part are no more than the limit of its last step
  const lastStep = new Map<string, { index: number; limit: number }>();
  steps.forEach((step, index) => {
    const part = partOf(step, binding);
    if (part !== undefined) lastStep.set(part, { index, limit: step.limit });
  });
  const over: CatalogProblem[] = [];
  for (const [part, rows] of Object.entries(bound.value.data)) {
    const last = lastStep.get(part);
    if (last !== undefined && rows.length > last.limit) {
      over.push(problem(`/binding/steps/${last.index}/limit`, `the step gave ${rows.length} rows of the part ${part}, more than its limit of ${last.limit}`));
    }
  }
  if (over.length > 0) return err(over);
  const cuts = bound.value.cuts.map((cut): DrawCut => ({ part: cut.part, limit: cut.limit, total: cut.total, step: cut.step }));
  return { tag: "ok", value: { data: bound.value.data, cuts } };
}

/**
 * This function draws a block: it gives a draw plan, or the problems of the block. Each problem has the JSON Pointer
 * of its field in the block, for example `/props/title`, `/rows/points/3/value` or `/binding/steps/0/limit`.
 *
 * @param host - The catalog, the adapters, the step runner and the limits of the host.
 * @param block - The block.
 */
export async function drawBlock(host: DrawHost, block: DrawBlock): Promise<DrawResult> {
  const limits = host.limits ?? drawLimits();
  const shapes = host.shapes ?? SHAPES;
  const resolved = resolveMajor(host.catalog, block.id, block.props === undefined ? {} : block.props);
  if (resolved.tag === "err") return { ok: false, problems: resolved.error.map((p) => (p.pointer === "" ? { ...p, pointer: "/id" } : p)) };
  const { record, major, via, module, schema, props } = resolved.value;
  // A kept older major has its own props schema: the check uses it in the place of the schema of the record
  const catalog: Catalog = via === "kept" ? [{ ...record, props: schema }] : host.catalog;

  // The props come before a read of a source
  const propProblems = validate(catalog, record.id, props, undefined, shapes).filter((p) => p.pointer === "/props" || p.pointer.startsWith("/props/"));
  if (propProblems.length > 0) return { ok: false, problems: propProblems };

  let rows: unknown = block.rows;
  let cuts: readonly DrawCut[] = [];
  if (block.binding !== undefined) {
    if (block.rows !== undefined) return { ok: false, problems: [problem("/binding", "expected rows or a binding, found both")] };
    const read = await readBinding(block.binding, block, host, limits);
    if (read.tag === "err") return { ok: false, problems: read.error };
    const cut = cutRows(read.value.data, limits.maxRows);
    rows = cut.data;
    cuts = [...read.value.cuts, ...cut.cuts];
  } else if (rowCount(block.rows) > limits.maxRows) {
    return { ok: false, problems: [problem("/rows", `expected ${limits.maxRows} rows or fewer, found ${rowCount(block.rows)}`)] };
  }

  const problems = validate(catalog, record.id, props, rows, shapes);
  if (problems.length > 0) return { ok: false, problems };
  const at = new Date((host.clock ?? Date.now)()).toISOString();
  return {
    ok: true,
    plan: { id: record.id, version: record.version, major, via, module, props, ...(rows === undefined ? {} : { rows }), at, cuts },
  };
}
