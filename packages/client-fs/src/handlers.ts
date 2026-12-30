/**
 * The handlers of the file procedures with a root (roadmap R33).
 *
 * `fsModule` has the plain handlers: they operate on each path. `createFsModule({ root })`
 * replaces each handler with the handler of `rootedHandlers(root)`. That handler sends the paths
 * of its input through `inRoot()`, then starts the plain handler with the absolute path.
 */

import { platform } from "node:process";
import { isAbsolute, resolve } from "node:path";
import type { ProcedurePath } from "@procedures/client";
import { read } from "./procedures/fs/read.js";
import { write } from "./procedures/fs/write.js";
import { exists } from "./procedures/fs/exists.js";
import { mkdir } from "./procedures/fs/mkdir.js";
import { rm } from "./procedures/fs/rm.js";
import { readdir } from "./procedures/fs/readdir.js";
import { stat } from "./procedures/fs/stat.js";
import { copy } from "./procedures/fs/copy.js";
import { move } from "./procedures/fs/move.js";
import { searchInRoot } from "./procedures/fs/search.js";
import { readJson } from "./procedures/fs/json.js";
import { fsWriteJson } from "./procedures/fs/write-json.js";
import { fsHash } from "./procedures/fs/hash.js";
import { fsTemp } from "./procedures/fs/temp.js";
import { openWatch } from "./procedures/fs/watch.js";
import { entryInRoot, inRoot, isOutsideRoot, isSamePath, outsideRoot, realPathOf, resolveRoot, type ResolvedRoot } from "./root.js";
import { holdRoots } from "./root-hold.js";
import type {
  ReadInput,
  ReadOutput,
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
  read: (input: ReadInput) => Promise<ReadOutput>;
  write: (input: WriteInput) => Promise<WriteOutput>;
  exists: (input: ExistsInput) => Promise<ExistsOutput>;
  mkdir: (input: MkdirInput) => Promise<MkdirOutput>;
  rm: (input: RmInput) => Promise<RmOutput>;
  readdir: (input: ReaddirInput) => Promise<ReaddirOutput>;
  stat: (input: StatInput) => Promise<StatOutput>;
  copy: (input: CopyInput) => Promise<CopyOutput>;
  move: (input: MoveInput) => Promise<MoveOutput>;
  glob: (input: GlobInput) => Promise<GlobOutput>;
  readJson: (input: ReadJsonInput) => Promise<ReadJsonOutput>;
  writeJson: (input: FsWriteJsonInput) => Promise<FsWriteJsonOutput>;
  hash: (input: FsHashInput) => Promise<FsHashOutput>;
  temp: (input: FsTempInput) => Promise<FsTempOutput>;
  watch: (input: FsWatchInput, ctx?: { signal?: AbortSignal | undefined }) => AsyncGenerator<FsWatchOutput, void, undefined>;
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

/** The check of the paths of one call. */
interface PathCheck {
  readonly root: ResolvedRoot;
  /** The absolute path of a path in the root. */
  readonly inside: (path: string) => Promise<string>;
  /** The absolute path of an entry that the call removes, moves or replaces. */
  readonly entry: (path: string, options?: { allowRoot?: boolean }) => Promise<string>;
}

/**
 * This function gives the handlers that confine each path to `root`. The root is resolved
 * against the working folder of the process when the function starts. It must exist when a
 * procedure starts.
 */
export function rootedHandlers(root: string): FsHandlers {
  const folder = resolve(root);
  /** The root of one call (its real path can change between two calls), and the check of its paths. */
  const check = async (...procedure: string[]): Promise<PathCheck> => {
    const resolved = await resolveRoot(folder);
    const at: ProcedurePath = ["fs", ...procedure];
    return {
      root: resolved,
      inside: (path) => inRoot(resolved, path, at),
      entry: (path, options) => entryInRoot(resolved, path, at, options),
    };
  };
  /** The handler of a call that cannot make a link: its check and its operation start in a shared hold of the roots. */
  const shared =
    <I, O>(handler: (input: I) => Promise<O>) =>
    (input: I): Promise<O> =>
      holdRoots("shared", () => handler(input));
  /** The handler of a call that can move or copy a link: its check and its operation start in the exclusive hold. */
  const exclusive =
    <I, O>(handler: (input: I) => Promise<O>) =>
    (input: I): Promise<O> =>
      holdRoots("exclusive", () => handler(input));

  return {
    read: shared(async (input) => {
      const { inside } = await check("read");
      return read({ ...input, path: await inside(input.path) });
    }),
    write: shared(async (input) => {
      const { inside } = await check("write");
      return write({ ...input, path: await inside(input.path) });
    }),
    exists: shared(async (input) => {
      const { inside } = await check("exists");
      return exists({ ...input, path: await inside(input.path) });
    }),
    mkdir: shared(async (input) => {
      const { inside } = await check("mkdir");
      return mkdir({ ...input, path: await inside(input.path) });
    }),
    rm: shared(async (input) => {
      const { entry } = await check("rm");
      return rm({ ...input, path: await entry(input.path) });
    }),
    stat: shared(async (input) => {
      const { inside } = await check("stat");
      return stat({ ...input, path: await inside(input.path) });
    }),
    readJson: shared(async (input) => {
      const { inside } = await check("read", "json");
      return readJson({ ...input, path: await inside(input.path) });
    }),
    writeJson: shared(async (input) => {
      const { root: resolved, inside } = await check("write", "json");
      const path = await inside(input.path);
      // The write makes a file next to its target. The file next to the root is outside the root.
      if (isSamePath(await realPathOf(path), resolved.real)) {
        throw outsideRoot(["fs", "write", "json"], `the path ${JSON.stringify(input.path)} is the root ${folder} itself, and a root is not a file`);
      }
      return fsWriteJson({ ...input, path });
    }),
    hash: shared(async (input) => {
      const { inside } = await check("hash");
      return fsHash({ ...input, path: await inside(input.path) });
    }),
    // The temporary folders of a root are in its folder .tmp, so they stay inside the root
    temp: shared(async (input) => {
      const { inside } = await check("temp");
      return fsTemp(input, await inside(".tmp"));
    }),
    // The watcher opens in the hold, so it watches the checked folder. The changes come after the hold.
    watch: async function* (input, ctx) {
      const changes = await holdRoots("shared", async () => {
        const { inside } = await check("watch");
        return openWatch({ ...input, path: await inside(input.path) }, ctx?.signal);
      });
      yield* changes;
    },
    copy: exclusive(async (input) => {
      const { inside, entry } = await check("copy");
      return copy({ ...input, src: await inside(input.src), dest: await entry(input.dest, { allowRoot: true }) });
    }),
    move: exclusive(async (input) => {
      const { entry } = await check("move");
      return move({ ...input, src: await entry(input.src), dest: await entry(input.dest) });
    }),
    readdir: shared(async (input) => {
      const { inside } = await check("readdir");
      // The stats of an entry follow a symlink: an entry whose target is outside the root gets no stats
      const result = await readdir({ ...input, path: await inside(input.path), includeStats: false });
      if (input.includeStats) {
        for (const entry of result.entries) {
          try {
            await inside(entry.path);
          } catch (error) {
            if (isOutsideRoot(error)) continue;
            throw error;
          }
          entry.stats = await stat({ path: entry.path });
        }
      }
      return result;
    }),
    glob: shared(async (input) => {
      const { root: resolved, inside } = await check("glob");
      const cwd = await inside(input.cwd ?? ".");
      if (patternLeavesFolder(input.pattern)) {
        throw outsideRoot(["fs", "glob"], `the pattern ${JSON.stringify(input.pattern)} can match outside the folder ${cwd}`);
      }
      const matches = await searchInRoot(input, cwd, resolved);
      return { pattern: input.pattern, matches: input.absolute ? matches.map((match) => resolve(cwd, match)) : matches };
    }),
  };
}
