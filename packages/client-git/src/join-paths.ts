/**
 * The paths of a member that a join lost. The comparison of lines (`join-check.ts`) does not see a binary file, a file
 * with short lines only, a mode or a deletion. This file compares the state of each path: its mode and the id of its content.
 *
 * A path is lost when the target has another state and no commit after the head of the member changed it. A merge that
 * selected another side is no such commit. A merge can also combine the sides. Then a commit that changes the combined
 * content is a later change too.
 */

/** One state of a path: its mode and the id of its content. No state is a path that does not exist. */
export interface PathState {
  readonly mode: string;
  readonly id: string;
}

/** The change of a path in a raw diff. */
export interface PathChange {
  readonly path: string;
  readonly from: PathState | undefined;
  readonly to: PathState | undefined;
}

/** The part of a change that the target does not have. */
export type LostPart = "file" | "content" | "deletion" | "mode";

/** A path of a member that the target does not have as the member made it. */
export interface JoinLostPath {
  path: string;
  /** `file`: no such file. `content`: another content. `deletion`: the file is still there. `mode`: another mode. */
  lost: LostPart;
}

/** The paths of a member: the count that the check compared, and the lost ones. */
export interface JoinPaths {
  readonly compared: number;
  readonly lost: readonly JoinLostPath[];
}

const RAW = /^:(\d+) (\d+) ([0-9a-f]+) ([0-9a-f]+) [A-Z]\d*$/;
const stateOf = (mode: string, id: string): PathState | undefined => (/^0+$/.test(mode) ? undefined : { mode, id });

/** This function reads the output of `git diff --raw -z --no-abbrev`. */
export function rawChanges(output: string): PathChange[] {
  const fields = output.split("\0");
  const changes: PathChange[] = [];
  for (let at = 0; at + 1 < fields.length; at += 2) {
    const raw = RAW.exec(fields[at]!);
    if (raw === null) throw new Error(`git gave a raw diff that this package does not read: ${fields[at]!.slice(0, 80)}`);
    changes.push({ path: fields[at + 1]!, from: stateOf(raw[1]!, raw[3]!), to: stateOf(raw[2]!, raw[4]!) });
  }
  return changes;
}

/** This function reads the output of `git ls-tree -r -z`: the state of each path of a tree. */
export function treeStates(output: string): Map<string, PathState> {
  const states = new Map<string, PathState>();
  for (const record of output.split("\0")) {
    const tab = record.indexOf("\t");
    if (tab < 0) continue;
    const [mode = "", , id = ""] = record.slice(0, tab).split(" ");
    states.set(record.slice(tab + 1), { mode, id });
  }
  return states;
}

/** The changes of a commit against one parent, with the count of the parents. A merge has one record for each parent that differs. */
export interface PathHistory {
  readonly commit: string;
  readonly parents: number;
  readonly changes: readonly PathChange[];
}

/** The mark of a commit in the output of a log with `RAW_LOG_FORMAT`. */
const COMMIT = "\u0001";

/** The format of the log that `rawHistory` reads: each commit and its parents. */
export const RAW_LOG_FORMAT: string = `--format=${COMMIT}%H %P`;

/** This function reads the output of `git log --diff-merges=separate --raw -z --no-abbrev` with `RAW_LOG_FORMAT`. */
export function rawHistory(output: string): PathHistory[] {
  return output
    .split(COMMIT)
    .slice(1)
    .map((part) => {
      // git puts a NUL or a line end between the format and the first change
      const at = part.indexOf(":");
      const head = at < 0 ? part : part.slice(0, at);
      const [commit = "", ...parents] = head.split(/[^0-9a-f]+/).filter((id) => id !== "");
      return { commit, parents: parents.length, changes: at < 0 ? [] : rawChanges(part.slice(at).replace(/\0+$/, "\0")) };
    });
}

/** What the decision of a path reads. */
export interface PathFacts {
  readonly target: ReadonlyMap<string, PathState>;
  readonly join: ReadonlyMap<string, PathState>;
  /** The paths of each content of the target. A file that moved is not lost. */
  readonly targetPaths: ReadonlyMap<string, readonly string[]>;
  /** The state of each path before the member. A path that had the content already is no move. */
  readonly base: ReadonlyMap<string, PathState>;
  /** False when the head of the member is no ancestor of the join. Then no history tells about the path. */
  readonly joined: boolean;
}

