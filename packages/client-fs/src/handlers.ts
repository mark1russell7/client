/**
 * The handlers of the file procedures with a root (roadmap R33).
 *
 * `fsModule` has the plain handlers: they operate on each path. `createFsModule({ root })`
 * replaces each handler with the handler of `rootedHandlers(root)`. That handler sends the paths
 * of its input through `inRoot()`, then starts the plain handler with the absolute path.
 */

import type { FileHandle } from "node:fs/promises";
import { platform } from "node:process";
import { isAbsolute, resolve } from "node:path";
import type { ProcedurePath } from "@procedures/client";
import { hashOpenFile, HASH } from "./procedures/fs/hash.js";
import { copyEntry } from "./procedures/fs/copy.js";
import { existsAt } from "./procedures/fs/exists.js";
import { missingJson, readJson, readOpenJson, READ_JSON } from "./procedures/fs/json.js";
import { makeFolder } from "./procedures/fs/mkdir.js";
import { moveEntry } from "./procedures/fs/move.js";
import { openIfPresent, openRegularFile } from "./procedures/fs/open-file.js";
import { missingFile, openForRead, read, readOpenFile } from "./procedures/fs/read.js";
import { listFolder } from "./procedures/fs/readdir.js";
import { removeEntry } from "./procedures/fs/rm.js";
import { searchInRoot } from "./procedures/fs/search.js";
import { statOf } from "./procedures/fs/stat.js";
import { makeTemp } from "./procedures/fs/temp.js";
import { openWatch } from "./procedures/fs/watch.js";
import { writeJsonFile } from "./procedures/fs/write-json.js";
import { writeContent } from "./procedures/fs/write.js";
import { type EntryInRootOptions, entryInRoot, holdRoot, inRoot, isOutsideRoot, isSamePath, outsideRoot, realPathIsInside, realPathOf, type ResolvedRoot } from "./root.js";
import type { RootHoldMode } from "./root-hold.js";
import { endAtStop, throwIfStopped, type StopContext } from "./stop.js";
import type {
  ReadInput,
  ReadOutput,
  MissingFileOutput,
  WriteInput,
  WriteOutput,
  ExistsInput,
  ExistsOutput,
  MkdirInput,
  MkdirOutput,
  RmInput,
  RmOutput,
  ReaddirInput,
  ReaddirOutput,
  StatInput,
  StatOutput,
  CopyInput,
  CopyOutput,
  MoveInput,
  MoveOutput,
  GlobInput,
  GlobOutput,
  ReadJsonInput,
  ReadJsonOutput,
  MissingJsonOutput,
  FsWriteJsonInput,
  FsWriteJsonOutput,
  FsHashInput,
  FsHashOutput,
  FsTempInput,
  FsTempOutput,
  FsWatchInput,
  FsWatchOutput,
} from "./types.js";

/** One handler for each file procedure. */
export interface FsHandlers {
  read: typeof read;
  write: (input: WriteInput, ctx?: StopContext) => Promise<WriteOutput>;
  exists: (input: ExistsInput, ctx?: StopContext) => Promise<ExistsOutput>;
  mkdir: (input: MkdirInput, ctx?: StopContext) => Promise<MkdirOutput>;
  rm: (input: RmInput, ctx?: StopContext) => Promise<RmOutput>;
  readdir: (input: ReaddirInput, ctx?: StopContext) => Promise<ReaddirOutput>;
  stat: (input: StatInput, ctx?: StopContext) => Promise<StatOutput>;
  copy: (input: CopyInput, ctx?: StopContext) => Promise<CopyOutput>;
  move: (input: MoveInput, ctx?: StopContext) => Promise<MoveOutput>;
  glob: (input: GlobInput, ctx?: StopContext) => Promise<GlobOutput>;
  readJson: typeof readJson;
  writeJson: (input: FsWriteJsonInput, ctx?: StopContext) => Promise<FsWriteJsonOutput>;
  hash: (input: FsHashInput, ctx?: StopContext) => Promise<FsHashOutput>;
  temp: (input: FsTempInput, ctx?: StopContext) => Promise<FsTempOutput>;
  watch: (input: FsWatchInput, ctx?: StopContext) => AsyncGenerator<FsWatchOutput, void, undefined>;
}

/**
 * The name of the handler of each procedure, by the key of the procedure. `createFsModule()`
 * refuses a procedure that is not in this list, so a new procedure cannot skip the root.
 */
export const HANDLER_NAMES: Readonly<Record<string, keyof FsHandlers>> = {
  "fs.read": "read",
  "fs.write": "write",
  "fs.exists": "exists",
  "fs.mkdir": "mkdir",
  "fs.rm": "rm",
  "fs.readdir": "readdir",
  "fs.stat": "stat",
  "fs.copy": "copy",
  "fs.move": "move",
  "fs.glob": "glob",
  "fs.read.json": "readJson",
  "fs.write.json": "writeJson",
  "fs.hash": "hash",
  "fs.temp": "temp",
  "fs.watch": "watch",
};

