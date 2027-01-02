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
 * A bad record of a document in the first store does not go to the second copy, so the second copy keeps its good record. An
 * error of one blob or one record is a problem with the state `unreadable`, and the step goes on with the others.
 *
 * A copy does not repair a file that the second copy has a record of. Thus the check finds a lost blob, and a person sees it.
 *
 * The proofs of a store with `proof: "bytes"` go with the documents, so each owner keeps its right in the second copy.
 *
 * The bytes of an open upload stay in the first store only. A document goes to the second copy with its files `pending`.
 */

import { BackupError, type BlobStore, type StoredBytes } from "@mark1russell7/backup";
import { createSha256 } from "@mark1russell7/rigor-generators";
import { isMediaId } from "./document.js";
import { DOC_PREFIX, FILE_PREFIX, PROOF_MARK, PROVED_PREFIX, docRef, isDocumentRecord, lockOf, readStoredBytes, writeStoredBytes } from "./records.js";
import { errorTypeOf, MEDIA_ATTRIBUTES, observedMediaCall, type MediaCallReport, type MediaObserveOptions } from "./telemetry.js";

/** The code of a copy that lost a file or a chunk, or that has a bad one. It is also the `error.type` of the telemetry. */
export const COPY_BROKEN = "COPY_BROKEN";

/** The name of one of the two copies: `first` is the store of the app, and `second` is its copy. */
export type MediaCopyName = "first" | "second";

/** One problem of a copy. It is in a file or in the record of a document. Without both, it is in the mark of the proofs. */
export interface MediaCopyProblem {
  readonly copy: MediaCopyName;
  /** The id of the file. */
  readonly file?: string | undefined;
  /** The name of the document. */
  readonly document?: string | undefined;
  /** The id of the chunk. Without it, the problem is in the record or in the SHA-256 of all the bytes of the file. */
  readonly chunk?: string | undefined;
  /**
   * `missing`: the copy does not have the record or the chunk. `bad`: the bytes do not have the SHA-256 of the id, or the
   * record is not correct. `unreadable`: the store gave an error, for example `EIO`, so the state is not known.
   */
  readonly state: "missing" | "bad" | "unreadable";
  /** The code or the class of the error of an `unreadable` problem, for example `EIO`. */
  readonly error?: string | undefined;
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
  /** The sorted names of the documents of the first store at the start of their copy. */
  readonly documentNames: readonly string[];
  /** The problems that stopped the copy of a file or of a document. */
  readonly problems: readonly MediaCopyProblem[];
}

/** The options of `verifyMedia()`. */
export interface MediaVerifyOptions extends MediaCopyOptions {
  /**
   * The ids of the files to check. The default is each file of the two copies. The check then finds a file that completed
   * after the last copy, and the second copy does not have it yet.
   */
  readonly ids?: Iterable<string> | undefined;
  /**
   * The names of the documents to check. The default is each document of the two copies, and no document when `ids` has a
   * value. A document that the first store does not have is no problem, because a dropped document stays in the second copy.
   */
  readonly documents?: Iterable<string> | undefined;
}

/** The result of `verifyMedia()`. */
export interface MediaVerifyResult {
  /** True when each file is in both copies with the right SHA-256, and each record of a document is correct. */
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
  /** The problems that stay: the problems of the copy that the repair read, and the errors of a write. */
  readonly problems: readonly MediaCopyProblem[];
}

/** The result of `runMediaCopy()`. */
export interface MediaCopyRun {
  readonly copied: MediaCopyResult;
  readonly verified: MediaVerifyResult;
  /** The problems of the copy and of the check, each one time. */
  readonly problems: readonly MediaCopyProblem[];
}

/** The options of `runMediaCopy()`. */
export interface MediaCopyRunOptions extends MediaCopyOptions {
  /** True throws a `MediaCopyError` when the check finds a problem. A scheduled run uses it, so its round fails. */
  readonly strict?: boolean | undefined;
}

type Found = Pick<MediaCopyProblem, "chunk" | "state" | "error">;

/** This function gives the problem of an error of a store. The stop of the caller is no problem: it goes on as an error. */
function unreadable(error: unknown, signal: AbortSignal | undefined): Found {
  signal?.throwIfAborted();
  return { state: "unreadable", error: errorTypeOf(error) };
}

/** This function tells if the store has the bytes, and they are not correct. */
const isBadBytes = (error: unknown): boolean => error instanceof BackupError && (error.code === "bad-hash" || error.code === "bad-seal");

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

/** This function gives the bytes of a chunk, or the problem of a chunk that is not there, not correct or not readable. */
async function chunkOf(blobs: BlobStore, chunk: StoredBytes["chunks"][number], signal: AbortSignal | undefined): Promise<Uint8Array | Found> {
  try {
    const bytes = await blobs.get(chunk.id);
    if (bytes === undefined) return { state: "missing" };
    return bytes.length === chunk.size ? bytes : { state: "bad" };
  } catch (error) {
    return isBadBytes(error) ? { state: "bad" } : unreadable(error, signal);
  }
}

