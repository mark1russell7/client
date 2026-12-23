/**
 * The versions and the proposals of a saved app, on the entry `/versions` of `@mark1russell7/coeval`. The module has no I/O.
 *
 * - The documents have the forms of coeval, with the name of the app in the field `app`.
 * - The head version of an app is its version with the highest number. An app with no version has the head 0.
 * - The manifest of the saved app is the document of the head version. A replay of the versions gives each older one.
 */

import { proposalId, replayAt, replayProblemText, versionId, type ProposalDecision, type ProposalDoc, type ProposalEnd, type VersionDoc } from "@mark1russell7/coeval/versions";
import { APP_CHANGES, appChangePointer, appChangesFit, appChangeText, applyAppChanges, type AppChange } from "../changes.js";
import type { AppManifest } from "../types.js";
import { changeNeeds, keptOf, neededByAll } from "./links.js";

/** A version of an app: its number, its time, its person and the typed changes from the version before. */
export type AppVersionDoc = VersionDoc<AppChange, "app">;

/** A proposal for an app: typed changes against a version, with one decision for each change. */
export type AppProposalDoc = ProposalDoc<AppChange, "app">;

/** The versions and the proposals of one app, in the order of their numbers. */
export interface AppHistoryDocs {
  /** The versions, from the oldest one. */
  readonly versions: readonly AppVersionDoc[];
  /** The proposals, from the oldest one. */
  readonly proposals: readonly AppProposalDoc[];
  /** The number of the head version: 0 for an app with no version. */
  readonly head: number;
}

/** One version of an app in the answer of `apps.history`. */
export interface AppVersionRow {
  /** The number of the version. */
  readonly version: number;
  /** The time of the version. */
  readonly at: string;
  /** The person who made the version. */
  readonly by: string;
  /** The words of each change from the version before. */
  readonly words: readonly string[];
}

/** A problem of a manifest in an answer: the JSON Pointer of the bad part, its words and its code. */
export interface ManifestProblem {
  /** The JSON Pointer of the bad part. */
  readonly pointer: string;
  /** The words of the problem. */
  readonly message: string;
  /** The code of the problem, for example `unknown-shape`. */
  readonly code?: string;
}

/** One proposal of an app in the answer of `apps.history`. */
export interface AppProposalRow {
  /** The number of the proposal. */
  readonly number: number;
  /** The version that the proposal is against. */
  readonly base: number;
  /** The time of the proposal. */
  readonly at: string;
  /** The person or the agent that made the proposal. */
  readonly by: string;
  /** The reason that the writer gives. */
  readonly note: string;
  /** The words of each change. */
  readonly words: readonly string[];
  /** The decision for each change: `open`, `kept` or `dropped`. */
  readonly decisions: readonly ProposalDecision[];
  /** For each change of an open proposal: true when it fits the head version with only the changes that it needs. A decided proposal has none. */
  readonly fits?: readonly boolean[];
  /** For each change of an open proposal: the positions of the changes that it needs. */
  readonly needs?: readonly (readonly number[])[];
  /** The positions of the changes of an open proposal that each other change needs: the identity of a new app. */
  readonly always?: readonly number[];
  /** The time, the person and the version of the decision. An open proposal has none. */
  readonly decided?: ProposalEnd;
}

/** This function puts the documents of one app in the order of their numbers, and gives the head version. */
export function historyOf(versions: readonly AppVersionDoc[], proposals: readonly AppProposalDoc[]): AppHistoryDocs {
  const inOrder = [...versions].sort((a, b) => a.version - b.version);
  return { versions: inOrder, proposals: [...proposals].sort((a, b) => a.number - b.number), head: inOrder.at(-1)?.version ?? 0 };
}

/** This function gives the manifest of an app at a version, or the words of the reason that the replay fails. Version 0 is the empty manifest. */
export function manifestAt(docs: Pick<AppHistoryDocs, "versions">, version: number): { readonly manifest: AppManifest } | { readonly problem: string } {
  const replay = replayAt(APP_CHANGES, docs.versions, version);
  return replay.tag === "ok" ? { manifest: replay.value } : { problem: replayProblemText(APP_CHANGES, replay.error) };
}

