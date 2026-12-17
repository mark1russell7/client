/**
 * The limits of `components.draw`. The server half of a draw reads data as the caller, so each read has a bound:
 *
 * - The plan holds `maxRows` rows or fewer, in all the parts of its shape.
 * - Each step of a binding has a row limit. A step with a limit above `maxStepRows` is a problem.
 * - Each step of a binding has a time budget. A step with no budget gets `stepBudgetMs`. A budget above
 *   `maxStepBudgetMs` is a problem. A step that runs longer than its budget gives a problem, not rows.
 * - The read of the source has the time budget `readBudgetMs`.
 * - Each call of the store of the pages has the time budget `storeBudgetMs`.
 */

/** The limits of a draw. The host gives them. Each absent field gets its value from `DEFAULT_DRAW_LIMITS`. */
export interface DrawLimits {
  /** The largest count of rows of a plan, in all the parts of the shape. */
  readonly maxRows: number;
  /** The largest row limit of one step of a binding. */
  readonly maxStepRows: number;
  /** The time budget of a step with no budget, in milliseconds. */
  readonly stepBudgetMs: number;
  /** The largest time budget of one step, in milliseconds. */
  readonly maxStepBudgetMs: number;
  /** The time budget of the read of the source of a binding, in milliseconds. */
  readonly readBudgetMs: number;
  /** The time budget of each call of the store of the pages, in milliseconds. */
  readonly storeBudgetMs: number;
}

/** The default limits of a draw. */
export const DEFAULT_DRAW_LIMITS: DrawLimits = Object.freeze({
  maxRows: 10_000,
  maxStepRows: 10_000,
  stepBudgetMs: 250,
  maxStepBudgetMs: 2_000,
  readBudgetMs: 5_000,
  storeBudgetMs: 5_000,
});

/**
 * This function gives the limits of a draw: each given field, and the default for each absent field. A field that is
 * not a positive number is an error, because a draw with no bound reads all the data of a source.
 */
export function drawLimits(given: Partial<DrawLimits> = {}): DrawLimits {
  const limits = { ...DEFAULT_DRAW_LIMITS, ...given };
  for (const [name, value] of Object.entries(limits)) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      throw new RangeError(`The draw limit ${name} must be a positive finite number, found ${String(value)}`);
    }
  }
  if (limits.stepBudgetMs > limits.maxStepBudgetMs) {
    throw new RangeError(`The draw limit stepBudgetMs (${limits.stepBudgetMs}) is above maxStepBudgetMs (${limits.maxStepBudgetMs})`);
  }
  return Object.freeze(limits);
}
