/**
 * The root of the file procedures: one folder that confines each path (roadmap R33).
 *
 * This file is the `./root` entry of the package: the rules without the procedures. Another
 * package that confines its own paths imports them, for example `@procedures/archive`.
 *
 * `createFsModule({ root })` sends each path of an input through `inRoot()`:
 * - A relative path starts at the root, not at the working folder of the process.
 * - A path outside the root gives `FORBIDDEN` with the reason `outside-root`. This includes a
 *   path that goes up with `..`, an absolute path outside the root, a path on another drive, and
 *   a symlink or a junction that leads out of the root.
 * - The check uses the real path (`fs.realpath`) of the path. For a path that does not exist, it
 *   uses the real path of the nearest existing ancestor. So a symlinked parent folder cannot
 *   lead a write or a `mkdir` out of the root.
 * - A relative target of a symlink starts at the real folder of the link, not at the text of the
 *   path. A `..` in the target follows the rule of the system (`link-target.ts`).
 * - On Windows, a network path (`\\host\share\name`) or a device path (`\\.\pipe\name`) of
 *   another share than the root is outside. The check refuses it before it opens the path, because
 *   an open of a network path connects to its host.
 * - The procedure gets the absolute path, so the paths of the output are absolute.
 *
 * A delete, a move and a copy change the entry at a path and not the target of its last link. So
 * `entryInRoot()` examines the entry itself, and it refuses the root as the entry.
 *
 * On Windows, the comparison ignores the case of the letters, and `/` and `\` are the same.
 *
 * A check and the operation of a call start in one hold of the roots (`root-hold.ts`). So the
 * operation reads the links that the check read.
 */

import { readlink, realpath } from "node:fs/promises";
import { basename, dirname, join, parse, resolve, sep, win32 } from "node:path";
import { isInside } from "@mark1russell7/files";
import { InvocationError, withPrivateMessage, type ProcedurePath } from "@procedures/client";
import { isMissing, linkDestination } from "./link-target.js";
import { DEFAULT_ROOT_WAIT_MS, holdRoots, type HoldWaitOptions, type RootHoldMode } from "./root-hold.js";
import { throwIfStopped } from "./stop.js";

export { DEFAULT_ROOT_WAIT_MS, holdRoots, type HoldOptions, type HoldWaitOptions, type RootHoldMode } from "./root-hold.js";

/** The reason of the `FORBIDDEN` error for a path outside the root. */
export const OUTSIDE_ROOT = "outside-root";

/** The maximum number of symlinks that one check follows. After it, the check fails with `ELOOP`. */
const MAX_LINKS = 40;

/**
 * This function tells if `path` is `folder` or a path in `folder`. The two paths are absolute.
 * On Windows, the case of the letters is not significant. Its home is `@mark1russell7/files`.
 */
export { isInside };

/** The target of a symlink, or undefined when the path is not a symlink or does not exist. */
async function linkTarget(path: string): Promise<string | undefined> {
  try {
    return await readlink(path);
  } catch (error) {
    // EINVAL: the path is not a symlink
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EINVAL" || isMissing(error)) return undefined;
    throw error;
  }
}

/**
 * This function gives the real path of an absolute path. For a path that does not exist, it
 * gives the real path of the nearest existing ancestor and the rest of the path. A symlink whose
 * target does not exist leads to its target, because a write follows it.
 */
