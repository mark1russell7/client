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
  /** All the changes of the member. A member can write one content to two paths, and the second one is no move. */
  readonly changes: readonly PathChange[];
  /** False when the head of the member is no ancestor of the join. Then no history tells about the path. */
  readonly joined: boolean;
}

const sameId = (a: PathState | undefined, b: PathState | undefined): boolean => a?.id === b?.id;

/** True when the target has the content of the member at a different path, and that path got it by a move. */
function hasMoved(change: PathChange, id: string, { targetPaths, join, base, changes, joined }: PathFacts): boolean {
  const others = (targetPaths.get(id) ?? []).filter((path) => path !== change.path);
  // A move after the join: the join has the file at its path, and not at the other one
  if (joined && join.get(change.path)?.id === id) return others.some((path) => join.get(path)?.id !== id);
  // In the join, the history shows each move (`isLost`). A second file with the same content hides no loss
  if (joined) return false;
  return others.some((path) => base.get(path)?.id !== id && !changes.some((one) => one.path === path && one.to?.id === id));
}

const folderOf = (path: string): string => path.slice(0, path.lastIndexOf("/") + 1);

/**
 * The paths that a file of a member can have after the renames (old path to new path) of the other side. It is its own new path, or
 * its name in the new folder when no old file is in the old folder. A deleted file has only its own new path. A path that existed before, or that the member wrote, is no
 * such path.
 */
export function pathsAfter(path: string, renames: ReadonlyMap<string, string>, { target, base, changes }: Pick<PathFacts, "target" | "base" | "changes">): string[] {
  const isNew = (one: string): boolean => target.has(one) && !base.has(one) && !changes.some((change) => change.path === one);
  const own = renames.get(path);
  if (own !== undefined) return [own].filter(isNew);
  // A merge moves a file with the nearest folder above it that the other side renamed
  for (let folder = folderOf(path), isOwn = true; ; folder = folderOf(folder.slice(0, -1)), isOwn = false) {
    const folders = new Set([...renames].filter(([from]) => folderOf(from) === folder).map(([, to]) => folderOf(to)));
    if (folders.size > 0) {
      if ([...target.keys()].some((one) => (isOwn ? folderOf(one) === folder : one.startsWith(folder)) && base.has(one))) return [];
      return [...folders].map((to) => `${to}${path.slice(folder.length)}`).filter(isNew);
    }
    if (folder === "") return [];
  }
}

/** The paths to which a merge can have moved the content of a change. A merge does this when the other side renamed the folder. */
export function movePaths(change: PathChange, { targetPaths, base, joined }: PathFacts): string[] {
  const id = change.to?.id;
  return !joined || id === undefined ? [] : (targetPaths.get(id) ?? []).filter((path) => path !== change.path && base.get(path)?.id !== id);
}

/**
 * This function gives the parts of a change that the target does not have. It does not read the history. `after` has the paths
 * of the file with a new name (`pathsAfter`): the deletion or the mode of the member can be lost there.
 */
