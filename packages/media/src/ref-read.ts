/**
 * The read rule of a referenced file: a reader gets the bytes only through a document that holds the reference.
 *
 * - The host gives one holder function for each kind of document, for example `page` or `board`. A holder gives the
 *   document for the caller of the context, with the rights of that document type, or `undefined`.
 * - The read finds the reference value at the path of the document, and reads the bytes of its id from the store.
 * - The rule: the id of a file is the right to read the file. A caller who reads a document with the id gets the bytes,
 *   also when another person sent them. A host that needs more examines each new reference when a person writes a document.
 * - Each reason with no bytes has the one answer `NOT_FOUND`. The reasons are an unknown kind, no document, no right,
 *   no reference at the path, another file there, or no complete file.
 * - Thus an answer does not tell if another person sends the file at this time.
 *
 * The store keeps each file one time by its id. Thus a file in many documents of many apps has one copy, and each
 * document gives its own readers the file.
 */

import type { ProcedureContext } from "@procedures/client";
import { encodeBase64 } from "@mark1russell7/text/base64";
import { MediaStoreError, type MediaStoreErrorCode, type ReadableMediaStore } from "./media-store.js";
import { storedText, type MediaTexts } from "./media-text.js";
import { mediaRefAt, type MediaRef } from "./reference.js";
import type { MediaRefReadInput, MediaRefReadOutput, MediaRefTextInput, MediaRefTextOutput } from "./types.js";

/**
 * A holder: a function that gives a document of one kind for the caller of the context. It gives `undefined` (or
 * `null`) for a document that is not there, and for a document that the caller cannot read. The rights of each
 * referenced file are the rights that this function applies.
 */
export type MediaHolder = (id: string, context: ProcedureContext) => unknown;

/** The holders of a host, by the kind of the document. */
export type MediaHolders = Readonly<Record<string, MediaHolder>>;

/** The part of a host that the read of a referenced file needs. */
export interface MediaRefHost {
  readonly holders: MediaHolders;
  readonly media: Pick<ReadableMediaStore, "read">;
}

const NOT_FOUND = { ok: false, code: "NOT_FOUND" } as const;

/** The codes of the store that have one answer. `NOT_COMPLETE` tells that an owner sends the file now, so it does not go to the caller. */
const HIDDEN_CODES: ReadonlySet<MediaStoreErrorCode> = new Set(["NO_FILE", "NOT_OWNER", "NOT_COMPLETE"]);

/** This function gives the holder of a kind, or `undefined` for a kind that the host does not have. */
export function holderOf(holders: MediaHolders, kind: string): MediaHolder | undefined {
  return Object.hasOwn(holders, kind) ? holders[kind] : undefined;
}

/** This function gives the reference at the path of the holding document, with the rights of that document, or `undefined`. */
async function heldRef(holders: MediaHolders, input: MediaRefTextInput, context: ProcedureContext): Promise<MediaRef | undefined> {
  const holder = holderOf(holders, input.kind);
  if (holder === undefined) return undefined;
  const document = await holder(input.holder, context);
  if (document === undefined || document === null) return undefined;
  const ref = mediaRefAt(document, input.path);
  return ref === undefined || (input.file !== undefined && input.file !== ref.id) ? undefined : ref;
}

/**
 * This function gives the text of the file that a document references at a path, with the rights of that document. The
 * name in the reference tells the kind of an office document. An error of the holder or of the store goes to the caller,
 * except the codes of the answer.
 */
export async function readMediaRefText(host: MediaRefHost & { readonly texts: MediaTexts }, input: MediaRefTextInput, context: ProcedureContext): Promise<MediaRefTextOutput> {
  const ref = await heldRef(host.holders, input, context);
  if (ref === undefined) return NOT_FOUND;
  try {
    const { size, text } = await storedText(host.media, host.texts, ref.id, ref.name ?? "");
    return { ok: true, file: ref.id, size, text };
  } catch (error) {
    if (error instanceof MediaStoreError) {
      if (HIDDEN_CODES.has(error.code)) return NOT_FOUND;
    }
    throw error;
  }
}

/**
 * This function gives a range of the bytes of the file that a document references at a path, with the rights of that
 * document. Without `length`, it gives the bytes to the end, at most 4 MiB. A read with `length: 0` gives only the size.
 * An error of the holder or of the store goes to the caller, except the codes of the answer.
 */
export async function readMediaRef(host: MediaRefHost, input: MediaRefReadInput, context: ProcedureContext): Promise<MediaRefReadOutput> {
  const ref = await heldRef(host.holders, input, context);
  if (ref === undefined) return NOT_FOUND;
  try {
    const { size, offset, bytes } = await host.media.read(ref.id, input.offset, input.length);
    return { ok: true, file: ref.id, ...(ref.type === undefined ? {} : { type: ref.type }), size, offset, base64: encodeBase64(bytes) };
  } catch (error) {
    if (error instanceof MediaStoreError) {
      if (HIDDEN_CODES.has(error.code)) return NOT_FOUND;
      if (error.code === "BAD_RANGE") return { ok: false, code: error.code };
    }
    throw error;
  }
}
