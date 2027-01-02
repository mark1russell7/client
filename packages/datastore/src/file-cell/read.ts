/**
 * The read of the files of a cell under the rights of its row: the functions of the procedures `datastore.file.*`.
 *
 * The host gives the row for the caller. With no row, the functions read no media document and no byte. Each reason has
 * the one answer `NOT_FOUND`: no store, no row, no right, no file column, and a document that is not for the cell.
 */

import type { ProcedureContext } from "@procedures/client";
import { decodeBase64, encodeBase64, MAX_READ_BYTES, MediaStoreError, type HostMediaStore, type MediaEntry } from "@procedures/media";
import { FILE_TYPE, isLive, type Catalog } from "../catalog/records.js";
import type { DatastoreRow } from "../contract/adapter.js";
import type { FileListInput, FileListOutput, FileReadInput, FileReadOutput } from "../types.js";
import { isFileCellValue, recordForCell, type FileCell } from "./cell.js";

/** The row of a cell, with the catalog of its store. */
export interface HostRow {
  readonly catalog: Catalog;
  readonly row: DatastoreRow;
}

/** The part of a host that gives the files of the cells. */
export interface FileCellHost {
  /**
   * This function gives a row for the caller of the context. It gives `undefined` for a store, a table or a row that is
   * not there, and for a row that the caller cannot read. The rights of a file are the rights that this function applies.
   */
  readonly rowOf: (place: Omit<FileCell, "column">, context: ProcedureContext) => HostRow | undefined | Promise<HostRow | undefined>;
  /** The store of the media documents. `mediaStore()` of the entry `@procedures/media/store` gives one. */
  readonly media: Pick<HostMediaStore, "open" | "read">;
}

/** One file of a cell, with its entry in the media table. */
interface Opened {
  readonly name: string;
  readonly id: string;
  readonly entry: MediaEntry;
  readonly received: number;
}

const NOT_FOUND = { ok: false, code: "NOT_FOUND" } as const;

/** This function gives the names of the documents in a cell that the caller can read, or `undefined`. */
async function documentsOf(host: FileCellHost, { store, table, row, column }: FileCell, context: ProcedureContext): Promise<readonly string[] | undefined> {
  const found = await host.rowOf({ store, table, row }, context);
  if (found === undefined) return undefined;
  const { tables, columns } = found.catalog;
  if (!tables.some((record) => record.id === table && isLive(record))) return undefined;
  const own = columns.find((record) => record.id === column && record.table === table && isLive(record));
  if (own?.type !== FILE_TYPE) return undefined;
  const value = found.row.values[own.stored];
  return isFileCellValue(value) ? value : [];
}

/** This function opens the document of a file, when the document is for this cell. */
async function openFile(media: FileCellHost["media"], document: string, cell: FileCell): Promise<Opened | undefined> {
  const status = await media.open(document);
  const record = status && recordForCell(status.document, cell);
  const file = record && status.files.find(({ id }) => id === record.file);
  return file && { name: record.name, id: file.id, entry: status.document.$media[file.id]!, received: file.received };
}

/** This function gives the files of a cell, in the order of the cell. It reads no byte of a file. */
export async function listFiles(host: FileCellHost | undefined, { store, table, row, column }: FileListInput, context: ProcedureContext): Promise<FileListOutput> {
  const cell = { store, table, row, column };
  const documents = host && (await documentsOf(host, cell, context));
  if (documents === undefined) return NOT_FOUND;
  const opened = await Promise.all(documents.map(async (document) => ({ document, file: await openFile(host!.media, document, cell) })));
  return {
    ok: true,
    files: opened.flatMap(({ document, file }) =>
      file === undefined ? [] : [{ document, name: file.name, type: file.entry.type, size: file.entry.size, state: file.entry.state, received: file.received }],
    ),
    missing: opened.filter(({ file }) => file === undefined).map(({ document }) => document),
  };
}

/** This function gives a range of bytes that are in the memory, with the limits of a read of the store. */
function rangeOf(bytes: Uint8Array, offset: number, length: number | undefined): Uint8Array | undefined {
  const most = Math.min(bytes.length - offset, MAX_READ_BYTES);
  return most < 0 || (length ?? 0) > most ? undefined : bytes.subarray(offset, offset + (length ?? most));
}

/** This function gives a range of the bytes of one file of a cell. */
export async function readFile(host: FileCellHost | undefined, { document, offset = 0, length, ...cell }: FileReadInput, context: ProcedureContext): Promise<FileReadOutput> {
  const documents = host && (await documentsOf(host, cell, context));
  if (!documents?.includes(document)) return NOT_FOUND;
  const file = await openFile(host!.media, document, cell);
  if (file === undefined || file.entry.state === "linked") return NOT_FOUND;
  const { type, size } = file.entry;
  const answer = (bytes: Uint8Array): FileReadOutput => ({ ok: true, type, size, offset, base64: encodeBase64(bytes) });
  if (file.entry.state === "embedded") {
    // The store checked the text at the put, so the text has bytes.
    const bytes = rangeOf(decodeBase64(file.entry.base64)!, offset, length);
    return bytes === undefined ? { ok: false, code: "BAD_RANGE" } : answer(bytes);
  }
  // The state comes from the document of the cell. The store can have the file from another person.
  if (file.entry.state !== "complete") return { ok: false, code: "NOT_COMPLETE" };
  try {
    return answer((await host!.media.read(file.id, offset, length)).bytes);
  } catch (error) {
    if (error instanceof MediaStoreError) {
      // The file went after the read of its state. NOT_COMPLETE of the store tells about the upload of another person.
      if (error.code === "NO_FILE" || error.code === "NOT_COMPLETE") return NOT_FOUND;
      if (error.code === "BAD_RANGE") return { ok: false, code: error.code };
    }
    throw error;
  }
}
