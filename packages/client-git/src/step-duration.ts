/**
 * The duration histogram of the steps of the package that are no procedure. They are the merges of work files, the checks of
 * joins, the merge probe and the network commands. Each step gives one point. The count of the points gives the rate, and the points with
 * `error.type` give the errors. A procedure call has the metrics of `@procedures/client`.
 */

import type { Attributes } from "@opentelemetry/api";
import { createDurationHistograms, errorTypeOf } from "@procedures/client/observed";

/** The name of the histogram, in seconds. */
export const GIT_STEP_DURATION = "procedure.git.step.duration";

/** The names of the attributes of a point. No attribute has a path, a branch or a text of git. */
export const GIT_STEP_ATTRIBUTES = {
  /** The name of the step, which is also the name of its span */
  step: "procedure.git.step",
  /** The end of the step, for example `merged` or `conflict` */
  outcome: "procedure.git.step.outcome",
  /** The class of a failure */
  errorType: "error.type",
} as const;

/** The bounds in seconds: from a merge in memory to a fetch of a large repository. */
const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 300];

const histogramOf = createDurationHistograms({ scope: "@procedures/git", descriptions: { [GIT_STEP_DURATION]: "The duration of one step of git, by step and outcome" }, buckets: BUCKETS });

/** The writer of the one point of a step. */
export interface StepTimer {
  /** This method writes the point of a step with an answer. An outcome with an error type is a failure. */
  end(outcome: string, errorType?: string): void;
  /** This method writes the point of a step that threw. */
  fail(error: unknown): void;
}

/** This function starts the clock of a step. */
export function startStep(step: string): StepTimer {
  const started = performance.now();
  const point = (attributes: Attributes): void => {
    histogramOf(GIT_STEP_DURATION).record((performance.now() - started) / 1000, { [GIT_STEP_ATTRIBUTES.step]: step, ...attributes });
  };
  return {
    end: (outcome, errorType) => point({ [GIT_STEP_ATTRIBUTES.outcome]: outcome, ...(errorType === undefined ? {} : { [GIT_STEP_ATTRIBUTES.errorType]: errorType }) }),
    fail: (error) => point({ [GIT_STEP_ATTRIBUTES.outcome]: "failed", [GIT_STEP_ATTRIBUTES.errorType]: errorTypeOf(error) }),
  };
}
