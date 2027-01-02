/**
 * The second copy of a media store, over two blob stores of `@mark1russell7/backup`.
 *
 * `replicate()` of backup copies the snapshots of a folder. A media store has no snapshot: its records are refs. Thus this
 * file copies the records `media/files/<id>` with their chunks, and the records of the documents.
 *
 * - `copyMedia()` writes each file that the second copy does not have: the chunks first, then the record. Thus a record of
 *   the second copy always had its chunks, also after a stop in the middle. A new start goes on from there.
 * - `verifyMedia()` reads each chunk of each file in both copies. It checks the SHA-256 of each chunk and of each file.
 * - `repairMedia()` writes the lost and bad files of one copy from the other copy.
 * - `runMediaCopy()` is one round: a copy, then the check of each file that the copy saw.
 *
 * A copy does not repair a file that the second copy has a record of. Thus the check finds a lost blob, and a person sees it.
 *
 * The bytes of an open upload stay in the first store only. A document goes to the second copy with its files `pending`.
 */

import { BackupError, type BlobStore, type StoredBytes } from "@mark1russell7/backup";
import { createSha256 } from "@mark1russell7/rigor-generators";
import { roundChecks, type MediaCopyChecks } from "./copy-checks.js";
import { isMediaId } from "./document.js";
import { DOC_PREFIX, FILE_PREFIX, lockOf, readStoredBytes, writeStoredBytes } from "./records.js";
import { MEDIA_ATTRIBUTES, observedMediaCall, type MediaCallReport, type MediaObserveOptions } from "./telemetry.js";

/** The code of a copy that lost a file or a chunk, or that has a bad one. It is also the `error.type` of the telemetry. */
export const COPY_BROKEN = "COPY_BROKEN";

/** The name of one of the two copies: `first` is the store of the app, and `second` is its copy. */
export type MediaCopyName = "first" | "second";

/** One problem of a copy. */
export interface MediaCopyProblem {
  readonly copy: MediaCopyName;
  /** The id of the file. */
  readonly file: string;
  /** The id of the chunk. Without it, the problem is in the record or in the SHA-256 of all the bytes of the file. */
  readonly chunk?: string | undefined;
  /** `missing`: the copy does not have the record or the chunk. `bad`: the bytes do not have the SHA-256 of the id. */
  readonly state: "missing" | "bad";
}

/** The error of a round that found a problem in one of the two copies. */
export class MediaCopyError extends Error {
  override readonly name = "MediaCopyError";
  readonly code: typeof COPY_BROKEN = COPY_BROKEN;
  readonly problems: readonly MediaCopyProblem[];

  constructor(problems: readonly MediaCopyProblem[]) {
    const count = (copy: MediaCopyName): number => problems.filter((problem) => problem.copy === copy).length;
    super(`The two copies of the media store have problems: ${count("first")} in the first copy and ${count("second")} in the second copy`);
    this.problems = problems;
  }
}

/** The options of each step of the copy. */
export interface MediaCopyOptions {
  /** This signal stops the step between two chunks. A new start goes on. */
  readonly signal?: AbortSignal | undefined;
}

/** The result of `copyMedia()`. */
export interface MediaCopyResult {
  /** The sorted ids of the files of both stores at the start of the copy. */
  readonly ids: readonly string[];
  /** The count of the files that the copy wrote. */
  readonly files: number;
  /** The count of the chunks that the copy wrote. */
  readonly chunks: number;
  /** The count of the bytes of those chunks. */
  readonly bytes: number;
  /** The count of the documents that the copy wrote. */
  readonly documents: number;
  /** The problems of the first store that stopped the copy of a file. */
  readonly problems: readonly MediaCopyProblem[];
}

/** The options of `verifyMedia()`. */
export interface MediaVerifyOptions extends MediaCopyOptions {
  /**
   * The ids of the files to check. The default is each file of the two copies. The check then finds a file that completed
   * after the last copy, and the second copy does not have it yet.
   */
  readonly ids?: Iterable<string> | undefined;
}

/** The result of `verifyMedia()`. */
export interface MediaVerifyResult {
  /** True when each file is in both copies with the right SHA-256. */
  readonly ok: boolean;
  /** The count of the files that the check examined. */
  readonly files: number;
  /** The count of the chunks that the check read, in both copies. */
  readonly chunks: number;
  readonly problems: readonly MediaCopyProblem[];
}

/** The result of `repairMedia()`. */
export interface MediaRepairResult {
  /** The count of the files that the repair wrote. */
  readonly files: number;
  /** The problems that stay. Each one is in the copy that the repair read. */
  readonly problems: readonly MediaCopyProblem[];
}

/** The result of `runMediaCopy()`. */
export interface MediaCopyRun {
  readonly copied: MediaCopyResult;
  readonly verified: MediaVerifyResult;
}