/** This function gives a version document. */
export const versionDoc = (app: string, version: number, changes: readonly AppChange[], by: string, at: string): AppVersionDoc => ({ app, id: versionId(app, version), version, changes, at, by });

/** This function gives the document of a new proposal. Each change is open. */
export const proposalDoc = (app: string, number: number, base: number, changes: readonly AppChange[], by: string, at: string, note: string): AppProposalDoc => ({
  app,
  id: proposalId(app, number),
  number,
  base,
  changes,
  at,
  by,
  note,
  decisions: changes.map(() => "open" as const),
});

/** This function gives the words of each change, from the value that the change holds. For a list that fits, they are the words of `changeWords` of coeval, with no apply. */
const wordsOf = (changes: readonly AppChange[]): string[] => changes.map((change) => appChangeText(change));

/** This function gives the fit and the needs of each change of an open proposal, and the changes that each other one needs. */
export function openFacts(changes: readonly AppChange[], head: AppManifest): Required<Pick<AppProposalRow, "fits" | "needs" | "always">> {
  const needs = changeNeeds(changes, head);
  return { fits: appChangesFit(head, needs.map((those, at) => keptOf(changes, new Set([at, ...those])))), needs, always: neededByAll(changes, head) };
}

/** This function gives the rows of the history of an app, the newest first. Each open proposal comes before each decided one. */
export function historyRows(docs: AppHistoryDocs, head: AppManifest): { readonly versions: AppVersionRow[]; readonly proposals: AppProposalRow[] } {
  const versions = docs.versions.map(({ version, at, by, changes }) => ({ version, at, by, words: wordsOf(changes) })).reverse();
  const proposals = docs.proposals
    .map(({ number, base, at, by, note, changes, decisions, decided }): AppProposalRow => ({ number, base, at, by, note, words: wordsOf(changes), decisions, ...(decided === undefined ? openFacts(changes, head) : { decided }) }))
    .sort((a, b) => Number(a.decided !== undefined) - Number(b.decided !== undefined) || b.number - a.number);
  return { versions, proposals };
}

/** The problems of an open proposal: those of each change, and those that no change gives. */
export interface OpenChecks {
  /** The problems of the item of each change, in the order of the changes. */
  readonly checks: readonly (readonly ManifestProblem[])[];
  /** The problems that no change of the proposal gives. */
  readonly problems: readonly ManifestProblem[];
}

/**
 * This function checks the manifest that an open proposal gives, with each change that fits. Each problem goes to the change that gives its part.
 *
 * @param changes - The changes of the proposal.
 * @param head - The manifest of the head version.
 * @param check - The check of the host for a manifest.
 * @param fits - The fit of each change. The default is a new calculation.
 */
export function openChecks(changes: readonly AppChange[], head: AppManifest, check: (manifest: AppManifest) => readonly ManifestProblem[], fits: readonly boolean[] = openFacts(changes, head).fits): OpenChecks {
  const checks = changes.map((): ManifestProblem[] => []);
  const applied = applyAppChanges(head, keptOf(changes, new Set(changes.keys().filter((at) => fits[at]!))));
  // Two changes can each fit alone and not together. Then the words of the misfit are the one problem.
  if (applied.tag === "err") return { checks, problems: applied.error };
  const manifest = applied.value;
  const places = new Map(changes.flatMap((change, at) => (fits[at]! ? [[appChangePointer(manifest, change), at] as const] : [])));
  const problems: ManifestProblem[] = [];
  for (const problem of check(manifest)) {
    let place = problem.pointer;
    while (place !== "" && !places.has(place)) place = place.slice(0, place.lastIndexOf("/"));
    const at = place === "" ? undefined : places.get(place);
    (at === undefined ? problems : checks[at]!).push(problem);
  }
  return { checks, problems };
}