/**
 * True for a glob pattern that can match outside its folder: an absolute pattern, a pattern that
 * goes up with `..` (also in a brace or a group), or a pattern that starts with a drive on Windows.
 * The search opens no folder outside the root, so this check only gives a clear error.
 */
function patternLeavesFolder(pattern: string): boolean {
  if (isAbsolute(pattern) || pattern.startsWith("/") || pattern.startsWith("\\")) return true;
  if (platform === "win32" && /^[a-zA-Z]:/.test(pattern)) return true;
  return pattern.split(/[\\/{},()|]/).includes("..");
}

/**
 * This function gives the changes of a watcher whose real path is in the root. A watcher of a folder and its
 * subfolders also follows a symlink that leads out of the root. It then reports a change outside with the name
 * of the symlink and the event `rename`, as for a new symlink. So the stream has no change of such a symlink
 * while it is there. Its removal is a change. A watcher with no subfolders follows no symlink, so it needs no filter.
 */
async function* changesInRoot(root: ResolvedRoot, watched: string, changes: AsyncGenerator<FsWatchOutput, void, undefined>): AsyncGenerator<FsWatchOutput, void, undefined> {
  const isIn = async ({ filename }: FsWatchOutput): Promise<boolean> => {
    if (filename === null) return true;
    try {
      return await realPathIsInside(root, resolve(watched, filename));
    } catch {
      // For example ELOOP: a path with no real path has no known place
      return false;
    }
  };
  for await (const change of changes) if (await isIn(change)) yield change;
}

/** The check of the paths of one call. */
interface PathCheck {
  readonly root: ResolvedRoot;
  /** The signal of the call. The operation of the call ends its work at it. */
  readonly signal: AbortSignal | undefined;
  /** The absolute path of a path in the root. After the stop of the call, it throws, so no operation starts. */
  readonly inside: (path: string) => Promise<string>;
  /** The absolute path of an entry that the call removes, moves or replaces. After the stop of the call, it throws. */
  readonly entry: (path: string, options?: EntryInRootOptions) => Promise<string>;
}

/** The options of `rootedHandlers()`. */
export interface RootedOptions {
  /** The longest wait of a call for the hold of the root, in milliseconds. The default is `DEFAULT_ROOT_WAIT_MS`. */
  readonly waitMs?: number | undefined;
}

/**
 * This function gives the handlers that confine each path to `root`. The root is resolved
 * against the working folder of the process when the function starts. It must exist when a
 * procedure starts.
 *
 * Each handler ends at the signal of its call. The hold of the root then stays until the operation
 * that the system started has its end.
 */
