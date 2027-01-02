/**
 * The reads of git data from the files of git, with no git process.
 *
 * Each git command starts one process or more, and on Windows each start costs 2 or 3 processes. A scan of many working
 * trees thus starts many processes. These functions read the same facts from the files:
 *
 * - The linked worktrees of a repository: the folders in `.git/worktrees`, with their `gitdir`, `HEAD` and `locked` files.
 * - The refs: the loose ref files and `packed-refs`.
 * - The commits: the loose objects and the pack files, with their deltas, through `node:zlib`.
 * - The commits on no remote: a walk of the commits from the remote refs, with a limit.
 * - A clean tree: the index, its cache tree, the data of each tracked file, and the `.gitignore` rules.
 *
 * Each read gives a fact only when it is sure. Otherwise it gives `null`, and the caller asks git. For example, a file with
 * other data than the index can have the same content. Then the read gives `null`, and `git status` decides.
 *
 * The reads are synchronous, through a `GitFileAccess`. `nodeGitFileAccess` reads the disk with `node:fs`. A test or a remote
 * host gives its own access.
 */

import { closeSync, lstatSync, openSync, readdirSync, readFileSync, readSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { constants, inflateSync } from "node:zlib";
import { compileIgnore, isIgnored, type IgnoreRule } from "@mark1russell7/files/ignore";
import { SpanKind, trace } from "@opentelemetry/api";
import { blockReader, keepLast, type ReadAt } from "./pack-cache.js";
import { absolute, configFlag, configValue, fromFolder, gitDirFromLink } from "./repo-format.js";

/** The name of the tracer of the scan functions. */
export const REPO_FILES_SCOPE = "@procedures/git/repo-files";

/** The names of the attributes of the spans of `worktreesFromFiles` and `cleanFromFiles`. No attribute has a path or a name. */
export const REPO_FILES_ATTRIBUTES = {
  /** The end of the read: `sure` or `unsure`. After `unsure`, the caller asks git */
  outcome: "procedure.git.repo_files.outcome",
  /** The part of the files that made the read not sure, for example `index`. Absent for a sure read */
  cause: "procedure.git.repo_files.cause",
} as const;

/** This function does one read in a span. The read names the cause of an answer that is not sure. */
function inReadSpan<T>(name: string, read: (because: (cause: string) => null) => T | null): T | null {
  return trace.getTracer(REPO_FILES_SCOPE).startActiveSpan(name, { kind: SpanKind.INTERNAL }, (span) => {
    let cause = "tracked-file";
    try {
      const answer = read((part) => {
        cause = part;
        return null;
      });
      span.setAttribute(REPO_FILES_ATTRIBUTES.outcome, answer === null ? "unsure" : "sure");
      if (answer === null) span.setAttribute(REPO_FILES_ATTRIBUTES.cause, cause);
      return answer;
    } finally {
      span.end();
    }
  });
}

/** The data of one file that the index of git also holds. */
export interface GitFileStat {
  readonly kind: "dir" | "file" | "link";
  readonly size: number;
  /** The time of the last change of the content, in ns. */
  readonly mtimeNs: bigint;
  /**
   * The `ctime` of git: the time of creation on Windows (Git for Windows), and the time of the last change of the data on
   * other systems. In ns.
   */
  readonly ctimeNs: bigint;
  /** True when the file is a program for its owner. Without this value, the check of a clean tree does not compare that bit. */
  readonly executable?: boolean | undefined;
}

/** The access to the files that the reads use. The tests can replace it. */
export interface GitFileAccess {
  entries(path: string): readonly { readonly name: string; readonly kind: "dir" | "file" | "link" }[] | null;
  readText(path: string): string | null;
  /** This function gives at most `length` bytes of a file from `position`, or `null` when it cannot read the file. */
  readAt(path: string, position: number, length: number): Uint8Array | null;
  fileStat(path: string): GitFileStat | null;
}

/** One linked worktree, as `git worktree list --porcelain` gives it. */
export interface GitWorktreeEntry {
  readonly path: string;
  readonly head: string | null;
  readonly branch: string | null;
  readonly bare: boolean;
  readonly locked: boolean;
  readonly prunable: boolean;
}

/** One object of git from its files. */
export interface StoredObject {
  readonly type: "commit" | "tree" | "blob" | "tag";
  readonly body: Buffer;
}

/** @deprecated Use `StoredObject`. The entry `@procedures/git/objects` has another type with the name `GitObject`. A later version removes this name. */
export type GitObject = StoredObject;

/** The most commits that one walk of the remote history reads: 5,000. Past it, the walk gives `null` and git counts. */
export const REMOTE_WALK_MAX = 5000;

/** The most steps of a symbolic ref to its commit. Git stops at 5 too. */
const SYMREF_DEPTH_MAX = 5;

/** A full hash of an object: 40 hex digits (SHA-1) or 64 (SHA-256). */
const HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/** The most bytes of one object: 128 MB. A damaged file can name each size, so the reader gives no larger object. */
const OBJECT_SIZE_MAX = 128 * 1024 * 1024;

/** The most delta bases in memory, and the most bytes of one of them: 16 MB for all. */
const BASES_MAX = 512;
const BASE_SIZE_MAX = 32 * 1024;

/** The deepest chain of deltas that the reader follows. */
const DELTA_DEPTH_MAX = 64;

const OBJECT_TYPES = [null, "commit", "tree", "blob", "tag", null, "ofs-delta", "ref-delta"] as const;

/**
 * This function tells if a name is the name of a ref of git. Such a name is below `refs/`, or it has only capital letters, for example `HEAD`.
 * Other names can leave the git folder.
 */
const isRefName = (name: string): boolean =>
  /^(?:refs\/.+|[A-Z][A-Z_]*)$/.test(name) && !/[\0-\x20\x7f~^:?*[\\]/.test(name) && name.split("/").every((part) => part !== "" && part !== "." && part !== "..");

/** This function gives all the bytes of a file, or `null`. A file with more bytes than `most` also gives `null`. */
function readAll(files: GitFileAccess, path: string, most = Number.POSITIVE_INFINITY): Buffer | null {
  const stat = files.fileStat(path);
  if (stat === null || stat.kind !== "file" || stat.size > most) return null;
  const bytes = files.readAt(path, 0, stat.size);
  return bytes === null || bytes.length !== stat.size ? null : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
}

/** This function gives the text of a small git file without the white space at its ends, or `null`. */
function readTrim(files: GitFileAccess, path: string): string | null {
  const text = files.readText(path);
  return text === null ? null : text.trim();
}

/**
 * The reads of one repository: its common git folder, its refs and its objects. Keep one for each repository of a scan, and make a
 * new one for the next scan. It reads `packed-refs` again after a change, but it keeps the list of the packs and the remote history.
 */
export class GitRepoFiles {
  readonly #files: GitFileAccess;
  readonly #packs: { idx: string; pack: string; fanout: Buffer | null; hashLength: number }[] | null;
  readonly #objectDirs: string[];
  readonly #packRead: ReadAt;
  readonly #bases = new Map<string, StoredObject>();
  #packed: Map<string, string> | null = null;
  #packedStamp = "";
  #remoteSet: Set<string> | null = null;
  #remoteComplete = false;

  /** The common git folder: the `.git` folder of the main checkout. */
  readonly common: string;

  /** False when the repository keeps its refs in another format, for example `reftable`. Then no read of a ref is sure. */
  readonly refsInFiles: boolean;

  /** The value of `core.bare`, or `undefined` when the configuration does not have it. */
  readonly bare: boolean | undefined;

  // Node strips the types of a .ts file, and it cannot run a parameter property. Thus the fields are set here.
  constructor(common: string, files: GitFileAccess) {
    this.common = common;
    this.#files = files;
    this.#packRead = blockReader((path, position, length) => files.readAt(path, position, length));
    const config = files.readText(join(common, "config")) ?? "";
    this.refsInFiles = (configValue(config, "extensions", "refStorage") ?? "files").toLowerCase() === "files";
    const own = configFlag(configValue(config, "extensions", "worktreeConfig") ?? "") ? files.readText(join(common, "config.worktree")) : null;
    const bare = configValue(own ?? "", "core", "bare") ?? configValue(config, "core", "bare");
    this.bare = bare === undefined ? undefined : configFlag(bare);
    this.#objectDirs = [join(common, "objects")];
    const alternates = files.readText(join(common, "objects", "info", "alternates"));
    for (const line of (alternates ?? "").replace(/\r/g, "").split("\n")) {
      const path = line.trim();
      if (path === "" || path.startsWith("#")) continue;
      this.#objectDirs.push(absolute(path) ? path : join(common, "objects", path));
    }
    const packs: { idx: string; pack: string; fanout: Buffer | null; hashLength: number }[] = [];
    let readable = true;
    for (const dir of this.#objectDirs) {
      const entries = files.entries(join(dir, "pack"));
      if (entries === null) {
        // A missing pack folder holds no pack. A folder that the reader cannot list makes each missing object unknown.
        if (files.fileStat(join(dir, "pack")) !== null) readable = false;
        continue;
      }
      for (const entry of entries) {
        if (entry.kind !== "file" || !entry.name.endsWith(".idx")) continue;
        const idx = join(dir, "pack", entry.name);
        packs.push({ idx, pack: `${idx.slice(0, -4)}.pack`, fanout: null, hashLength: 20 });
      }
    }
    this.#packs = readable ? packs : null;
  }

  /**
   * This function gives the commit of a ref, for example `refs/heads/main`, from its loose file or `packed-refs`. It gives `null`
   * for no such ref, and also for a ref that it cannot read. `refIsAbsent` tells the two apart.
   */
  ref(name: string, depth = 0): string | null {
    if (!this.refsInFiles || !isRefName(name)) return null;
    const path = join(this.common, ...name.split("/"));
    const loose = readTrim(this.#files, path);
    if (loose !== null && loose !== "") {
      if (!loose.startsWith("ref:")) return HASH.test(loose.toLowerCase()) ? loose.toLowerCase() : null;
      return depth >= SYMREF_DEPTH_MAX ? null : this.ref(loose.slice(4).trim(), depth + 1);
    }
    // The line in packed-refs can be old, so it is no answer for a loose file that the reader cannot read
    if (loose === null && !this.#isAbsent(path)) return null;
    return this.packedRefs().get(name) ?? null;
  }

  /** This function tells if the files are sure that a ref does not exist. A ref that the reader cannot read gives `false`. */
  refIsAbsent(name: string, depth = 0): boolean {
    if (!this.refsInFiles || !isRefName(name) || depth > SYMREF_DEPTH_MAX) return false;
    const path = join(this.common, ...name.split("/"));
    const loose = readTrim(this.#files, path);
    if (loose !== null && loose !== "") return loose.startsWith("ref:") && this.refIsAbsent(loose.slice(4).trim(), depth + 1);
    return (loose === "" || this.#isAbsent(path)) && this.#packedReadable() && !this.packedRefs().has(name);
  }

  /** This function tells if there is no file at a path of the git folder. A folder that the reader cannot list is no proof. */
  #isAbsent(path: string): boolean {
    const stat = this.#files.fileStat(path);
    // git leaves the empty folder of a ref that it deleted
    if (stat !== null) return stat.kind === "dir";
    for (let child = path, folder = dirname(path); folder !== child; child = folder, folder = dirname(folder)) {
      const entries = this.#files.entries(folder);
      if (entries !== null) return !entries.some((entry) => entry.name === basename(child));
      // Below a file there is no other file. A folder that the reader cannot list, and a link, are no proof.
      const kind = this.#files.fileStat(folder)?.kind;
      if (kind !== undefined) return kind === "file";
    }
    return true;
  }

  /** This function tells if `packed-refs` is readable, or if there is none. */
  #packedReadable(): boolean {
    const path = join(this.common, "packed-refs");
    return this.#files.readText(path) !== null || this.#isAbsent(path);
  }

  /** This function tells if the reader can read each file and each folder of the remote refs. Otherwise a commit that is on a remote can count as not pushed. */
  #remotesReadable(): boolean {
    const stack = [join(this.common, "refs", "remotes")];
    while (stack.length > 0) {
      const folder = stack.pop() as string;
      const entries = this.#files.entries(folder);
      if (entries === null && !this.#isAbsent(folder)) return false;
      // An absent folder and a folder that the reader cannot list have the same answer, and only the second one has a stat
      if (entries === null && this.#files.fileStat(folder) !== null) return false;
      for (const entry of entries ?? []) {
        const path = join(folder, entry.name);
        if (entry.kind === "dir") stack.push(path);
        else if (entry.kind === "file" && !entry.name.endsWith(".lock") && this.#files.readText(path) === null) return false;
      }
    }
    return this.#packedReadable();
  }

  /** This function tells if replace refs or grafts change the objects that git reads. The reader does not apply them, so git decides. */
  hasReplacements(): boolean {
    const folder = join(this.common, "refs", "replace");
    const loose = this.#files.entries(folder);
    return (
      (loose === null ? this.#files.fileStat(folder) !== null : loose.length > 0) ||
      [...this.packedRefs().keys()].some((name) => name.startsWith("refs/replace/")) ||
      this.#files.fileStat(join(this.common, "info", "grafts")) !== null
    );
  }

  /** This function gives the refs of `packed-refs`, by name. It reads the file again after a change, for example after `git pack-refs`. */
  packedRefs(): Map<string, string> {
    const stat = this.#files.fileStat(join(this.common, "packed-refs"));
    const stamp = stat === null ? "" : `${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
    if (this.#packed !== null && stamp === this.#packedStamp) return this.#packed;
    this.#packedStamp = stamp;
    const map = new Map<string, string>();
    for (const line of (this.#files.readText(join(this.common, "packed-refs")) ?? "").replace(/\r/g, "").split("\n")) {
      if (line.startsWith("#") || line.startsWith("^")) continue;
      const space = line.indexOf(" ");
      if (space > 0) map.set(line.slice(space + 1), line.slice(0, space));
    }
    this.#packed = map;
    return map;
  }

  /** This function gives the commits of the remote refs (`refs/remotes`), loose and packed. */
  remoteTips(): Set<string> {
    const tips = new Set<string>();
    for (const [name, commit] of this.packedRefs()) if (name.startsWith("refs/remotes/")) tips.add(commit);
    const stack = [join(this.common, "refs", "remotes")];
    while (stack.length > 0) {
      const folder = stack.pop() as string;
      for (const entry of this.#files.entries(folder) ?? []) {
        const path = join(folder, entry.name);
        if (entry.kind === "dir") stack.push(path);
        else if (entry.kind === "file") {
          const text = readTrim(this.#files, path);
          // A symbolic ref, for example `refs/remotes/origin/HEAD`, names another remote ref.
          if (text !== null && /^[0-9a-f]{40,64}$/.test(text)) tips.add(text);
        }
      }
    }
    return tips;
  }

  /** This function gives an object, or `null` when the reader cannot find it or read it. */
  object(id: string, depth = 0): StoredObject | null {
    if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/.test(id) || depth > DELTA_DEPTH_MAX) return null;
    for (const dir of this.#objectDirs) {
      const raw = readAll(this.#files, join(dir, id.slice(0, 2), id.slice(2)), OBJECT_SIZE_MAX);
      if (raw === null) continue;
      try {
        const data = inflateSync(raw, { maxOutputLength: OBJECT_SIZE_MAX });
        const zero = data.indexOf(0);
        const [type, size] = data.subarray(0, zero).toString("latin1").split(" ");
        if (type !== "commit" && type !== "tree" && type !== "blob" && type !== "tag") return null;
        const body = data.subarray(zero + 1);
        return body.length === Number(size) ? { type, body } : null;
      } catch {
        return null;
      }
    }
    if (this.#packs === null) return null;
    for (const pack of this.#packs) {
      const offset = this.#offsetIn(pack, id);
      if (offset === undefined) return null;
      if (offset !== null) return this.#fromPack(pack.pack, offset, pack, depth);
    }
    return null;
  }

  /** This function gives the offset of an object in a pack. It gives `null` when the pack does not hold it, and `undefined` when the index is not readable. */
  #offsetIn(pack: { idx: string; fanout: Buffer | null; hashLength: number }, id: string): number | null | undefined {
    const files = { readAt: this.#packRead };
    if (pack.fanout === null) {
      const head = files.readAt(pack.idx, 0, 8 + 1024);
      if (head === null || head.length !== 1032) return undefined;
      const bytes = Buffer.from(head.buffer, head.byteOffset, head.length);
      // Only the index version 2 has this magic number. The reader does not read version 1.
      if (bytes.readUInt32BE(0) !== 0xff744f63 || bytes.readUInt32BE(4) !== 2) return undefined;
      pack.fanout = bytes.subarray(8);
    }
    const hashLength = id.length / 2;
    pack.hashLength = hashLength;
    const target = Buffer.from(id, "hex");
    const first = target[0] as number;
    const count = pack.fanout.readUInt32BE(255 * 4);
    let low = first === 0 ? 0 : pack.fanout.readUInt32BE((first - 1) * 4);
    let high = pack.fanout.readUInt32BE(first * 4);
    const names = 8 + 1024;
    while (low < high) {
      const middle = (low + high) >>> 1;
      const name = files.readAt(pack.idx, names + middle * hashLength, hashLength);
      if (name === null || name.length !== hashLength) return undefined;
      const order = Buffer.compare(Buffer.from(name.buffer, name.byteOffset, name.length), target);
      if (order === 0) {
        const offsets = names + count * hashLength + count * 4;
        const small = files.readAt(pack.idx, offsets + middle * 4, 4);
        if (small === null || small.length !== 4) return undefined;
        const value = Buffer.from(small.buffer, small.byteOffset, 4).readUInt32BE(0);
        if ((value & 0x8000_0000) === 0) return value;
        const large = files.readAt(pack.idx, offsets + count * 4 + (value & 0x7fff_ffff) * 8, 8);
        if (large === null || large.length !== 8) return undefined;
        return Number(Buffer.from(large.buffer, large.byteOffset, 8).readBigUInt64BE(0));
      }
      if (order < 0) low = middle + 1;
      else high = middle;
    }
    return null;
  }

  /** This function reads the object at an offset of a pack, and applies its deltas. */
  #fromPack(path: string, offset: number, pack: { idx: string; fanout: Buffer | null; hashLength: number }, depth: number): StoredObject | null {
    if (depth > DELTA_DEPTH_MAX) return null;
    const key = `${offset}:${path}`;
    const known = depth === 0 ? undefined : this.#bases.get(key);
    if (known !== undefined) return known;
    const found = this.#readPacked(path, offset, pack, depth);
    // The objects near each other in a history have the same bases
    if (found !== null && depth > 0 && found.body.length <= BASE_SIZE_MAX) keepLast(this.#bases, key, found, BASES_MAX);
    return found;
  }

  /** This function reads the object at an offset of a pack from its bytes. */
  #readPacked(path: string, offset: number, pack: { idx: string; fanout: Buffer | null; hashLength: number }, depth: number): StoredObject | null {
    const head = this.#packRead(path, offset, 32 + pack.hashLength);
    if (head === null || head.length < 2) return null;
    let at = 0;
    let byte = head[at++] as number;
    const kind = OBJECT_TYPES[(byte >> 4) & 7] ?? null;
    let size = byte & 15;
    let shift = 4;
    while ((byte & 0x80) !== 0 && at < head.length) {
      byte = head[at++] as number;
      size += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    }
    if (kind === null || size > OBJECT_SIZE_MAX) return null;
    let base: StoredObject | null = null;
    if (kind === "ofs-delta") {
      byte = head[at++] as number;
      let back = byte & 0x7f;
      while ((byte & 0x80) !== 0 && at < head.length) {
        byte = head[at++] as number;
        back = (back + 1) * 128 + (byte & 0x7f);
      }
      base = back === 0 ? null : this.#fromPack(path, offset - back, pack, depth + 1);
    } else if (kind === "ref-delta") {
      const id = Buffer.from(head.subarray(at, at + pack.hashLength)).toString("hex");
      at += pack.hashLength;
      base = this.object(id, depth + 1);
    }
    // The deflate data of an object is at most a little longer than the object: 5 bytes for each block of 16 KB, and 11 more.
    const room = size + Math.ceil(size / 16_384) * 5 + 64;
    const raw = this.#packRead(path, offset + at, room);
    if (raw === null) return null;
    let data: Buffer;
    try {
      // The read can hold the bytes of the next object after the end of this one. zlib stops at the end of the stream.
      data = inflateSync(raw, { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: Math.max(1, size) });
    } catch {
      return null;
    }
    if (data.length !== size) return null;
    if (kind !== "ofs-delta" && kind !== "ref-delta") return { type: kind, body: data };
    if (base === null) return null;
    const body = applyDelta(base.body, data);
    return body === null ? null : { type: base.type, body };
  }

  /** This function gives the tree and the parents of a commit, or `null`. */
  commit(id: string): { tree: string; parents: string[] } | null {
    const object = this.object(id);
    if (object === null || object.type !== "commit") return null;
    const end = object.body.indexOf("\n\n");
    const header = object.body.subarray(0, end < 0 ? object.body.length : end).toString("latin1");
    let tree: string | null = null;
    const parents: string[] = [];
    for (const line of header.split("\n")) {
      if (line.startsWith("tree ")) tree = line.slice(5).trim();
      else if (line.startsWith("parent ")) parents.push(line.slice(7).trim());
    }
    return tree === null ? null : { tree, parents };
  }

  /**
   * This function walks the history of the remote refs, and gives each commit in it. It stops after `REMOTE_WALK_MAX`
   * commits. `complete` is false when the walk stopped, or when a commit was not readable: then the set is only a part.
   */
  remoteHistory(): { set: ReadonlySet<string>; complete: boolean } {
    if (this.#remoteSet !== null) return { set: this.#remoteSet, complete: this.#remoteComplete };
    const set = new Set<string>();
    // A tip that the reader does not see makes a pushed commit look like a commit on no remote, so git counts.
    if (!this.refsInFiles || this.hasReplacements() || !this.#remotesReadable()) {
      this.#remoteSet = set;
      this.#remoteComplete = false;
      return { set, complete: false };
    }
    const queue = [...this.remoteTips()];
    let complete = true;
    // The loop also reads the parents that it adds at the end
    for (const id of queue) {
      if (set.has(id)) continue;
      if (set.size >= REMOTE_WALK_MAX) {
        complete = false;
        break;
      }
      const commit = this.commit(id);
      if (commit === null) {
        complete = false;
        continue;
      }
      set.add(id);
      for (const parent of commit.parents) if (!set.has(parent)) queue.push(parent);
    }
    this.#remoteSet = set;
    this.#remoteComplete = complete;
    return { set, complete };
  }

  /**
   * This function counts the commits that a commit reaches and that are on no remote, as
   * `git rev-list --count <commit> --not --remotes` does. It gives `null` when it is not sure.
   */
  unpushed(head: string): number | null {
    const { set, complete } = this.remoteHistory();
    // A commit in the remote history reaches only commits in it.
    if (set.has(head)) return 0;
    if (!complete) return null;
    const seen = new Set<string>();
    const stack = [head];
    while (stack.length > 0) {
      const id = stack.pop() as string;
      if (seen.has(id) || set.has(id)) continue;
      if (seen.size >= REMOTE_WALK_MAX) return null;
      const commit = this.commit(id);
      if (commit === null) return null;
      seen.add(id);
      stack.push(...commit.parents);
    }
    return seen.size;
  }
}

/** This function applies a delta of a pack to its base object, or gives `null` when the delta is not valid. */
export function applyDelta(base: Buffer, delta: Buffer): Buffer | null {
  let at = 0;
  const size = (): number => {
    let value = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = delta[at++] ?? 0;
      value += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while ((byte & 0x80) !== 0 && at < delta.length);
    return value;
  };
  if (size() !== base.length) return null;
  const length = size();
  if (length > OBJECT_SIZE_MAX) return null;
  const out = Buffer.alloc(length);
  let written = 0;
  while (at < delta.length) {
    const op = delta[at++] as number;
    if ((op & 0x80) !== 0) {
      let offset = 0;
      let length = 0;
      for (let bit = 0; bit < 4; bit++) if ((op & (1 << bit)) !== 0) offset += (delta[at++] ?? 0) * 2 ** (8 * bit);
      for (let bit = 0; bit < 3; bit++) if ((op & (1 << (4 + bit))) !== 0) length += (delta[at++] ?? 0) * 2 ** (8 * bit);
      if (length === 0) length = 0x10000;
      if (offset + length > base.length || written + length > out.length) return null;
      base.copy(out, written, offset, offset + length);
      written += length;
    } else if (op !== 0) {
      if (at + op > delta.length || written + op > out.length) return null;
      delta.copy(out, written, at, at + op);
      at += op;
      written += op;
    } else return null;
  }
  return written === out.length ? out : null;
}

/** This function gives the commit and the branch of a `HEAD` file. */
function headOf(repo: GitRepoFiles, gitDir: string, files: GitFileAccess): { head: string | null; branch: string | null } | null {
  const text = readTrim(files, join(gitDir, "HEAD"));
  if (text === null || text === "") return null;
  // A file with no ref and no hash is damaged: then the head is not known
  if (!text.startsWith("ref:")) return HASH.test(text.toLowerCase()) ? { head: text.toLowerCase(), branch: null } : null;
  const ref = text.slice(4).trim();
  const head = repo.ref(ref);
  // A new branch with no commit has no ref file: git gives no HEAD line. A ref that the reader cannot read is no new branch.
  if (head === null && !repo.refIsAbsent(ref)) return null;
  return { head, branch: ref.replace(/^refs\/heads\//, "") };
}

/**
 * This function gives the worktrees of a main checkout from the files of git, as `git worktree list --porcelain` gives
 * them: the main checkout first. A bare repository has no head and no branch in the list, as in git. The function gives `null`
 * when it cannot read a file that it needs. The read is one span with its outcome and the cause of a read that is not sure.
 */
export function worktreesFromFiles(main: string, repo: GitRepoFiles, files: GitFileAccess): GitWorktreeEntry[] | null {
  return inReadSpan("git.repo_files.worktrees", (because) => readWorktrees(main, repo, files, because));
}

function readWorktrees(main: string, repo: GitRepoFiles, files: GitFileAccess, because: (cause: string) => null): GitWorktreeEntry[] | null {
  if (!repo.refsInFiles) return because("ref-storage");
  // With no core.bare, git decides from the name of the folder and from the variables of the process
  if (repo.bare === undefined && join(main) === join(repo.common)) return because("bare");
  const mainHead = repo.bare === true ? { head: null, branch: null } : headOf(repo, repo.common, files);
  if (mainHead === null) return because("head");
  const list: GitWorktreeEntry[] = [{ path: main, ...mainHead, bare: repo.bare === true, locked: false, prunable: false }];
  const admin = join(repo.common, "worktrees");
  const entries = files.entries(admin);
  if (entries === null) return files.fileStat(admin) === null ? list : because("worktrees-folder");
  for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (entry.kind !== "dir") continue;
    const folder = join(admin, entry.name);
    const locked = files.fileStat(join(folder, "locked")) !== null;
    const pointer = readTrim(files, join(folder, "gitdir"));
    if (pointer === null || pointer === "") {
      // git marks a tree with no gitdir file prunable, also a locked one. The path of the tree is not known.
      return because("gitdir-file");
    }
    const dotGit = fromFolder(folder, pointer);
    const path = /[\\/]\.git$/.test(dotGit) ? dotGit.slice(0, -5) : dirname(dotGit);
    // git marks a tree prunable when its gitdir file points to a missing location, except a locked tree.
    const prunable = !locked && files.fileStat(dotGit) === null;
    const head = headOf(repo, folder, files);
    if (head === null) return because("head");
    list.push({ path, ...head, bare: false, locked, prunable });
  }
  return list;
}

/** One entry of the index of git. */
export interface IndexEntry {
  readonly path: string;
  readonly ctimeS: number;
  readonly ctimeNs: number;
  readonly mtimeS: number;
  readonly mtimeNs: number;
  readonly mode: number;
  readonly size: number;
  readonly stage: number;
  readonly skipWorktree: boolean;
  readonly intentToAdd: boolean;
  /** True after `git update-index --assume-unchanged`: git does not compare the file. */
  readonly assumeUnchanged: boolean;
}

/** The parts of the index that the check of a clean tree uses. */
export interface GitIndex {
  readonly entries: readonly IndexEntry[];
  /** The tree of the cache tree for the top folder, or `null` when the cache tree is not valid for it. */
  readonly rootTree: string | null;
  /** True when the index has an extension that the reader does not know as safe, for example a split index. */
  readonly unsure: boolean;
}

/** The extensions of the index that change no fact of the check. */
const SAFE_EXTENSIONS: ReadonlySet<string> = new Set(["TREE", "REUC", "UNTR", "FSMN", "EOIE", "IEOT"]);

/** This function reads the index of git, versions 2, 3 and 4, or gives `null` when it is not valid. */
export function parseIndex(data: Buffer, hashLength = 20): GitIndex | null {
  if (data.length < 12 + hashLength || data.toString("latin1", 0, 4) !== "DIRC") return null;
  const version = data.readUInt32BE(4);
  if (version < 2 || version > 4) return null;
  const count = data.readUInt32BE(8);
  const end = data.length - hashLength;
  const entries: IndexEntry[] = [];
  let at = 12;
  // Version 4 removes bytes from the end of the path before, and not characters
  let previous: Buffer = Buffer.alloc(0);
  for (let index = 0; index < count; index++) {
    const start = at;
    if (at + 40 + hashLength + 2 > end) return null;
    const flags = data.readUInt16BE(at + 40 + hashLength);
    at += 40 + hashLength + 2;
    let extended = 0;
    if ((flags & 0x4000) !== 0) {
      if (version < 3) return null;
      extended = data.readUInt16BE(at);
      at += 2;
    }
    let name: Buffer;
    if (version === 4) {
      let strip = 0;
      let byte: number;
      do {
        byte = data[at++] ?? 0;
        strip = (strip << 7) | (byte & 0x7f);
        if ((byte & 0x80) !== 0) strip += 1;
      } while ((byte & 0x80) !== 0);
      const zero = data.indexOf(0, at);
      if (zero < 0 || strip < 0 || strip > previous.length) return null;
      name = Buffer.concat([previous.subarray(0, previous.length - strip), data.subarray(at, zero)]);
      at = zero + 1;
    } else {
      const zero = data.indexOf(0, at);
      if (zero < 0) return null;
      name = data.subarray(at, zero);
      // The entries of versions 2 and 3 end with 1 to 8 zero bytes, to a multiple of 8 bytes.
      at = start + Math.ceil((zero + 1 - start) / 8) * 8;
    }
    previous = name;
    entries.push({
      path: name.toString("utf8"),
      ctimeS: data.readUInt32BE(start),
      ctimeNs: data.readUInt32BE(start + 4),
      mtimeS: data.readUInt32BE(start + 8),
      mtimeNs: data.readUInt32BE(start + 12),
      mode: data.readUInt32BE(start + 24),
      size: data.readUInt32BE(start + 36),
      stage: (flags >> 12) & 3,
      skipWorktree: (extended & 0x4000) !== 0,
      intentToAdd: (extended & 0x2000) !== 0,
      assumeUnchanged: (flags & 0x8000) !== 0,
    });
  }
  let rootTree: string | null = null;
  let unsure = false;
  while (at + 8 <= end) {
    const signature = data.toString("latin1", at, at + 4);
    const size = data.readUInt32BE(at + 4);
    const body = data.subarray(at + 8, at + 8 + size);
    if (!SAFE_EXTENSIONS.has(signature)) unsure = true;
    if (signature === "TREE") {
      // The first entry is the top folder: an empty path, the count of entries, a space, the count of subtrees, a newline.
      const zero = body.indexOf(0);
      const newline = body.indexOf(10, zero);
      const [entryCount] = body.toString("latin1", zero + 1, newline).split(" ");
      if (zero === 0 && Number(entryCount) >= 0) rootTree = body.toString("hex", newline + 1, newline + 1 + hashLength);
    }
    at += 8 + size;
  }
  return { entries, rootTree, unsure };
}

/** This function tells if the data of a file are the data that the index holds for it. */
function sameStat(entry: IndexEntry, stat: GitFileStat): boolean {
  const seconds = (ns: bigint): number => Number((ns / 1_000_000_000n) & 0xffff_ffffn);
  const nanos = (ns: bigint): number => Number(ns % 1_000_000_000n);
  if (stat.kind !== "file" || stat.size % 2 ** 32 !== entry.size) return false;
  if (stat.executable !== undefined && stat.executable !== ((entry.mode & 0o100) !== 0)) return false;
  if (seconds(stat.mtimeNs) !== entry.mtimeS || seconds(stat.ctimeNs) !== entry.ctimeS) return false;
  // A git with no nanoseconds writes 0, and then compares only the seconds.
  if (entry.mtimeNs !== 0 && nanos(stat.mtimeNs) !== entry.mtimeNs) return false;
  if (entry.ctimeNs !== 0 && nanos(stat.ctimeNs) !== entry.ctimeNs) return false;
  return true;
}

/**
 * This function tells if a linked tree is clean, as `git status --porcelain --untracked-files=normal` gives no line. It
 * gives `false` when it is sure of a change, and `null` when it is not sure. Then git status decides.
 *
 * The tree is clean when each of these is true:
 *
 * - The cache tree of the index is valid for the top folder, and it is the tree of the commit of HEAD. Thus the index has
 *   no staged change.
 * - Each tracked file has the data of the index: the size, the program bit, the time of change and the `ctime`. Then git reads no file too.
 * - The index is older than each tracked file, so no file has a change in the same instant as the index ("racy git").
 * - Each other file outside `.git` is ignored by a rule of `.gitignore` or `info/exclude`.
 *
 * The read is one span with its outcome and the cause of a read that is not sure.
 */
export function cleanFromFiles(tree: string, repo: GitRepoFiles, files: GitFileAccess): boolean | null {
  return inReadSpan("git.repo_files.clean", (because) => readClean(tree, repo, files, because));
}

/** The signs of a rule that match one byte in git, and one character in the rules of `@mark1russell7/files`. */
const BYTE_RULE = /[?[]/;

function readClean(tree: string, repo: GitRepoFiles, files: GitFileAccess, because: (cause: string) => null): boolean | null {
  const gitDir = gitDirFromLink(files.readText(join(tree, ".git")) ?? "", tree);
  if (gitDir === undefined) return because("git-file");
  // A replacement of the commit has another tree
  if (repo.hasReplacements()) return because("replacements");
  const head = headOf(repo, gitDir, files)?.head ?? null;
  const commit = head === null ? null : repo.commit(head);
  if (head === null || commit === null) return because("head");
  const indexPath = join(gitDir, "index");
  const indexStat = files.fileStat(indexPath);
  const data = readAll(files, indexPath);
  const index = data === null ? null : parseIndex(data, head.length / 2);
  if (index === null || indexStat === null || index.unsure) return because("index");
  if (index.rootTree !== null && index.rootTree !== commit.tree) return false;
  if (index.rootTree === null) return because("index");
  const tracked = new Set<string>();
  for (const entry of index.entries) {
    // A file that git does not compare, and a name that is no UTF-8 text: git status decides.
    if (entry.assumeUnchanged || entry.path.includes("\uFFFD")) return null;
    tracked.add(entry.path);
    // A conflict, an entry of `git add -N`, a submodule, a link or a sparse folder: git status decides.
    if (entry.stage !== 0 || entry.intentToAdd || (entry.mode & 0o170000) !== 0o100000) return null;
    if (entry.skipWorktree) continue;
    const stat = files.fileStat(join(tree, ...entry.path.split("/")));
    if (stat === null) return false;
    if (!sameStat(entry, stat)) return null;
    const entryNs = BigInt(entry.mtimeS) * 1_000_000_000n + BigInt(entry.mtimeNs);
    if (entryNs >= indexStat.mtimeNs) return null;
  }
  const exclude = files.readText(join(repo.common, "info", "exclude")) ?? "";
  const rules = compileIgnore(exclude, "");
  if (rules === null) return because("ignore-rules");
  let byteRules = BYTE_RULE.test(exclude);
  // Each folder adds the rules of its own `.gitignore` after the rules of the folders above it.
  const stack: { folder: string; relative: string; rules: IgnoreRule[] }[] = [{ folder: tree, relative: "", rules }];
  while (stack.length > 0) {
    const { folder, relative, rules: above } = stack.pop() as { folder: string; relative: string; rules: IgnoreRule[] };
    const entries = files.entries(folder);
    if (entries === null) return because("folder");
    let here = above;
    if (entries.some((entry) => entry.name === ".gitignore" && entry.kind === "file")) {
      const text = files.readText(join(folder, ".gitignore")) ?? "";
      const own = compileIgnore(text, relative);
      if (own === null) return because("ignore-rules");
      byteRules ||= BYTE_RULE.test(text);
      here = [...above, ...own];
    }
    for (const entry of entries) {
      const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
      if (relative === "" && entry.name === ".git") continue;
      // A `.git` below the top is a repository in the tree: git status decides.
      if (entry.name === ".git") return because("nested-repository");
      // A letter that is not ASCII has more than one byte, so such a rule can ignore more here than in git
      // eslint-disable-next-line no-control-regex
      if (byteRules && /[^\0-\x7f]/.test(path) && !tracked.has(path)) return because("ignore-rules");
      if (entry.kind === "dir") {
        if (!isIgnored(path, true, here)) stack.push({ folder: join(folder, entry.name), relative: path, rules: here });
        continue;
      }
      if (tracked.has(path) || isIgnored(path, false, here)) continue;
      return because("untracked-file");
    }
  }
  return true;
}

/** This function gives the kind of a directory entry or of a stat. */
function kindOf(entry: { isSymbolicLink(): boolean; isDirectory(): boolean }): "dir" | "file" | "link" {
  return entry.isSymbolicLink() ? "link" : entry.isDirectory() ? "dir" : "file";
}

/**
 * This function gives the access to the local disk through `node:fs`. Each read gives `null` when it fails. The `ctime`
 * is the time of creation on Windows, as in Git for Windows. On other systems, it is the time of the last change of the data.
 */
export function nodeGitFileAccess(platform: NodeJS.Platform = process.platform): GitFileAccess {
  return {
    entries: (path) => {
      try {
        return readdirSync(path, { withFileTypes: true }).map((entry) => ({ name: entry.name, kind: kindOf(entry) }));
      } catch {
        return null;
      }
    },
    readText: (path) => {
      try {
        return readFileSync(path, "utf8");
      } catch {
        return null;
      }
    },
    readAt: (path, position, length) => {
      let handle: number | null = null;
      try {
        handle = openSync(path, "r");
        const buffer = Buffer.alloc(length);
        const read = readSync(handle, buffer, 0, length, position);
        return buffer.subarray(0, read);
      } catch {
        return null;
      } finally {
        if (handle !== null) closeSync(handle);
      }
    },
    fileStat: (path) => {
      try {
        const stats = lstatSync(path, { bigint: true });
        const ctimeNs = platform === "win32" ? stats.birthtimeNs : stats.ctimeNs;
        // Windows has no execute bit
        return { kind: kindOf(stats), size: Number(stats.size), mtimeNs: stats.mtimeNs, ctimeNs, ...(platform === "win32" ? {} : { executable: (stats.mode & 0o100n) !== 0n }) };
      } catch {
        return null;
      }
    },
  };
}