/** The options of `runMediaCopy()`. */
export interface MediaCopyRunOptions extends MediaCopyOptions {
  /** True throws a `MediaCopyError` when the check finds a problem. A scheduled run uses it, so its round fails. */
  readonly strict?: boolean | undefined;
  /**
   * The budget of the check of a round. The round then checks the new files, the files with a problem, and the files with the
   * oldest checks up to the budget. The default is a check of each file in each round, which reads all bytes of the two stores.
   */
  readonly checks?: MediaCopyChecks | undefined;
}

type Found = Pick<MediaCopyProblem, "chunk" | "state">;

const report = (problems: readonly unknown[], spanAttributes: MediaCallReport["spanAttributes"]): MediaCallReport => ({
  outcome: problems.length === 0 ? "ok" : "error",
  ...(problems.length === 0 ? {} : { errorType: COPY_BROKEN }),
  spanAttributes: { ...spanAttributes, [MEDIA_ATTRIBUTES.problems]: problems.length },
});

/** This function gives the options of the telemetry. A stop of the caller is no failure, but the end of a time limit is one. */
const observed = (signal: AbortSignal | undefined): MediaObserveOptions => ({
  histogram: "copies",
  stopped: () => signal?.aborted === true && (signal.reason as { name?: unknown } | undefined)?.name !== "TimeoutError",
});

function requireTwo(first: BlobStore, second: BlobStore): void {
  if (first === second) throw new RangeError("The two copies of a media store are two different blob stores");
}

async function namesOf(blobs: BlobStore, prefix: string): Promise<string[]> {
  const names: string[] = [];
  for await (const name of blobs.refs.names(prefix)) names.push(name.slice(prefix.length));
  return names;
}

const fileIds = async (blobs: BlobStore): Promise<string[]> => (await namesOf(blobs, FILE_PREFIX)).filter(isMediaId);

/** This function gives the bytes of a chunk, or the state of a chunk that is not there or not correct. */
async function chunkOf(blobs: BlobStore, chunk: StoredBytes["chunks"][number]): Promise<Uint8Array | Found["state"]> {
  try {
    const bytes = await blobs.get(chunk.id);
    if (bytes === undefined) return "missing";
    return bytes.length === chunk.size ? bytes : "bad";
  } catch (error) {
    if (error instanceof BackupError && (error.code === "bad-hash" || error.code === "bad-seal")) return "bad";
    throw error;
  }
}

/** This function reads each chunk of a file and gives the problems. `visit` gets each correct chunk. */
async function readFile(
  blobs: BlobStore,
  id: string,
  signal: AbortSignal | undefined,
  visit?: (chunk: StoredBytes["chunks"][number], bytes: Uint8Array) => Promise<void>,
): Promise<{ readonly record?: StoredBytes; readonly chunks: number; readonly problems: readonly Found[] }> {
  signal?.throwIfAborted();
  const record = await readStoredBytes(blobs, id);
  if (typeof record === "string") return { chunks: 0, problems: [{ state: record }] };
  const problems: Found[] = [];
  const hash = createSha256();
  for (const chunk of record.chunks) {
    signal?.throwIfAborted();
    const bytes = await chunkOf(blobs, chunk);
    if (typeof bytes === "string") {
      problems.push({ chunk: chunk.id, state: bytes });
      continue;
    }
    hash.update(bytes);
    await visit?.(chunk, bytes);
  }
  if (problems.length === 0 && hash.digest() !== id) problems.push({ state: "bad" });
  return { record, chunks: record.chunks.length, problems };
}

/**
 * This function writes one file of `from` in `to`: each chunk that `to` lost or that is bad there, then the record. It
 * writes no record when `from` has a problem.
 */
async function writeFile(from: BlobStore, to: BlobStore, id: string, signal: AbortSignal | undefined) {
  let chunks = 0;
  let bytes = 0;
  const problems = await lockOf(to).run(id, async () => {
    const read = await readFile(from, id, signal, async (chunk, data) => {
      const state = await to.check(chunk.id);
      if (state === "ok") return;
      // A put writes nothing over a blob with the same key, so the bad blob goes first.
      if (state === "bad") await to.delete(chunk.id);
      await to.put(data);
      chunks += 1;
      bytes += data.length;
    });
    if (read.record !== undefined && read.problems.length === 0) await writeStoredBytes(to, read.record);
    return read.problems;
  });
  return { chunks, bytes, problems };
}

const sameBytes = (a: Uint8Array, b: Uint8Array | undefined): boolean => b !== undefined && a.length === b.length && a.every((byte, at) => byte === b[at]);

/** This function writes each document of `from` that `to` does not have with the same bytes. It gives the count. */
async function writeDocuments(from: BlobStore, to: BlobStore, signal: AbortSignal | undefined): Promise<number> {
  let written = 0;
  for (const name of await namesOf(from, DOC_PREFIX)) {
    signal?.throwIfAborted();
    const ref = `${DOC_PREFIX}${name}`;
    const bytes = await from.refs.get(ref);
    // A document can go from the store after the list of the names
    if (bytes === undefined || sameBytes(bytes, await to.refs.get(ref))) continue;
    await to.refs.put(ref, bytes);
    written += 1;
  }
  return written;
}

