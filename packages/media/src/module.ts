/**
 * The procedures of @procedures/media as data. An import of this file registers nothing.
 *
 * The procedures need a store, so `mediaModule` has none. A host gives a store to `createMediaModule()`. The entry
 * `./store` has the store over a blob store of `@mark1russell7/backup`:
 *
 * ```ts
 * import { blobStore, folderBytes } from "@mark1russell7/backup";
 * import { mediaStore } from "@procedures/media/store";
 * createRegistry(createMediaModule({ store: mediaStore(blobStore(folderBytes(folder))) }));
 * ```
 *
 * The procedures are not MCP tools: a chunk is bytes for a client of the peer, not for a model.
 *
 * The owner token binds each upload to its owner. `media.put` gives the token. `media.chunk`, `media.status` and
 * `media.want` need it for a document with an owner. A wrong or missing token gives `NOT_OWNER`, also for an unknown
 * name. `media.read` needs no token: the host guards it, for example with the access rules of its documents.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/media
 */

import {
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  type AnyProcedure,
  type Effects,
  type ProcedureModule,
  type ProcedureRegistry,
  createProcedure,
} from "@procedures/client";
import type { MediaStore } from "./media-store.js";
import { mediaPut } from "./procedures/media/put.js";
import { mediaWant } from "./procedures/media/want.js";
import { mediaChunk } from "./procedures/media/chunk.js";
import { mediaStatus } from "./procedures/media/status.js";
import { mediaRead } from "./procedures/media/read.js";
import {
  MediaChunkInputSchema,
  MediaChunkOutputSchema,
  MediaPutInputSchema,
  MediaPutOutputSchema,
  MediaReadInputSchema,
  MediaReadOutputSchema,
  MediaStatusInputSchema,
  MediaStatusOutputSchema,
  MediaWantInputSchema,
  MediaWantOutputSchema,
  type MediaChunkInput,
  type MediaChunkOutput,
  type MediaPutInput,
  type MediaPutOutput,
  type MediaReadInput,
  type MediaReadOutput,
  type MediaStatusInput,
  type MediaStatusOutput,
  type MediaWantInput,
  type MediaWantOutput,
} from "./types.js";

// The host chooses the kind of the store (a folder, the S3 API), so the effects name the store as one resource.
const READS_STORE: Effects = { reads: ["media"], writes: [], idempotent: true, destructive: false };

/** This function gives the procedures of this package over the store. */
export function mediaProcedures(store: MediaStore): AnyProcedure[] {
  const mediaPutProcedure = createProcedure()
    .path(["media", "put"])
    .input(MediaPutInputSchema)
    .output(MediaPutOutputSchema)
    .meta({
      description: "Store a media document at once, and give the ids of the files that the store does not have, and the owner token",
      args: [],
      shorts: {},
      output: "json",
      // The document replaces a document with the same name, so the procedure is destructive.
      effects: { reads: ["media"], writes: ["media"], idempotent: true, destructive: true },
    })
    .handler(async (input: MediaPutInput): Promise<MediaPutOutput> => mediaPut(input, store))
    .build();

  const mediaWantProcedure = createProcedure()
    .path(["media", "want"])
    .input(MediaWantInputSchema)
    .output(MediaWantOutputSchema)
    .meta({
      description: "Give the ids of the files of a stored media document that the store does not have",
      args: [],
      shorts: {},
      output: "json",
      effects: READS_STORE,
    })
    .handler(async (input: MediaWantInput): Promise<MediaWantOutput> => mediaWant(input, store))
    .build();

  const mediaChunkProcedure = createProcedure()
    .path(["media", "chunk"])
    .input(MediaChunkInputSchema)
    .output(MediaChunkOutputSchema)
    .meta({
      description: "Store the bytes of one file at an offset, and check the SHA-256 of the file after its last byte",
      args: [],
      shorts: {},
      output: "json",
      // A wrong SHA-256 drops all the parts of the upload of the owner, so the procedure is destructive.
      effects: { reads: ["media"], writes: ["media"], idempotent: true, destructive: true },
    })
    .handler(async (input: MediaChunkInput): Promise<MediaChunkOutput> => mediaChunk(input, store))
    .build();

  const mediaStatusProcedure = createProcedure()
    .path(["media", "status"])
    .input(MediaStatusInputSchema)
    .output(MediaStatusOutputSchema)
    .meta({
      description: "Give a stored media document with the state of each file in the store",
      args: [],
      shorts: {},
      output: "json",
      effects: READS_STORE,
    })
    .handler(async (input: MediaStatusInput): Promise<MediaStatusOutput> => mediaStatus(input, store))
    .build();

  const procedures = [mediaPutProcedure, mediaWantProcedure, mediaChunkProcedure, mediaStatusProcedure];
  // A store with no read keeps the procedures of step 3 only.
  const read = store.read?.bind(store);
  if (read === undefined) return procedures;

  const mediaReadProcedure = createProcedure()
    .path(["media", "read"])
    .input(MediaReadInputSchema)
    .output(MediaReadOutputSchema)
    .meta({
      description: "Give a range of the bytes of a complete file, at most 4 MiB in one call",
      args: [],
      shorts: {},
      output: "json",
      effects: READS_STORE,
    })
    .handler(async (input: MediaReadInput): Promise<MediaReadOutput> => mediaRead(input, { read }))
    .build();

  return [...procedures, mediaReadProcedure];
}

/** The module of this package with no store: it has no procedures. A host gives a store to `createMediaModule()`. */
export const mediaModule: ProcedureModule = defineModule("@procedures/media", []);

export default mediaModule;

/** The options of `createMediaModule()`. */
export interface MediaModuleOptions {
  /** The store of the documents and of the bytes of their files. The entry `./store` makes one over a blob store. */
  readonly store: MediaStore;
}

/** This function gives the module of this package with the procedures over the store. */
export function createMediaModule(options: MediaModuleOptions): ProcedureModule {
  return defineModule("@procedures/media", mediaProcedures(options.store));
}

/**
 * This function registers the procedures of @procedures/media in a registry. The default is the global registry.
 * Without options, it registers the module with no store, and thus no procedure.
 */
export function registerMediaProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY, options?: MediaModuleOptions): void {
  registerModules(registry, [options === undefined ? mediaModule : createMediaModule(options)]);
}
