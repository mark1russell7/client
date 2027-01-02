/** The policy and the reads of the procedures that read GitHub until it has an answer. */

import type { ProcedureContext } from "@procedures/client";
import { realClock } from "@mark1russell7/service/clock";
import { httpIncidentsSend, LATE_FACT_INCIDENT_RULE, openIncident, type Incident } from "../../incidents.js";
import { LATE_READ_DEFAULTS, type LateReadIo, type LateReadPolicy, type LateReads } from "../../late-reads.js";
import type { GhLateReadInput, GhLateReadOutput } from "../../types.js";
import { parseGhApiOutput } from "./api.js";
import { canPass, faultOfError } from "../../retry.js";
import { runGh } from "./shared.js";

/** The path of the repository for `gh api`: gh puts the repository of `GH_REPO` or of the folder in it. */
export const REPO_PATH = "repos/{owner}/{repo}";

/** This function gives the policy of an input: the count of the reads, the same wait between them and the time limit. */
export function latePolicyOf(input: GhLateReadInput): LateReadPolicy {
  return { reads: input.reads ?? LATE_READ_DEFAULTS.reads, backoff: { base: input.waitMs ?? LATE_READ_DEFAULTS.backoff.base, factor: 1 }, limitMs: input.limitMs };
}

/**
 * This function gives the reads of a procedure through `gh api`. A fault of GitHub that can pass, for example a 5xx status, is no
 * answer: the late read then reads again and asks for the incident. Each other failed command throws its GhError at once, because a
 * pull request that does not exist is an error, not a late answer.
 */
export function lateIoOf(input: GhLateReadInput, ctx: ProcedureContext): LateReadIo {
  const env = input.repo === undefined ? undefined : { GH_REPO: input.repo };
  return {
    clock: realClock,
    signal: ctx.signal,
    ageMs: input.ageMs,
    incident: input.incidents === true ? () => openIncident(httpIncidentsSend, { rule: LATE_FACT_INCIDENT_RULE, signal: ctx.signal }) : undefined,
    get: async (path, signal) => {
      let output: string;
      try {
        output = await runGh(["api", path, "--method", "GET"], input, signal === undefined ? ctx : { ...ctx, signal }, env);
      } catch (error) {
        const fault = faultOfError(error);
        if (fault === null || !canPass(fault)) throw error;
        return { ok: false, data: null };
      }
      return { ok: true, data: parseGhApiOutput(output) };
    },
  };
}

/** This function gives the reads and the incident of a late read as the output of a procedure. */
export function lateOutputOf({ reads, at, incident }: LateReads & { readonly incident?: Incident | undefined }): GhLateReadOutput {
  return { reads, at: at.map(Math.round), ...(incident === undefined ? {} : { incident: { name: incident.name, url: incident.url, open: incident.open } }) };
}