export function missingParts(change: PathChange, facts: PathFacts, after: readonly string[] = []): LostPart[] {
  const now = facts.target.get(change.path);
  if (change.to === undefined) return now === undefined && after.length === 0 ? [] : ["deletion"];
  const parts: LostPart[] = [];
  if (!sameId(change.from, change.to) && !sameId(now, change.to) && !hasMoved(change, change.to.id, facts)) parts.push(now === undefined ? "file" : "content");
  // A file with a new name has its mode there. A lost content decides first (`modeIsLost`)
  const modes = now !== undefined ? [now.mode] : parts.length > 0 ? [] : after.flatMap((path) => facts.target.get(path)?.mode ?? []);
  if (change.from?.mode !== change.to.mode && modes.some((mode) => mode !== change.to?.mode)) parts.push("mode");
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
 * The paths to which a merge moved the contents of changes: the merge has the content there, and no side of the merge had it there.
 * `after` has the paths of each file with a new name (`pathsAfter`). A new file moves only with its folder. An old file can have
 * a name that no search for renames finds, because its content is too different. Two files never have one new path.
 */
export function movesByMerge(changes: readonly PathChange[], facts: PathFacts, history: readonly PathHistory[], after: ReadonlyMap<string, readonly string[]>): Map<string, string> {
  const moves = new Map<string, string>();
  const taken = new Set<string>();
  for (const isKnown of [true, false]) {
    for (const change of changes) {
      const id = change.to?.id;
      if (id === undefined || moves.has(change.path) || (!isKnown && change.from === undefined)) continue;
      const to = movePaths(change, facts).find((path) => !taken.has(path) && (!isKnown || after.get(change.path)?.includes(path) === true) && mergedIds(path, history).includes(id));
      if (to === undefined) continue;
      moves.set(change.path, to);
      taken.add(to);
    }
  }
  return moves;
}

/**
 * True when a file that the member deleted is on the target with a new name `to`. `others` has the commits that are not in the
 * member, and `later` has the commits that come after the member. A commit of another side took the old path away, so the merge
 * kept the file. A later commit that gave the file its new name tells the same, but not when a later commit restored the file on
 * purpose. With no such commit, the join took the deletion, and the new path is only a similar file.
 */
export function keptWithNewName(path: string, to: readonly string[], others: readonly PathHistory[], later: readonly PathHistory[]): boolean {
  const does = (one: PathHistory, hasIt: (change: PathChange) => boolean): boolean => one.parents < 2 && one.changes.some(hasIt);
  const isAdded = (change: PathChange): boolean => change.from === undefined;
  const after = new Set(later.map(({ commit }) => commit));
  const took = others.filter((one) => does(one, (change) => change.path === path && change.to === undefined));
  if (took.some(({ commit }) => !after.has(commit))) return true;
  if (later.some((one) => does(one, (change) => change.path === path && isAdded(change)))) return false;
  const renames = new Set(later.filter((one) => does(one, (change) => to.includes(change.path) && isAdded(change))).map(({ commit }) => commit));
  return took.some(({ commit }) => renames.has(commit));
}

/**
 * This function tells if a missing part is a loss, and not a later change. `history` has the commits from the head of the
 * member to the join that changed the path. `carried` has the contents of merges that have the change of the member. A merge
 * that moved the file is for `movesByMerge`.
 */
export function isLost(change: PathChange, part: LostPart, facts: PathFacts, history: readonly PathHistory[], carried: ReadonlySet<string> = new Set()): boolean {
  const read = (state: PathState | undefined): string | undefined => (part === "mode" ? state?.mode : state?.id);
  const hasPart = (state: PathState | undefined): boolean => read(state) === read(change.to) || (part !== "mode" && state !== undefined && carried.has(state.id));
  const isBefore = read(facts.target.get(change.path)) === read(change.from);
  // With no history of the member, or after a join that had the path, only the state from before the member is a loss
  if (!facts.joined || hasPart(facts.join.get(change.path))) return isBefore;
  return !history.some(({ parents, changes }) => parents < 2 && changes.some((one) => one.path === change.path && hasPart(one.from) && !hasPart(one.to)));
}

/** True when the target does not have the mode of the member at the new path `to` of a file, and no later commit changed it there. */
export function modeIsLost(change: PathChange, to: string, facts: PathFacts, history: readonly PathHistory[]): boolean {
  const mode = change.to?.mode;
  return mode !== undefined && change.from?.mode !== mode && facts.target.get(to)?.mode !== mode && isLost({ ...change, path: to }, "mode", facts, history);
}

const TEXTS: Readonly<Record<LostPart, string>> = {
  file: "the target does not have this file",
  content: "the target has another content, and no later commit changed the content of the member",
  deletion: "the member deleted this file, and the target has it, or has it with a new name",
  mode: "the target has another mode, and no later commit changed the mode of the member",
};

/** The most paths that the holds of a member name. */
const MOST_PATHS = 10;

/** This function gives a hold for each lost path. After `MOST_PATHS` paths, one hold gives the count of the others. */
export function pathHolds(lost: readonly JoinLostPath[]): string[] {
  const holds = lost.slice(0, MOST_PATHS).map((one) => `${one.path}: ${TEXTS[one.lost]}`);
  return lost.length > MOST_PATHS ? [...holds, `${lost.length - MOST_PATHS} more paths of the member are lost`] : holds;
}