/**
 * This function copies each complete file and each document that `second` does not have. It writes nothing in `first`. A
 * file with a record in `second` stays as it is: `verifyMedia()` checks it, and `repairMedia()` repairs it.
 */
export async function copyMedia(first: BlobStore, second: BlobStore, options: MediaCopyOptions = {}): Promise<MediaCopyResult> {
  requireTwo(first, second);
  const { signal } = options;
  return observedMediaCall(
    "media.copy",
    {},
    async () => {
      const own = await fileIds(first);
      const have = new Set(await fileIds(second));
      const problems: MediaCopyProblem[] = [];
      const sum = { files: 0, chunks: 0, bytes: 0 };
      for (const id of own) {
        if (have.has(id)) continue;
        const written = await writeFile(first, second, id, signal);
        sum.chunks += written.chunks;
        sum.bytes += written.bytes;
        if (written.problems.length === 0) sum.files += 1;
        for (const problem of written.problems) problems.push({ copy: "first", file: id, ...problem });
      }
      const documents = await writeDocuments(first, second, signal);
      return { ids: [...new Set([...own, ...have])].sort(), ...sum, documents, problems };
    },
    ({ files, chunks, bytes, problems }) => report(problems, { [MEDIA_ATTRIBUTES.files]: files, [MEDIA_ATTRIBUTES.chunks]: chunks, [MEDIA_ATTRIBUTES.bytes]: bytes }),
    observed(signal),
  );
}

/** This function checks that each file is in both copies, with the right SHA-256 of each chunk and of the file. It writes nothing. */
export async function verifyMedia(first: BlobStore, second: BlobStore, options: MediaVerifyOptions = {}): Promise<MediaVerifyResult> {
  requireTwo(first, second);
  const { signal } = options;
  return observedMediaCall(
    "media.verify",
    {},
    async () => {
      const ids = [...new Set(options.ids ?? [...(await fileIds(first)), ...(await fileIds(second))])].sort();
      const problems: MediaCopyProblem[] = [];
      let chunks = 0;
      for (const id of ids) {
        for (const [copy, blobs] of [["first", first], ["second", second]] as const) {
          const read = await readFile(blobs, id, signal);
          chunks += read.chunks;
          for (const problem of read.problems) problems.push({ copy, file: id, ...problem });
        }
      }
      return { ok: problems.length === 0, files: ids.length, chunks, problems };
    },
    ({ files, chunks, problems }) => report(problems, { [MEDIA_ATTRIBUTES.files]: files, [MEDIA_ATTRIBUTES.chunks]: chunks }),
    observed(signal),
  );
}

/**
 * This function writes each lost or bad file of one copy from the other copy. It first reads the file in the other copy,
 * so a bad file changes nothing. It writes no document, because a document of the second copy can be older.
 *
 * @param copy - The copy to repair.
 */
export async function repairMedia(first: BlobStore, second: BlobStore, copy: MediaCopyName, options: MediaCopyOptions = {}): Promise<MediaRepairResult> {
  requireTwo(first, second);
  const { signal } = options;
  const [from, to, source] = copy === "first" ? ([second, first, "second"] as const) : ([first, second, "first"] as const);
  return observedMediaCall(
    "media.repair",
    { [MEDIA_ATTRIBUTES.copy]: copy },
    async () => {
      const problems: MediaCopyProblem[] = [];
      let files = 0;
      for (const id of new Set([...(await fileIds(from)), ...(await fileIds(to))])) {
        if ((await readFile(to, id, signal)).problems.length === 0) continue;
        const healthy = await readFile(from, id, signal);
        const left = healthy.problems.length > 0 ? healthy.problems : (await writeFile(from, to, id, signal)).problems;
        if (left.length === 0) files += 1;
        for (const problem of left) problems.push({ copy: source, file: id, ...problem });
      }
      return { files, problems };
    },
    ({ files, problems }) => report(problems, { [MEDIA_ATTRIBUTES.files]: files }),
    observed(signal),
  );
}

/**
 * This function is one round of the copy: `copyMedia()`, then `verifyMedia()` of each file that the copy saw. Thus a file
 * that completes during the round is no problem: the next round copies it. With `checks`, a round checks only a part of the files.
 */
export async function runMediaCopy(first: BlobStore, second: BlobStore, options: MediaCopyRunOptions = {}): Promise<MediaCopyRun> {
  const { signal, strict = false, checks } = options;
  const copied = await copyMedia(first, second, { signal });
  const round = checks === undefined ? undefined : await roundChecks(first, second, copied.ids, checks);
  const verified = await verifyMedia(first, second, { signal, ids: round?.ids ?? copied.ids });
  await round?.done(new Set(verified.problems.map(({ file }) => file)));
  if (strict && !verified.ok) throw new MediaCopyError(verified.problems);
  return { copied, verified };
}
