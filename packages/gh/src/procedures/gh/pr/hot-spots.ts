/**
 * gh.pr.hot-spots procedure
 *
 * The files that many merged pull requests changed
 */

import { wallClock, type WallClock } from "@mark1russell7/algebra/clock";
import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { HOT_SPOT_DAYS, rankHotSpots } from "../../../hot-spots.js";
import { iso } from "../../../iso.js";
import type { GhPrHotSpotsInput, GhPrHotSpotsOutput } from "../../../types.js";
import { GhError, ghArg, ghJson, repoArgs } from "../shared.js";

/** The most pull requests of one window. */
const PULLS_MOST = 500;
/** The most files that gh gives of one pull request. */
const FILES_MOST = 100;
/** The rows of an answer when the input gives no count. */
const DEFAULT_TOP = 20;

const PULLS = z.array(z.object({ number: z.number(), mergedAt: z.string(), files: z.array(z.object({ path: z.string() })) }));

/**
 * This function counts, for each file, the merged pull requests of the window that changed it. A window with more pull requests than one
 * read gives is an error. A pull request with a cut list of files is in `cut`. The clock gives the first day of an input with no day.
 */
export async function ghPrHotSpots(input: GhPrHotSpotsInput, ctx: ProcedureContext, clock: Pick<WallClock, "now"> = wallClock()): Promise<GhPrHotSpotsOutput> {
  const since = input.since ?? iso(clock.now() - HOT_SPOT_DAYS * 86_400_000).slice(0, 10);
  const args = ["pr", "list", "--state", "merged", "--search", `merged:>=${since}`, "--limit", String(PULLS_MOST), "--json", "number,mergedAt,files", ...repoArgs(input)];
  if (input.base !== undefined) args.push("--base", ghArg("base", input.base));
  const pulls = PULLS.parse(await ghJson<unknown>(args, input, ctx));
  if (pulls.length >= PULLS_MOST) throw new GhError(`gh pr hot-spots: the window from ${since} has ${PULLS_MOST} pull requests or more. Give a later day`, 1, "");
  const commits = pulls.map((pull) => ({ pr: pull.number, at: pull.mergedAt, files: pull.files.map((file) => file.path) }));
  const rows = rankHotSpots(commits, [], { top: input.top ?? DEFAULT_TOP, limit: input.limit });
  return {
    since,
    pulls: pulls.length,
    rows: rows.map(({ file, prs, over }) => ({ file, prs, over })),
    cut: pulls.filter((pull) => pull.files.length >= FILES_MOST).map((pull) => pull.number),
  };
}