export function rootedHandlers(root: string, { waitMs }: RootedOptions = {}): FsHandlers {
  const folder = resolve(root);
  /** This function starts the check and the operation of a call in one hold of the root. */
  const inHold = <T>(at: ProcedurePath, mode: RootHoldMode, signal: AbortSignal | undefined, work: (check: PathCheck) => Promise<T>): Promise<T> =>
    holdRoot(
      folder,
      mode,
      (resolved) => {
        const checked = async (path: Promise<string>): Promise<string> => {
          const absolute = await path;
          throwIfStopped(signal, at);
          return absolute;
        };
        return work({
          root: resolved,
          signal,
          inside: (path) => checked(inRoot(resolved, path, at)),
          entry: (path, entryOptions) => checked(entryInRoot(resolved, path, at, entryOptions)),
        });
      },
      { signal, waitMs, procedure: at },
    );
  /** The handler of a call whose operation starts and ends in the hold. */
  const held =
    <I, O>(at: ProcedurePath, mode: RootHoldMode, work: (input: I, check: PathCheck) => Promise<O>) =>
    (input: I, ctx?: StopContext): Promise<O> =>
      endAtStop(ctx?.signal, at, () => inHold(at, mode, ctx?.signal, (check) => work(input, check)));
  /**
   * The handler of a call that reads a file: the hold ends when the file is open, because an open file stays the same file.
   * `missing` gives the output of a call with `allowMissing` for a file that does not exist.
   */
  const opened =
    <I extends { path: string; allowMissing?: boolean | undefined }, O>(
      at: ProcedurePath,
      open: (path: string, input: I) => Promise<FileHandle>,
      use: (handle: FileHandle, input: I, signal?: AbortSignal) => Promise<O>,
      missing?: (path: string) => O,
    ) =>
    (input: I, ctx?: StopContext): Promise<O> =>
      endAtStop(ctx?.signal, at, async () => {
        const file = await inHold(at, "shared", ctx?.signal, async ({ inside }) => {
          const path = await inside(input.path);
          return { path, handle: await openIfPresent(() => open(path, input), missing !== undefined && input.allowMissing === true) };
        });
        if (file.handle === undefined) return missing!(file.path);
        return use(file.handle, { ...input, path: file.path }, ctx?.signal);
      });

  // A call that can move or copy a link has the mode `exclusive`. Each other call has the mode `shared`.
  return {
    read: opened<ReadInput, ReadOutput | MissingFileOutput>(
      ["fs", "read"],
      (path, input) => openForRead(path, input.encoding),
      (handle, input, signal) => readOpenFile(handle, input, signal),
      missingFile,
    ) as typeof read,
    readJson: opened<ReadJsonInput, ReadJsonOutput | MissingJsonOutput>(READ_JSON, (path) => openRegularFile(path, READ_JSON), readOpenJson, missingJson) as typeof readJson,
    hash: opened<FsHashInput, FsHashOutput>(HASH, (path) => openRegularFile(path, HASH), hashOpenFile),
    write: held(["fs", "write"], "shared", async (input, { inside, signal }) => writeContent({ ...input, path: await inside(input.path) }, signal)),
    exists: held(["fs", "exists"], "shared", async (input, { inside }) => existsAt(await inside(input.path))),
    mkdir: held(["fs", "mkdir"], "shared", async (input, { inside, signal }) => makeFolder({ ...input, path: await inside(input.path) }, signal)),
    // A delete does not open the target of a link, so a link that leads out of the root can go away
    rm: held(["fs", "rm"], "shared", async (input, { entry, signal }) => removeEntry({ ...input, path: await entry(input.path, { leadsOut: true }) }, signal)),
    stat: held(["fs", "stat"], "shared", async (input, { inside }) => statOf(await inside(input.path))),
    writeJson: held(["fs", "write", "json"], "shared", async (input, { root: resolved, inside, signal }) => {
      const path = await inside(input.path);
      // The write makes a file next to its target. The file next to the root is outside the root.
      if (isSamePath(await realPathOf(path), resolved.real)) {
        throw outsideRoot(["fs", "write", "json"], `the path ${JSON.stringify(input.path)} is the root ${folder} itself, and a root is not a file`);
      }
      throwIfStopped(signal, ["fs", "write", "json"]);
      return writeJsonFile({ ...input, path }, signal);
    }),
    // The temporary folders of a root are in its folder .tmp, so they stay inside the root
    temp: held(["fs", "temp"], "shared", async (input, { inside, signal }) => makeTemp(input, await inside(".tmp"), signal)),
    // The watcher opens in the hold, so it watches the checked folder. The changes come after the hold.
    watch: async function* (input, ctx) {
      const at = ["fs", "watch"];
      let changes: AsyncGenerator<FsWatchOutput, void, undefined>;
      try {
        changes = await endAtStop(ctx?.signal, at, () =>
          inHold(at, "shared", ctx?.signal, async ({ root: resolved, inside }) => {
            const path = await inside(input.path);
            const changes = await openWatch({ ...input, path }, ctx?.signal);
            return input.recursive ? changesInRoot(resolved, path, changes) : changes;
          }),
        );
      } catch (error) {
        // The stop of the call ends the stream without an error, also before its first change
        if (ctx?.signal?.aborted === true) return;
        throw error;
      }
      yield* changes;
    },
    copy: held(["fs", "copy"], "exclusive", async (input, { inside, entry, signal }) =>
      copyEntry({ ...input, src: await inside(input.src), dest: await entry(input.dest) }, signal),
    ),
    move: held(["fs", "move"], "exclusive", async (input, { entry, signal }) => moveEntry({ ...input, src: await entry(input.src), dest: await entry(input.dest) }, signal)),
    readdir: held(["fs", "readdir"], "shared", async (input, { inside, signal }) =>
      // The stats of an entry follow a symlink: an entry whose target is outside the root gets no stats
      listFolder({ ...input, path: await inside(input.path) }, signal, async (path) => {
        try {
          await inside(path);
          return true;
        } catch (error) {
          if (isOutsideRoot(error)) return false;
          throw error;
        }
      }),
    ),
    glob: held(["fs", "glob"], "shared", async (input, { root: resolved, inside, signal }) => {
      const cwd = await inside(input.cwd ?? ".");
      if (patternLeavesFolder(input.pattern)) {
        throw outsideRoot(["fs", "glob"], `the pattern ${JSON.stringify(input.pattern)} can match outside the folder ${cwd}`);
      }
      const matches = await searchInRoot(input, cwd, resolved, signal);
      return { pattern: input.pattern, matches: input.absolute ? matches.map((match) => resolve(cwd, match)) : matches };
    }),
  };
}
