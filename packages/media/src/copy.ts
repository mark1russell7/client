/**
 * The second copy of a media store: the entry `./copy`. It has the copy, the verify check, the repair, their procedures and
 * the loop of a scheduled run. It operates in Node.js only. The host gives the two blob stores, with their folders and keys.
 */

import type { BlobStore } from "@mark1russell7/backup";
import { quantity, type Quantity } from "@mark1russell7/quantity";
import { loop, pollSchedule, type Loop, type LoopOptions } from "@mark1russell7/service/loop";
import type { MediaCopyChecks } from "./copy-checks.js";
import { runMediaCopy } from "./store-copy.js";

export {
  COPY_BROKEN,
  copyMedia,
  MediaCopyError,
  repairMedia,
  runMediaCopy,
  verifyMedia,
  type MediaCopyName,
  type MediaCopyOptions,
  type MediaCopyProblem,
  type MediaCopyResult,
  type MediaCopyRun,
  type MediaCopyRunOptions,
  type MediaRepairResult,
  type MediaVerifyOptions,
  type MediaVerifyResult,
} from "./store-copy.js";
export type { MediaCopyChecks } from "./copy-checks.js";
export * from "./copy-module.js";

/** The options of `mediaCopyLoop()`. */
export interface MediaCopyLoopOptions extends Omit<LoopOptions, "name"> {
  /** The name of the loop in its records. The default is `media.copy`. */
  readonly name?: string | undefined;
  /** The time between two rounds. The default is 24 hours. */
  readonly interval?: Quantity | undefined;
  /** The time limit of one round. The default is 6 hours. */
  readonly timeout?: Quantity | undefined;
  /** The budget of the check of one round, as in `runMediaCopy()`. The default is a check of each file in each round. */
  readonly checks?: MediaCopyChecks | undefined;
}

/**
 * This function makes the loop of the scheduled copy. Each round is `runMediaCopy()` with `strict`. Thus a round fails
 * while one of the two copies has a lost or bad file. The host starts and stops the loop.
 */
export function mediaCopyLoop(first: BlobStore, second: BlobStore, options: MediaCopyLoopOptions = {}): Loop {
  const { name = "media.copy", interval = quantity(24, "h"), timeout = quantity(6, "h"), checks, ...rest } = options;
  return loop(
    pollSchedule({ interval, jitter: 0.1, timeout }),
    async ({ signal }) => {
      await runMediaCopy(first, second, { signal, strict: true, checks });
    },
    { ...rest, name },
  );
}