/** This function gives the record of a file, or its problem. */
async function fileRecordOf(blobs: BlobStore, id: string, signal: AbortSignal | undefined): Promise<StoredBytes | Found> {
  try {
    const record = await readStoredBytes(blobs, id);
    return typeof record === "string" ? { state: record } : record;
  } catch (error) {
    return isBadBytes(error) ? { state: "bad" } : unreadable(error, signal);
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
  const record = await fileRecordOf(blobs, id, signal);
  if ("state" in record) return { chunks: 0, problems: [record] };
  const problems: Found[] = [];
  const hash = createSha256();
  for (const chunk of record.chunks) {
    signal?.throwIfAborted();
    const bytes = await chunkOf(blobs, chunk, signal);
    if ("state" in bytes) {
      problems.push({ chunk: chunk.id, ...bytes });
      continue;
    }
    hash.update(bytes);
    await visit?.(chunk, bytes);
  }
  if (problems.length === 0 && hash.digest() !== id) problems.push({ state: "bad" });
  return { record, chunks: record.chunks.length, problems };
}

/** One of the two copies of a step. */
interface Side {
  readonly name: MediaCopyName;
  readonly blobs: BlobStore;
}

/**
 * This function writes one file of `from` in `to`: each chunk that `to` lost or that is bad there, then the record. It
 * writes no record when `from` has a problem. An error of `to` is a problem of `to`.
 */
async function writeFile(from: Side, to: Side, id: string, signal: AbortSignal | undefined) {
  let chunks = 0;
  let bytes = 0;
  const problem = (copy: Side) => (found: Found): MediaCopyProblem => ({ copy: copy.name, file: id, ...found });
  const problems = await lockOf(to.blobs).run(id, async () => {
    try {
      const read = await readFile(from.blobs, id, signal, async (chunk, data) => {
        const state = await to.blobs.check(chunk.id);
        if (state === "ok") return;
        // A put writes nothing over a blob with the same key, so the bad blob goes first.
        if (state === "bad") await to.blobs.delete(chunk.id);
        await to.blobs.put(data);
        chunks += 1;
        bytes += data.length;
      });
      if (read.record !== undefined && read.problems.length === 0) await writeStoredBytes(to.blobs, read.record);
      return read.problems.map(problem(from));
    } catch (error) {
      // An error of a read of `from` is a problem above, so this error comes from `to`
      return [problem(to)(unreadable(error, signal))];
    }
  });
  return { chunks, bytes, problems };
}

const sameBytes = (a: Uint8Array, b: Uint8Array | undefined): boolean => b !== undefined && a.length === b.length && a.every((byte, at) => byte === b[at]);

/** This function gives the bytes of the record of a document, or its problem. */
async function documentOf(blobs: BlobStore, name: string, signal: AbortSignal | undefined): Promise<Uint8Array | Found> {
  try {
    const bytes = await blobs.refs.get(docRef(name));
    if (bytes === undefined) return { state: "missing" };
    return isDocumentRecord(bytes) ? bytes : { state: "bad" };
  } catch (error) {
    return isBadBytes(error) ? { state: "bad" } : unreadable(error, signal);
  }
}

/** This function writes each correct document of `first` that `second` does not have with the same bytes. */
async function writeDocuments(first: BlobStore, second: BlobStore, signal: AbortSignal | undefined) {
  const names = (await namesOf(first, DOC_PREFIX)).sort();
  const problems: MediaCopyProblem[] = [];
  let written = 0;
  for (const name of names) {
    signal?.throwIfAborted();
    const bytes = await documentOf(first, name, signal);
    if ("state" in bytes) {
      // A document can go from the store after the list of the names
      if (bytes.state !== "missing") problems.push({ copy: "first", document: name, ...bytes });
      continue;
    }
    try {
      const old = await documentOf(second, name, signal);
      if (!("state" in old) && sameBytes(bytes, old)) continue;
      await second.refs.put(docRef(name), bytes);
      written += 1;
    } catch (error) {
      problems.push({ copy: "second", document: name, ...unreadable(error, signal) });
    }
  }
  return { names, written, problems };
}

/** This function writes each proof of the bytes of an owner that `second` does not have. A store without the option has none. */
async function writeProofs(first: BlobStore, second: BlobStore, signal: AbortSignal | undefined): Promise<MediaCopyProblem[]> {
  const problems: MediaCopyProblem[] = [];
  const proofs = await namesOf(first, PROVED_PREFIX);
  const have = new Set(proofs.length === 0 ? [] : await namesOf(second, PROVED_PREFIX));
  for (const name of proofs) {
    if (have.has(name)) continue;
    signal?.throwIfAborted();
    try {
      await second.refs.put(`${PROVED_PREFIX}${name}`, new Uint8Array(0));
    } catch (error) {
      problems.push({ copy: "second", file: name.split("/")[0]!, ...unreadable(error, signal) });
    }
  }
  return problems;
}

/**
 * This function copies each complete file and each correct document that `second` does not have. It writes nothing in
 * `first`. An error of one file or one document is a problem of the result, and the copy goes on with the others. A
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
        const written = await writeFile({ name: "first", blobs: first }, { name: "second", blobs: second }, id, signal);
        sum.chunks += written.chunks;
        sum.bytes += written.bytes;
        if (written.problems.length === 0) sum.files += 1;
        problems.push(...written.problems);
      }
      // The mark of the proofs tells about the documents of `first`, so the one of an earlier copy goes before them
      let marked: boolean | undefined;
      try {
        marked = (await first.refs.get(PROOF_MARK)) !== undefined;
      } catch (error) {
        // The mark of `second` stays. It can only make an owner send its bytes again
        problems.push({ copy: "first", ...unreadable(error, signal) });
      }
      try {
        if (marked === false && (await second.refs.get(PROOF_MARK)) !== undefined) await second.refs.delete(PROOF_MARK);
      } catch (error) {
        problems.push({ copy: "second", ...unreadable(error, signal) });
      }
      // The proofs go first, so a document of the second copy does not ask its owner for bytes that the owner sent
      problems.push(...(await writeProofs(first, second, signal)));
      const documents = await writeDocuments(first, second, signal);
      problems.push(...documents.problems);
      try {
        if (marked === true) await second.refs.put(PROOF_MARK, new Uint8Array(0));
      } catch (error) {
        problems.push({ copy: "second", ...unreadable(error, signal) });
      }
      return { ids: [...new Set([...own, ...have])].sort(), ...sum, documents: documents.written, documentNames: documents.names, problems };
    },
    ({ files, chunks, bytes, problems }) => report(problems, { [MEDIA_ATTRIBUTES.files]: files, [MEDIA_ATTRIBUTES.chunks]: chunks, [MEDIA_ATTRIBUTES.bytes]: bytes }),
    observed(signal),
  );
}

/**
 * This function checks that each file is in both copies, with the right SHA-256 of each chunk and of the file. It also
 * checks that each record of a document is correct, and that the second copy has the documents of the first. It writes nothing.
 */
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
      const names = [...new Set(options.documents ?? (options.ids !== undefined ? [] : [...(await namesOf(first, DOC_PREFIX)), ...(await namesOf(second, DOC_PREFIX))]))].sort();
      for (const name of names) {
        signal?.throwIfAborted();
        const own = await documentOf(first, name, signal);
        const copied = await documentOf(second, name, signal);
        const dropped = "state" in own && own.state === "missing";
        if ("state" in own && !dropped) problems.push({ copy: "first", document: name, ...own });
        if ("state" in copied && !(dropped && copied.state === "missing")) problems.push({ copy: "second", document: name, ...copied });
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
  const one: Side = { name: "first", blobs: first };
  const two: Side = { name: "second", blobs: second };
  const [from, to] = copy === "first" ? [two, one] : [one, two];
  return observedMediaCall(
    "media.repair",
    { [MEDIA_ATTRIBUTES.copy]: copy },
    async () => {
      const problems: MediaCopyProblem[] = [];
      let files = 0;
      for (const id of new Set([...(await fileIds(from.blobs)), ...(await fileIds(to.blobs))])) {
        if ((await readFile(to.blobs, id, signal)).problems.length === 0) continue;
        const source = (await readFile(from.blobs, id, signal)).problems;
        const left = source.length > 0 ? source.map((found) => ({ copy: from.name, file: id, ...found })) : (await writeFile(from, to, id, signal)).problems;
        if (left.length === 0) files += 1;
        problems.push(...left);
      }
      return { files, problems };
    },
    ({ files, problems }) => report(problems, { [MEDIA_ATTRIBUTES.files]: files }),
    observed(signal),
  );
}

/**
 * This function is one round of the copy: `copyMedia()`, then `verifyMedia()` of each file and each document that the copy saw. Thus a file
 * that completes during the round is no problem: the next round copies it.
 */
export async function runMediaCopy(first: BlobStore, second: BlobStore, options: MediaCopyRunOptions = {}): Promise<MediaCopyRun> {
  const { signal, strict = false } = options;
  const copied = await copyMedia(first, second, { signal });
  const verified = await verifyMedia(first, second, { signal, ids: copied.ids, documents: copied.documentNames });
  // The check can find a file good that the copy could not read one moment before, so each problem of the copy stays
  const problems = [...new Map([...verified.problems, ...copied.problems].map((problem) => [JSON.stringify(Object.entries(problem).sort()), problem])).values()];
  if (strict && problems.length > 0) throw new MediaCopyError(problems);
  return { copied, verified, problems };
}
