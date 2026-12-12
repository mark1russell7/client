/**
 * The kept files of the local models: a device gets a model file one time, checks it, and keeps it.
 *
 * - The device gets the file from the folder of the site. It checks the size and the SHA-256 as the bytes come.
 *   Thus a file of 491 MB needs no second copy in memory.
 * - A file that fails its check is dropped, so the store keeps no bad file.
 * - The store is a parameter. `originStore` of the entry `./browser` keeps the files in the private file store of the origin (OPFS).
 *   `memoryStore` keeps them in memory, for a test or a host with no file store.
 */
import { createSha256 } from "@mark1russell7/rigor-generators";
import { LocalModelError } from "./errors.js";
import { fetchStep, type ConnectionFacts, type FetchStep } from "./fetch-step.js";
import type { KeptFile, LocalModel } from "./models.js";
import { KEEP_DURATION_METRIC, KEEP_SPAN, observed } from "./telemetry.js";

/** The result of the check of a file: the right file, a file of the wrong size, or a file with the wrong hash. */
export type FileCheck = "ok" | "wrong-size" | "wrong-hash";

/** The place where the bytes of a new file go. */
export interface Sink {
  readonly write: (chunk: Uint8Array) => Promise<void>;
  /** This function ends the new copy, and it replaces the old copy. */
  readonly close: () => Promise<void>;
  /** This function drops the new copy. The old copy stays. */
  readonly abort: () => Promise<void>;
}

/** The store of the kept files on the device. */
export interface FileStore {
  /** This function gives the kept file, or undefined when the device does not keep it, or keeps a file of the wrong size. */
  readonly read: (kept: KeptFile) => Promise<Blob | undefined>;
  /** This function opens a new copy of a file. The old copy stays until `close`. */
  readonly open: (kept: KeptFile) => Promise<Sink>;
  readonly remove: (kept: KeptFile) => Promise<void>;
  /** This function gives the names of the kept files. */
  readonly names: () => Promise<string[]>;
}

/** This function gives a store in memory. A test uses it, or a host with no file store. */
export function memoryStore(): FileStore {
  const files = new Map<string, Blob>();
  return {
    read: async (kept) => {
      const file = files.get(kept.file);
      return file !== undefined && (kept.bytes === undefined || file.size === kept.bytes) ? file : undefined;
    },
    open: async (kept) => {
      const chunks: Uint8Array[] = [];
      return {
        write: async (chunk) => {
          chunks.push(chunk.slice());
        },
        close: async () => {
          files.set(kept.file, new Blob(chunks as Uint8Array<ArrayBuffer>[]));
        },
        abort: async () => {
          chunks.length = 0;
        },
      };
    },
    remove: async (kept) => {
      files.delete(kept.file);
    },
    names: async () => [...files.keys()],
  };
}

/**
 * This function copies a stream of bytes into a sink, and checks the size and the SHA-256 of the bytes as they come.
 * A file that fails its check is dropped. The function gives the count of bytes to `progress` after each chunk.
 *
 * @throws the error of the stream or of the sink, after it drops the new copy.
 */
export async function keepStream(stream: ReadableStream<Uint8Array>, kept: KeptFile, sink: Sink, progress?: (bytes: number) => void): Promise<FileCheck> {
  const hash = createSha256();
  let bytes = 0;
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (kept.bytes !== undefined && bytes > kept.bytes) {
        // The file is too large: the rest of the stream does not come.
        await reader.cancel().catch(() => undefined);
        break;
      }
      hash.update(value);
      await sink.write(value);
      progress?.(bytes);
    }
  } catch (error) {
    await sink.abort().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
  const check: FileCheck = kept.bytes !== undefined && bytes !== kept.bytes ? "wrong-size" : kept.sha256 !== undefined && hash.digest() !== kept.sha256 ? "wrong-hash" : "ok";
  if (check === "ok") await sink.close();
  else await sink.abort();
  return check;
}

/** The fetch of a file. The default is the global `fetch`. A test gives another fetch. */
export type FileFetch = (url: string) => Promise<Response>;

/** The options of `keptFile`. */
export interface KeptFileOptions {
  /** The function that gets the count of bytes after each chunk. */
  readonly progress?: ((bytes: number) => void) | undefined;
  /** The fetch of the file. The default is the global `fetch`. */
  readonly fetch?: FileFetch | undefined;
}

/**
 * This function gives the kept file. When the device does not keep it, the function gets it from `url` and keeps it first.
 * A span `llm.model.keep` and the histogram `llm.model.keep.duration` record each call, with `llm.model.source`: `store` or `network`.
 *
 * @throws LocalModelError `FETCH` when the fetch fails, and `CHECK` when the file fails its check.
 */
export async function keptFile(kept: KeptFile, url: string, store: FileStore, options: KeptFileOptions = {}): Promise<Blob> {
  return observed({ span: KEEP_SPAN, metric: KEEP_DURATION_METRIC, attributes: { "llm.model.file": kept.file } }, async (note) => {
    const have = await store.read(kept);
    if (have !== undefined) {
      note({ "llm.model.source": "store" });
      return have;
    }
    note({ "llm.model.source": "network" });
    const get = options.fetch ?? fetch;
    let response: Response;
    try {
      response = await get(url);
    } catch (error) {
      throw new LocalModelError("FETCH", `The device cannot get the file ${kept.file}.`, { cause: error });
    }
    if (!response.ok || response.body === null) {
      throw new LocalModelError("FETCH", `The device cannot get the file ${kept.file}: the answer was ${response.status}.`, { status: response.status });
    }
    const check = await keepStream(response.body, kept, await store.open(kept), options.progress);
    if (check !== "ok") throw new LocalModelError("CHECK", `The file ${kept.file} from the site is not correct (${check}).`);
    const file = await store.read(kept);
    if (file === undefined) throw new LocalModelError("NOT_KEPT", `The device did not keep the file ${kept.file}.`);
    return file;
  });
}

/**
 * This function gives the next step of a model file on this device: it reads the store, then applies `fetchStep`.
 *
 * @param tapped - True when the reader tapped to get the file.
 */
export async function modelStep(model: LocalModel, store: FileStore, facts: ConnectionFacts, tapped: boolean): Promise<FetchStep> {
  const kept = (await store.read(model)) !== undefined;
  return fetchStep(model, facts, { kept, tapped });
}

/** This function gives the name of the file of a URL: the part after the last slash, with no query and no fragment. */
export function fileOf(url: string): string {
  const path = url.replace(/[?#].*$/su, "");
  return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * This function gives the URL of the folder of the model files, or undefined when the site has no such folder.
 * `folder` is relative to `base`, or an absolute path or URL. A site with no folder sends no request that fails.
 */
export function modelsFolder(folder: string | undefined, base: string = "/"): string | undefined {
  if (folder === undefined || folder === "") return undefined;
  const slashed = folder.replace(/\/?$/u, "/");
  return /^(?:[a-z][a-z0-9+.-]*:|\/)/iu.test(slashed) ? slashed : `${base.replace(/\/?$/u, "/")}${slashed}`;
}

/** This function gives the URL of a file in the folder of the model files. */
export function modelUrl(kept: KeptFile, folder: string): string {
  return `${folder.replace(/\/?$/u, "/")}${kept.file}`;
}
