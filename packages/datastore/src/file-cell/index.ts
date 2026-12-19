/**
 * The entry `@procedures/datastore/file-cell`: the client part of a table column of the type `file`. It operates in a
 * browser and in Node.js. It has no element of a page: an editor gives it the dropped files, and shows the answers.
 *
 * 1. `uploadCellFiles` sends each file as a media document through the procedures `media.*`, and gives the new names.
 * 2. `withCellFiles` gives the new value of the cell. The editor saves it with the row write of its host.
 * 3. `datastore.file.list` gives the files of the cell for the view. `readCellFile` gives the bytes of one file.
 * 4. `viewOfType` tells which file a page can show. A file with a program, for example HTML, is only a download.
 */

import { createSha256 } from "@mark1russell7/rigor-generators";
import { createOwnerToken, decodeBase64, isMediaType, type MediaDocument } from "@procedures/media";
import { uploadMedia, type MediaCall, type MediaUploadSignal } from "@procedures/media/upload";
import type { FileReadOutput } from "../types.js";
import { isFileCellValue, type CellFileRecord, type FileCell } from "./cell.js";

export * from "./cell.js";

/** The part of a `File` of a browser that the upload reads. */
export interface SourceFile {
  readonly name: string;
  /** The media type. A browser gives an empty text for an unknown type. */
  readonly type: string;
  readonly size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

/** The bytes that the hash and the read get in one step: 1 MiB. */
const STEP_BYTES = 1024 * 1024;

/** The media type of a file with no known type. */
const UNKNOWN_TYPE = "application/octet-stream";

/** The progress of the upload of one file. */
export interface CellFileProgress {
  /** The index of the file in the list. */
  readonly index: number;
  readonly received: number;
  readonly size: number;
}

/** The options of `uploadCellFiles`. */
export interface UploadCellFilesOptions {
  /** The cell that the files are for. The row can be new, but its id is known. */
  readonly cell: FileCell;
  readonly files: readonly SourceFile[];
  readonly signal?: MediaUploadSignal | undefined;
  readonly onProgress?: ((progress: CellFileProgress) => void) | undefined;
}

async function bytesOf(file: SourceFile, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(start, end).arrayBuffer());
}

/** This function makes the media document of one file of a cell. It reads the file in parts, for its SHA-256. */
export async function cellDocument(cell: FileCell, file: SourceFile): Promise<MediaDocument> {
  const hash = createSha256();
  for (let start = 0; start < file.size; start += STEP_BYTES) hash.update(await bytesOf(file, start, Math.min(start + STEP_BYTES, file.size)));
  const id = hash.digest();
  const type = file.type.toLowerCase();
  const { store, table, row, column } = cell;
  const record: CellFileRecord = { cell: { store, table, row, column }, name: file.name, file: id };
  return {
    $media: { [id]: { path: "/file", type: isMediaType(type) ? type : UNKNOWN_TYPE, size: file.size, sha256: id, state: "pending" } },
    $data: record as unknown as MediaDocument["$data"],
  };
}

/**
 * This function uploads files for a cell, one after the other, and gives the name of the document of each file. It does
 * not change the row. An error stops the upload, and the cell stays as it was.
 *
 * @param call - The function that starts a procedure of the host by its path.
 */
export async function uploadCellFiles(call: MediaCall, { cell, files, signal, onProgress }: UploadCellFilesOptions): Promise<string[]> {
  const names: string[] = [];
  for (const [index, file] of files.entries()) {
    const name = `cell-${createOwnerToken()}`;
    await uploadMedia(call, {
      name,
      document: await cellDocument(cell, file),
      bytesOf: (_id, range) => bytesOf(file, range.start, range.end),
      signal,
      onProgress: ({ received, size }) => onProgress?.({ index, received, size }),
    });
    names.push(name);
  }
  return names;
}

/** This function gives the value of a cell with more files. A cell with no file has the value `null`. */
export function withCellFiles(value: unknown, names: readonly string[]): readonly string[] | null {
  const all = [...new Set([...(isFileCellValue(value) ? value : []), ...names])];
  return all.length === 0 ? null : all;
}

/** This function gives the value of a cell with no file of the name. The media document stays in its store. */
export function withoutCellFile(value: unknown, name: string): readonly string[] | null {
  const rest = isFileCellValue(value) ? value.filter((own) => own !== name) : [];
  return rest.length === 0 ? null : rest;
}

/** The error of a read of a cell file that the host refused. */
export class CellFileError extends Error {
  /** The code of the answer, for example `NOT_FOUND`. */
  readonly code: string;
  override readonly name: string = "CellFileError";

  constructor(code: string) {
    super(`The host gave no bytes of the file: ${code}`);
    this.code = code;
  }
}

/**
 * This function reads all the bytes of one file of a cell, in parts of 1 MiB.
 *
 * @throws CellFileError when the host gives no bytes, for example with no right on the row
 */
export async function readCellFile(call: MediaCall, cell: FileCell, document: string): Promise<{ readonly type: string; readonly bytes: Uint8Array }> {
  const { store, table, row, column } = cell;
  const read = async (offset: number, length?: number) => {
    const answer = (await call(["datastore", "file", "read"], { store, table, row, column, document, offset, length })) as FileReadOutput;
    if (!answer.ok) throw new CellFileError(answer.code);
    return { ...answer, bytes: decodeBase64(answer.base64)! };
  };
  // The first read has no bytes: it gives the size, so each next read has a correct length.
  const { size, type } = await read(0, 0);
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += STEP_BYTES) bytes.set((await read(at, Math.min(STEP_BYTES, size - at))).bytes, at);
  return { type, bytes };
}

/** The types of a picture that a page can show in an `img` element and in a tab. SVG is not here, because it can hold a program. */
const PICTURES: ReadonlySet<string> = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp"]);

/** The other types that a browser opens with no program of the file. */
const OPENS: ReadonlySet<string> = new Set([...PICTURES, "application/pdf", "text/plain"]);

/** What a page can do with a file. */
export interface FileView {
  /** This field is `true` when the page can show the file as a picture. */
  readonly picture: boolean;
  /**
   * The type for the `Blob` of an open in a tab. The person who uploaded the file chose its type, and a `Blob` has the
   * origin of the page. Thus a type that can hold a program becomes `application/octet-stream`, which is a download.
   */
  readonly openAs: string;
}

/** This function tells what a page can do with a file of a media type. */
export function viewOfType(type: string): FileView {
  const essence = type.split(";")[0]!.trim().toLowerCase();
  return { picture: PICTURES.has(essence), openAs: OPENS.has(essence) ? essence : UNKNOWN_TYPE };
}
