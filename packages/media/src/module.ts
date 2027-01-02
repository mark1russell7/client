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
 * The option `holders` gives the read rule of referenced files. With it, the module has `media.ref.read` and no
 * `media.read`. Thus a reader gets the bytes of a file only through a document that references the file. The rights of
 * that document apply. `media.ref.read` is a read procedure, so a page can start it.
 *
 * The option `texts` gives the text reader of the host, for example `fileTextReader()` of the entry `./text`. With it, the
 * module has `media.text` next to `media.read`, or `media.ref.text` next to `media.ref.read`. A text has the same read rule
 * as the bytes of its file.
 *
 * The option `before` gives a host its own rules. It runs before each call, with the context of the call: the caller,
 * a quota or a size limit. A throw refuses the call.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/media
 */

import {
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  type AnyProcedure,
  type Effects,
  type ProcedureContext,
  type ProcedureModule,
  type ProcedureRegistry,
  createProcedure,
  withPrivateMessage,
} from "@procedures/client";
import { base64Size } from "@mark1russell7/text/base64";
import type { MediaStore } from "./media-store.js";
import { storedText, type FileText, type MediaTexts } from "./media-text.js";
import { holderOf, readMediaRef, readMediaRefText, type MediaHolders } from "./ref-read.js";
import { MEDIA_ATTRIBUTES, observedMediaCall, type MediaCallReport } from "./telemetry.js";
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
  MediaRefReadInputSchema,
  MediaRefReadOutputSchema,
  MediaRefTextInputSchema,
  MediaRefTextOutputSchema,
  MediaTextInputSchema,
  MediaTextOutputSchema,
  MediaWantInputSchema,
  MediaWantOutputSchema,
  type MediaChunkInput,
  type MediaChunkOutput,
  type MediaPutInput,
  type MediaPutOutput,
  type MediaReadInput,
  type MediaReadOutput,
  type MediaRefReadInput,
  type MediaRefReadOutput,
  type MediaRefTextInput,
  type MediaRefTextOutput,
  type MediaTextInput,
  type MediaTextOutput,
  type MediaStatusInput,
  type MediaStatusOutput,
  type MediaWantInput,
  type MediaWantOutput,
} from "./types.js";

// The host chooses the kind of the store (a folder, the S3 API), so the effects name the store as one resource.
const READS_STORE: Effects = { reads: ["media"], writes: [], idempotent: true, destructive: false };

/** A call of a procedure of this package: the last part of its path, and its input. The hook `before` gets it. */
export type MediaCall =
  | { readonly procedure: "put"; readonly input: MediaPutInput }
  | { readonly procedure: "want"; readonly input: MediaWantInput }
  | { readonly procedure: "chunk"; readonly input: MediaChunkInput }
  | { readonly procedure: "status"; readonly input: MediaStatusInput }
  | { readonly procedure: "read"; readonly input: MediaReadInput }
  | { readonly procedure: "ref.read"; readonly input: MediaRefReadInput }
  | { readonly procedure: "text"; readonly input: MediaTextInput }
  | { readonly procedure: "ref.text"; readonly input: MediaRefTextInput };

/** The options of `mediaProcedures()`. */
export interface MediaProceduresOptions {
  /**
   * This function runs before each call, with the context of the call and the call. A throw refuses the call, and the
   * store changes nothing. A host checks its own rules here, for example the caller of `media.put`.
   */
  readonly before?: ((ctx: ProcedureContext, call: MediaCall) => void | Promise<void>) | undefined;
  /**
   * The holder of each kind of document that can reference a file, for example `page`. With holders and a store with
   * `read`, the module has `media.ref.read` in place of `media.read`. Thus each read goes through a holding document.
   */
  readonly holders?: MediaHolders | undefined;
  /**
   * The text reader of the host, for example `{ read: fileTextReader() }` of the entry `./text`. With it and a store with
   * `read`, the module has `media.text`. With `holders` also, it has `media.ref.text` in place of `media.text`.
   */
  readonly texts?: MediaTexts | undefined;
}

/** This function gives the report of the read of a text. The point has the state, and only the span has the count of the bytes. */
const textReport = (text: FileText, size: number): MediaCallReport => ({ outcome: "ok", attributes: { [MEDIA_ATTRIBUTES.textState]: text.state }, spanAttributes: { [MEDIA_ATTRIBUTES.bytes]: size } });

/**
 * This function runs the work of a call after the hook `before`. The message of an error names the document, the file or the
 * path of the store, so it is private. The caller gets the message, and the spans and the log records get only the code.
 */
async function privately<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw withPrivateMessage(error);
  }
}