const sameId = (a: PathState | undefined, b: PathState | undefined): boolean => a?.id === b?.id;

/** The ids of a file with no byte (SHA-1 and SHA-256). Each such file has the same content, so the content does not show a move. */
const EMPTY: ReadonlySet<string> = new Set(["e69de29bb2d1d6434b8b29ae775ad8c2e48c5391", "473a0f4c3be8a93681a267e3b1e9a7dcda1185436fe141f7749120a303721813"]);

/** True when the target has the content of the member at a different path, and that path did not have it before the member. */
function hasMoved(change: PathChange, id: string, { targetPaths, base, joined }: PathFacts): boolean {
  // In a join, the history shows the move of an empty file
  if (joined && EMPTY.has(id)) return false;
  return (targetPaths.get(id) ?? []).some((path) => path !== change.path && base.get(path)?.id !== id);
}

/** This function gives the parts of a change that the target does not have. It does not read the history. */
export function missingParts(change: PathChange, facts: PathFacts): LostPart[] {
  const now = facts.target.get(change.path);
  if (change.to === undefined) return now === undefined ? [] : ["deletion"];
  const parts: LostPart[] = [];
  if (!sameId(change.from, change.to) && !sameId(now, change.to) && !hasMoved(change, change.to.id, facts)) parts.push(now === undefined ? "file" : "content");
  if (now !== undefined && change.from?.mode !== change.to.mode && now.mode !== change.to.mode) parts.push("mode");
  return parts;
}

/**
 * This function gives the contents that a merge made for a path: the content of the merge is not the content of one of its
 * parents. Such a content can have the change of the member. The caller reads the content to know it.
 */
export function mergedIds(path: string, history: readonly PathHistory[]): string[] {
  const merges = new Map<string, { id: string; differs: number; parents: number }>();
  for (const { commit, parents, changes } of history) {
    const to = parents < 2 ? undefined : changes.find((one) => one.path === path)?.to;
    if (to !== undefined) merges.set(commit, { id: to.id, differs: (merges.get(commit)?.differs ?? 0) + 1, parents });
  }
  return [...new Set([...merges.values()].filter((merge) => merge.differs === merge.parents).map((merge) => merge.id))];
}

/**
 * This function tells if a missing part is a loss, and not a later change. `history` has the commits from the head of the
 * member to the join that changed the path. `carried` has the contents of merges that have the change of the member.
 */
export function isLost(change: PathChange, part: LostPart, facts: PathFacts, history: readonly PathHistory[], carried: ReadonlySet<string> = new Set()): boolean {
  const read = (state: PathState | undefined): string | undefined => (part === "mode" ? state?.mode : state?.id);
  const hasPart = (state: PathState | undefined): boolean => read(state) === read(change.to) || (part !== "mode" && state !== undefined && carried.has(state.id));
  const isBefore = read(facts.target.get(change.path)) === read(change.from);
  // With no history of the member, or after a join that had the path, only the state from before the member is a loss
  if (!facts.joined || hasPart(facts.join.get(change.path))) return isBefore;
  return !history.some(({ parents, changes }) => parents < 2 && changes.some((one) => one.path === change.path && hasPart(one.from) && !hasPart(one.to)));
}

const TEXTS: Readonly<Record<LostPart, string>> = {
  file: "the target does not have this file",
  content: "the target has another content, and no later commit changed the content of the member",
  deletion: "the member deleted this file, and the target has it",
  mode: "the target has another mode, and no later commit changed the mode of the member",
};

/** The most paths that the holds of a member name. */
const MOST_PATHS = 10;

/** This function gives a hold for each lost path. After `MOST_PATHS` paths, one hold gives the count of the others. */
export function pathHolds(lost: readonly JoinLostPath[]): string[] {
  const holds = lost.slice(0, MOST_PATHS).map((one) => `${one.path}: ${TEXTS[one.lost]}`);
  return lost.length > MOST_PATHS ? [...holds, `${lost.length - MOST_PATHS} more paths of the member are lost`] : holds;
}
