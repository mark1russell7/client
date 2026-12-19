/**
 * The form of a file cell, and of the media document of each file in it.
 *
 * A cell is a list of names of media documents. Each document has one file, and its record names the cell that it is for.
 * Thus a read compares the two: the cell names the document, and the document names the cell. A person can put the
 * name of a document into a cell of a different row. That cell gets no file, because the document does not name it.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { isMediaName, type MediaDocument } from "@procedures/media";

/** The most files of one cell. A list of the files reads one document for each file. */
export const MAX_CELL_FILES = 100;

/** The place of a file cell. Each part is an id, so a rename of the table or of the column does not change it. */
export interface FileCell {
  /** The id of the store. */
  readonly store: string;
  /** The id of the table. */
  readonly table: string;
  /** The id of the row. */
  readonly row: string;
  /** The id of the column. */
  readonly column: string;
}

/** The record of the media document of one file in a cell: the field `$data` of the document. */
export interface CellFileRecord {
  /** The cell that the file is for. */
  readonly cell: FileCell;
  /** The name of the file, for a person. */
  readonly name: string;
  /** The id of the file in the media table of the document. */
  readonly file: string;
}

/**
 * This function tells if a value is the value of a file cell: a list of 1 to `MAX_CELL_FILES` different names of media
 * documents. A cell with no file has no value. Thus a column with `required` needs a file.
 */
export function isFileCellValue(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= MAX_CELL_FILES && value.every(isMediaName) && new Set(value).size === value.length;
}

/** This function gives the record of a document when the document is for this cell. If not, it gives `undefined`. */
export function recordForCell({ $data }: MediaDocument, cell: FileCell): CellFileRecord | undefined {
  if (!isRecord($data)) return undefined;
  const { cell: own, name, file } = $data;
  if (!isRecord(own) || typeof name !== "string" || typeof file !== "string") return undefined;
  const same = own["store"] === cell.store && own["table"] === cell.table && own["row"] === cell.row && own["column"] === cell.column;
  return same ? { cell, name, file } : undefined;
}
