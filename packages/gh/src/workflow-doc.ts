/**
 * The parsed document of a workflow file: its triggers, its jobs and its steps. `workflow-rules.ts` and `scheduled-runs.ts` read a
 * workflow through these functions. The caller gives the YAML parser, so this module loads none.
 */

import { isRecord } from "@mark1russell7/optional/read";

/** The parser of a YAML text. It gives the value of the document. */
export type WorkflowYaml = (text: string) => unknown;

/** A mapping of a workflow document. */
export type WorkflowMap = Readonly<Record<string, unknown>>;

/** This function gives the triggers of a workflow by their event. The one-event form and the list form give triggers with no filter. */
export function triggersOf(doc: WorkflowMap): WorkflowMap {
  // YAML 1.1 reads the key `on` as the boolean true, so a parser of that version gives the key "true".
  const on = doc["on"] ?? doc["true"];
  if (isRecord(on)) return on;
  if (typeof on === "string") return { [on]: null };
  return Array.isArray(on) ? Object.fromEntries(on.map((event) => [String(event), null])) : {};
}

/** This function gives the jobs of a workflow by their id. */
export function jobsOf(doc: WorkflowMap): [string, WorkflowMap][] {
  const jobs = isRecord(doc["jobs"]) ? doc["jobs"] : {};
  return Object.entries(jobs).map(([id, job]) => [id, isRecord(job) ? job : {}]);
}

/** This function gives the steps of a job. */
export function stepsOf(job: WorkflowMap): WorkflowMap[] {
  return Array.isArray(job["steps"]) ? job["steps"].filter(isRecord) : [];
}

/**
 * This function tells if a value of `uses` names an action or a workflow by the end of its path, for example `/nightly-tick`. The path is the
 * text before the `@`, so an action of the same repository with no version also matches.
 */
export function usesPath(uses: unknown, end: string): boolean {
  return typeof uses === "string" && uses.split("@", 1)[0]!.endsWith(end);
}