/** This function gives the procedures of this package over the store. */
export function mediaProcedures(store: MediaStore, options: MediaProceduresOptions = {}): AnyProcedure[] {
  const before = options.before;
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
    .handler(async (input: MediaPutInput, ctx: ProcedureContext): Promise<MediaPutOutput> => {
      await before?.(ctx, { procedure: "put", input });
      return privately(() => mediaPut(input, store));
    })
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
    .handler(async (input: MediaWantInput, ctx: ProcedureContext): Promise<MediaWantOutput> => {
      await before?.(ctx, { procedure: "want", input });
      return privately(() => mediaWant(input, store));
    })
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
    .handler(async (input: MediaChunkInput, ctx: ProcedureContext): Promise<MediaChunkOutput> => {
      await before?.(ctx, { procedure: "chunk", input });
      return privately(() => mediaChunk(input, store));
    })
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
    .handler(async (input: MediaStatusInput, ctx: ProcedureContext): Promise<MediaStatusOutput> => {
      await before?.(ctx, { procedure: "status", input });
      return privately(() => mediaStatus(input, store));
    })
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
    .handler(async (input: MediaReadInput, ctx: ProcedureContext): Promise<MediaReadOutput> => {
      await before?.(ctx, { procedure: "read", input });
      return privately(() => mediaRead(input, { read }));
    })
    .build();

  const { holders, texts } = options;
  if (holders === undefined) {
    if (texts === undefined) return [...procedures, mediaReadProcedure];
    const mediaTextProcedure = createProcedure()
      .path(["media", "text"])
      .input(MediaTextInputSchema)
      .output(MediaTextOutputSchema)
      .meta({
        description: "Give the text of a complete file: a PDF, an office document, a web page or a text file",
        args: [],
        shorts: {},
        output: "json",
        effects: READS_STORE,
      })
      .handler(
        async (input: MediaTextInput, ctx: ProcedureContext): Promise<MediaTextOutput> =>
          observedMediaCall(
            "media.text",
            {},
            async () => {
              await before?.(ctx, { procedure: "text", input });
              return { id: input.id, ...(await privately(() => storedText({ read }, texts, input.id, input.name ?? ""))) };
            },
            ({ text, size }) => textReport(text, size),
          ),
      )
      .build();
    return [...procedures, mediaReadProcedure, mediaTextProcedure];
  }

  // The kind comes from the caller, so a kind that the host does not have is one value of the attribute
  const kindOf = (kind: string): string => (holderOf(holders, kind) === undefined ? "_OTHER" : kind);

  const method = "media.ref.read";
  const mediaRefReadProcedure = createProcedure()
    .path(["media", "ref", "read"])
    .input(MediaRefReadInputSchema)
    .output(MediaRefReadOutputSchema)
    .meta({
      description: "Give a range of the bytes of a file that a document references, with the rights of that document",
      args: [],
      shorts: {},
      output: "json",
      effects: READS_STORE,
      page: true,
    })
    .handler(async (input: MediaRefReadInput, ctx: ProcedureContext): Promise<MediaRefReadOutput> => {
      return observedMediaCall(
        method,
        { [MEDIA_ATTRIBUTES.holder]: kindOf(input.kind) },
        async () => {
          await before?.(ctx, { procedure: "ref.read", input });
          return privately(() => readMediaRef({ holders, media: { read } }, input, ctx));
        },
        (answer) =>
          answer.ok
            ? { outcome: "ok", spanAttributes: { [MEDIA_ATTRIBUTES.bytes]: base64Size(answer.base64) } }
            : { outcome: "refused", attributes: { [MEDIA_ATTRIBUTES.code]: answer.code } },
      );
    })
    .build();

  if (texts === undefined) return [...procedures, mediaRefReadProcedure];
  const mediaRefTextProcedure = createProcedure()
    .path(["media", "ref", "text"])
    .input(MediaRefTextInputSchema)
    .output(MediaRefTextOutputSchema)
    .meta({
      description: "Give the text of a file that a document references, with the rights of that document",
      args: [],
      shorts: {},
      output: "json",
      effects: READS_STORE,
      page: true,
    })
    .handler(
      async (input: MediaRefTextInput, ctx: ProcedureContext): Promise<MediaRefTextOutput> =>
        observedMediaCall(
          "media.ref.text",
          { [MEDIA_ATTRIBUTES.holder]: kindOf(input.kind) },
          async () => {
            await before?.(ctx, { procedure: "ref.text", input });
            return privately(() => readMediaRefText({ holders, media: { read }, texts }, input, ctx));
          },
          (answer) => (answer.ok ? textReport(answer.text, answer.size) : { outcome: "refused", attributes: { [MEDIA_ATTRIBUTES.code]: answer.code } }),
        ),
    )
    .build();
  return [...procedures, mediaRefReadProcedure, mediaRefTextProcedure];
}

/** The module of this package with no store: it has no procedures. A host gives a store to `createMediaModule()`. */
export const mediaModule: ProcedureModule = defineModule("@procedures/media", []);

export default mediaModule;

/** The options of `createMediaModule()`. */
export interface MediaModuleOptions extends MediaProceduresOptions {
  /** The store of the documents and of the bytes of their files. The entry `./store` makes one over a blob store. */
  readonly store: MediaStore;
}

/** This function gives the module of this package with the procedures over the store. */
export function createMediaModule(options: MediaModuleOptions): ProcedureModule {
  return defineModule("@procedures/media", mediaProcedures(options.store, options));
}

/**
 * This function registers the procedures of @procedures/media in a registry. The default is the global registry.
 * Without options, it registers the module with no store, and thus no procedure.
 */
export function registerMediaProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY, options?: MediaModuleOptions): void {
  registerModules(registry, [options === undefined ? mediaModule : createMediaModule(options)]);
}
