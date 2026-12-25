/**
 * `@procedures/git/worktree-links`: the links of a linked worktree that go out of it.
 *
 * A worktree can share the installed packages of its main checkout. Its `node_modules` folders are then junctions or symbolic
 * links. A recursive delete that follows such a link deletes the files of the main checkout. `unlinkOutside` removes those
 * links first, so the delete finds none.
 *
 * - It removes a link only, and it does not touch the target. It reads each entry again directly before it removes it.
 * - It takes the links in a `node_modules` folder at each depth, and a `node_modules` folder that is itself a link.
 * - A link to a place in the same tree stays, and so does a link that git holds.
 *
 * The procedure `git.worktree.unlink` calls `unlinkOutside`. This entry point registers no procedures.
 */

import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync, unlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { isInside } from "@mark1russell7/files";

/**
 * This function gives the git folder of a checkout from its `.git` entry, with no process. That is the folder, or the
 * `gitdir:` line of the file in a linked worktree. It gives `undefined` when the root has no `.git` entry. `gitDirsOf` of the
 * package root is the async form, with the common folder.
 */
export function gitDirOf(root: string): string | undefined {
  const dot = resolve(root, ".git");
  try {
    if (statSync(dot).isDirectory()) return dot;
    const line = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(dot, "utf8"))?.[1];
    return line === undefined ? undefined : resolve(root, line);
  } catch {
    return undefined;
  }
}

/** One link of a tree: its path and the path that it names. */
export interface OutsideLink {
  readonly path: string;
  readonly target: string;
}

/** This function gives the real path of a path, or the path itself when it does not exist. */
function realOf(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** The rule for the place of a worktree. */
export interface WorktreePlace {
  /** The folder that holds the worktrees of a main checkout. With no rule, each place is correct. */
  readonly container?: ((main: string) => string) | undefined;
}

/** This function tells why a folder is not a linked worktree in its place, or gives `undefined` for a correct one. */
export function unlinkRefusal(tree: string, place: WorktreePlace = {}): string | undefined {
  const entry = lstatSync(tree, { throwIfNoEntry: false });
  if (entry === undefined) return `${tree} does not exist`;
  if (entry.isSymbolicLink()) return `${tree} is itself a link`;
  const admin = gitDirOf(tree);
  // The git folder of a linked worktree is <main>/.git/worktrees/<id>. That of a submodule is <main>/.git/modules/<name>.
  if (admin === undefined || basename(dirname(admin)) !== "worktrees") return `${tree} is not a linked worktree`;
  if (place.container === undefined) return undefined;
  const main = resolve(realOf(admin), "..", "..", "..");
  const container = realOf(place.container(main));
  const real = realOf(tree);
  return real === container || !isInside(container, real) ? `${tree} is not in ${container}, the folder of the worktrees of ${main}` : undefined;
}

/** This function gives each link in the `node_modules` folders of a tree that goes out of the tree, in the order of the paths. It follows no link. */
export function outsideLinks(tree: string): OutsideLink[] {
  const real = realOf(tree);
  const found: OutsideLink[] = [];
  const walk = (folder: string, inModules: boolean): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (folder === tree && entry.name === ".git") continue;
      const path = join(folder, entry.name);
      const modules = inModules || entry.name === "node_modules";
      if (entry.isSymbolicLink()) {
        if (!modules) continue;
        const target = resolve(folder, readlinkSync(path));
        if (!isInside(real, realOf(target))) found.push({ path, target });
      } else if (entry.isDirectory()) walk(path, modules);
    }
  };
  walk(tree, false);
  return found.sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** This function removes one link and no target. An entry that is no link stays, and the function gives `false`. */
export function removeLink(path: string): boolean {
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() !== true) return false;
  unlinkSync(path);
  return true;
}

/** The options of `unlinkOutside`. */
export interface UnlinkOutsideOptions extends WorktreePlace {
  /** With `true`, the function removes nothing, and `removed` has the links that it finds. */
  readonly dryRun?: boolean | undefined;
}

/** The end of `unlinkOutside`: the links that it removed, or the reason that it did nothing. */
export type UnlinkOutsideResult = { readonly ok: true; readonly removed: readonly OutsideLink[] } | { readonly ok: false; readonly refusal: string };

/** The names of the attributes of the span `git worktree unlink`. No attribute has a path. */
export const UNLINK_SPAN_ATTRIBUTES: Readonly<Record<"outcome" | "links", string>> = Object.freeze({ outcome: "git.unlink.outcome", links: "git.unlink.links" });

/**
 * This function removes each link of a linked worktree that goes out of it, before a delete of the worktree. It refuses a
 * main checkout, a submodule, a folder that is itself a link, and a tree out of its place.
 */
export function unlinkOutside(tree: string, options: UnlinkOutsideOptions = {}): UnlinkOutsideResult {
  return trace.getTracer("@procedures/git").startActiveSpan("git worktree unlink", { kind: SpanKind.INTERNAL }, (span): UnlinkOutsideResult => {
    try {
      const refusal = unlinkRefusal(tree, options);
      if (refusal !== undefined) {
        span.setAttribute(UNLINK_SPAN_ATTRIBUTES.outcome, "refused");
        return { ok: false, refusal };
      }
      const links = outsideLinks(tree);
      const removed = options.dryRun === true ? links : links.filter(({ path }) => removeLink(path));
      span.setAttributes({ [UNLINK_SPAN_ATTRIBUTES.outcome]: options.dryRun === true ? "dry-run" : "removed", [UNLINK_SPAN_ATTRIBUTES.links]: removed.length });
      return { ok: true, removed };
    } catch (error) {
      span.setAttributes({ [UNLINK_SPAN_ATTRIBUTES.outcome]: "failed", "error.type": (error as NodeJS.ErrnoException).code ?? "unknown" });
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