export async function realPathOf(path: string, links = 0): Promise<string> {
  const rest: string[] = [];
  let current = path;
  for (;;) {
    try {
      return join(await realpath(current), ...rest);
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
    const target = await linkTarget(current);
    if (target !== undefined) {
      if (links >= MAX_LINKS) {
        const loop = new Error(`Too many symlinks in the path ${path}`) as NodeJS.ErrnoException;
        loop.code = "ELOOP";
        throw loop;
      }
      return join(await realPathOf(await linkDestination(current, target), links + 1), ...rest);
    }
    const parent = dirname(current);
    // No ancestor exists, for example a drive that is not there
    if (parent === current) return join(current, ...rest);
    rest.unshift(basename(current));
    current = parent;
  }
}

/** A root: the absolute path that the host gave, and its real path. */
export interface ResolvedRoot {
  folder: string;
  real: string;
}

/**
 * This function gives the share of a network or device path of Windows, in lower case. For
 * `\\host\share\x` and `\\?\UNC\host\share\x` it gives `host\share`. For `\\.\pipe\x` it gives
 * `.\pipe`. For each other path it gives undefined.
 */
function windowsShare(path: string): string | undefined {
  const normal = win32.normalize(path);
  if (!normal.startsWith("\\\\")) return undefined;
  const parts = normal.slice(2).split("\\");
  // `\\?\C:\x` is the long form of `C:\x`, and not a share. `\\.\C:` stays a device.
  if (parts[0] === "?" && /^[a-z]:$/i.test(parts[1] ?? "")) return undefined;
  const device = parts[0] === "?" || parts[0] === ".";
  const start = device && parts[1]?.toLowerCase() === "unc" ? 2 : 0;
  return parts.slice(start, start + 2).join("\\").toLowerCase();
}

/**
 * This function tells if an absolute path is a network or device path of Windows on another share
 * than the root. An open of a network path connects to its host, so the root check refuses such
 * a path before it opens it. On other systems, the result is false.
 */
export function isOtherShare(root: ResolvedRoot, absolute: string, platform: NodeJS.Platform = process.platform): boolean {
  if (platform !== "win32") return false;
  const share = windowsShare(absolute);
  return share !== undefined && share !== windowsShare(root.folder) && share !== windowsShare(root.real);
}

/**
 * This function gives the absolute path and the real path of a root. The root must exist. The
 * error of a missing root names `owner`, for example "the archive procedures".
 */
export async function resolveRoot(root: string, owner = "the file procedures"): Promise<ResolvedRoot> {
  const folder = resolve(root);
  try {
    return { folder, real: await realpath(folder) };
  } catch (error) {
    if (!isMissing(error)) throw error;
    const missing = new Error(`The root of ${owner} does not exist: ${folder}`) as NodeJS.ErrnoException;
    missing.code = "ENOENT";
    throw missing;
  }
}

/** This function tells if two real paths are the same. On Windows, the case of the letters is not significant. */
export function isSamePath(left: string, right: string): boolean {
  return isInside(left, right) && isInside(right, left);
}

/** The `FORBIDDEN` error for a path outside the root. */
export function outsideRoot(procedure: ProcedurePath, message: string): InvocationError {
  // The message has the path of the caller and the folder of the host, so no span and no log record gets it
  return withPrivateMessage(new InvocationError("FORBIDDEN", `${procedure.join(".")}: ${message}`, procedure, OUTSIDE_ROOT));
}

/** True for the `FORBIDDEN` error of a path outside the root. */
export function isOutsideRoot(error: unknown): boolean {
  // Not by the class: a second copy of the client package has a class of its own
  const { code, reason } = (error ?? {}) as { code?: unknown; reason?: unknown };
  return code === "FORBIDDEN" && reason === OUTSIDE_ROOT;
}

/**
 * This function tells if the real path of an absolute path is in the root. It follows each
 * symlink of the path, also a symlink whose target does not exist. A network or device path of
 * another share (`isOtherShare`) is outside, and the function does not open it.
 */
export async function realPathIsInside(root: ResolvedRoot, absolute: string): Promise<boolean> {
  if (isOtherShare(root, absolute)) return false;
  return isInside(root.real, await realPathOf(absolute));
}

/**
 * This function gives the absolute path of `path` in the root. A relative path starts at `base`,
 * and the default `base` is the root. The real path decides: a path whose real path is outside the
 * real path of the root gives `FORBIDDEN` with the reason `outside-root`.
 */
export async function inRoot(root: ResolvedRoot, path: string, procedure: ProcedurePath, base: string = root.folder): Promise<string> {
  const absolute = resolve(base, path);
  await checkPlace(root, absolute, path, procedure);
  return absolute;
}

/** This function refuses an absolute path outside the root. The error shows `path`, the path of the call. */
async function checkPlace(root: ResolvedRoot, absolute: string, path: string, procedure: ProcedurePath): Promise<void> {
  // The real path of a network path opens a connection to its host, so this check comes first
  if (isOtherShare(root, absolute)) {
    throw outsideRoot(procedure, `the path ${JSON.stringify(path)} is a network or device path outside the root ${root.folder}`);
  }
  const real = await realPathOf(absolute);
  // A path counts as inside by its given form or by its real form. On Windows, the two forms of a
  // folder can differ by more than the links: a short 8.3 name (RUNNER~1) has a long real name.
  if (!isInside(root.folder, absolute) && !isInside(root.real, absolute) && !isInside(root.real, real)) {
    throw outsideRoot(procedure, `the path ${JSON.stringify(path)} is outside the root ${root.folder}`);
  }
  if (!isInside(root.real, real)) {
    throw outsideRoot(procedure, `the path ${JSON.stringify(path)} leads out of the root ${root.folder} through a symlink`);
  }
}

/** The options of `entryInRoot()`. */
export interface EntryInRootOptions {
  /**
   * With `true`, the entry can be a symlink that leads out of the root. This is correct only for an operation
   * that never opens the target, for example a delete. The default is `false`.
   */
  readonly leadsOut?: boolean | undefined;
}

/**
 * This function gives the absolute path of an entry that a procedure removes, moves or replaces.
 * It does the check of `inRoot()`, and it also examines the entry itself, because these operations
 * do not follow the last link of the path:
 * - The entry must be in the root. A link outside the root that leads into the root is refused.
 * - The entry must not be the root.
 *
 * With `leadsOut`, the place of the entry decides, and not the target of its last link.
 */
export async function entryInRoot(root: ResolvedRoot, path: string, procedure: ProcedurePath, options: EntryInRootOptions = {}): Promise<string> {
  const given = resolve(root.folder, path);
  // The folder of the entry gets the full check, and the entry itself is examined below. A root has no such folder.
  const byFolder = options.leadsOut === true && !isSamePath(given, root.folder) && !isSamePath(given, root.real);
  if (byFolder) await checkPlace(root, dirname(given), path, procedure);
  const absolute = byFolder ? given : await inRoot(root, path, procedure);
  const isFolder = isSamePath(absolute, root.folder);
  const entry = isFolder ? root.real : join(await realPathOf(dirname(absolute)), basename(absolute));
  if (!isInside(root.real, entry)) {
    throw outsideRoot(procedure, `the entry ${JSON.stringify(path)} is a symlink outside the root ${root.folder}`);
  }
  if (isSamePath(entry, root.real)) {
    throw outsideRoot(procedure, `the path ${JSON.stringify(path)} is the root ${root.folder} itself, and this procedure cannot remove, move or replace it`);
  }
  return absolute;
}

/**
 * This function gives the places of a root for its hold: the real path of the root, and each symlink
 * that the path of the root goes through. A move of one of these symlinks changes the root.
 */
async function holdPlacesOf(root: ResolvedRoot): Promise<readonly string[]> {
  if (root.real === root.folder) return [root.real];
  const namesOf = (path: string): string[] => path.split(sep).filter((name) => name !== "" && name !== ".");
  const places = [root.real];
  let current = parse(root.folder).root;
  const names = namesOf(root.folder.slice(current.length));
  while (names.length > 0) {
    const name = names.shift()!;
    if (name === "..") {
      current = dirname(current);
      continue;
    }
    const path = join(current, name);
    const target = await linkTarget(path);
    if (target === undefined) {
      current = path;
      continue;
    }
    places.push(path);
    if (places.length > MAX_LINKS) break;
    const start = parse(target).root;
    if (start !== "") current = resolve(current, start);
    names.unshift(...namesOf(target.slice(start.length)));
  }
  return places;
}

/** The options of `holdRoot()`. */
export interface HoldRootOptions extends HoldWaitOptions {
  /** The owner of the root for the error of a missing root, for example "the archive procedures". */
  readonly owner?: string | undefined;
}

/** The places of each root that a call used. A next call holds them at once and then examines them. */
const knownPlaces = new Map<string, readonly string[]>();

/** The largest number of roots in `knownPlaces`. */
const MAX_KNOWN = 1_000;

/** After this number of attempts, a call holds each path of the process. A root that changes again cannot stop it. */
const MAX_ATTEMPTS = 3;

/**
 * This function starts `work` in a hold of one root, and gives it the resolved root. The hold covers
 * only the tree of the root, so calls of two different folders do not wait for each other. A root in
 * another root is in the same tree. The function reads the links of the root in the hold. When they
 * are not the links that the hold covers, it takes a new hold.
 *
 * The wait has the limit `waitMs` and ends at the abort of `signal` (`holdRoots()`). After the abort,
 * `work` does not start. Each new hold is one wait of the telemetry. Thus the first call of a root
 * with a symlink in its path gives two waits, and it keeps its position in the sequence of the calls.
 */
export async function holdRoot<T>(root: string, mode: RootHoldMode, work: (root: ResolvedRoot) => T | PromiseLike<T>, options: HoldRootOptions = {}): Promise<T> {
  const { owner, waitMs = DEFAULT_ROOT_WAIT_MS, signal, procedure } = options;
  const folder = resolve(root);
  const start = performance.now();
  for (let attempt = 1; ; attempt++) {
    const places = attempt < MAX_ATTEMPTS ? (knownPlaces.get(folder) ?? [folder]) : undefined;
    const left = attempt === 1 ? waitMs : Math.max(0, waitMs - (performance.now() - start));
    const done = await holdRoots(
      mode,
      async () => {
        const resolved = await resolveRoot(folder, owner);
        const found = await holdPlacesOf(resolved);
        if (places !== undefined && (found.length !== places.length || found.some((place, index) => place !== places[index]))) {
          if (knownPlaces.size >= MAX_KNOWN) knownPlaces.clear();
          knownPlaces.set(folder, found);
          return undefined;
        }
        throwIfStopped(signal, procedure ?? []);
        return { value: await work(resolved) };
      },
      { places, signal, waitMs: left, procedure },
    );
    if (done !== undefined) return done.value;
  }
}
